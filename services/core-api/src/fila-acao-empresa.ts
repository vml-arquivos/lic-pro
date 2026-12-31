import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import { withTenant } from './db.js';
import { authContext, requireRoles, sendDatabaseUnavailable } from './request-context.js';

const LIMITE = 5;
const filtro = z
  .object({ pagina: z.coerce.number().int().min(1).max(100_000).default(1) })
  .strict();
type Identidade = { tenantId: string; empresaId: string; sub: string };

/** Uma ação principal por oportunidade ativa, derivada exclusivamente de fatos existentes. */
export async function filaAcaoEmpresa(client: PoolClient, id: Identidade, pagina: number) {
  await client.query("SET LOCAL statement_timeout = '5s'");
  const { rows } = await client.query(
    `WITH vinculo AS MATERIALIZED (
       SELECT 1 FROM empresa_usuarios eu
       JOIN empresas e ON e.id = eu.empresa_id AND e.tenant_id = eu.tenant_id
       WHERE eu.tenant_id = $1 AND eu.empresa_id = $2 AND eu.usuario_id = $3
         AND eu.ativo AND e.ativo
     ), oportunidades AS MATERIALIZED (
       SELECT o.id, o.status, o.decisao, o.updated_at, e.titulo, e.situacao,
              e.data_encerramento_proposta, e.data_encerramento_propostas,
              coalesce(e.data_encerramento_proposta, e.data_encerramento_propostas) AS encerramento,
              (e.data_encerramento_proposta IS NOT NULL AND e.data_encerramento_propostas IS NOT NULL
                 AND e.data_encerramento_proposta <> e.data_encerramento_propostas) AS datas_divergentes,
              (coalesce(e.situacao,'') ~* '(suspens|revogad|anulad|cancelad|fracassad|deserta)') AS fonte_inativa,
              (e.valor_homologado IS NOT NULL OR coalesce(e.situacao,'') ~* 'homologad') AS fonte_resultado
         FROM oportunidades_salvas o JOIN editais e ON e.id=o.edital_id
        WHERE o.tenant_id=$1 AND o.empresa_id=$2 AND EXISTS(SELECT 1 FROM vinculo)
          AND o.status NOT IN ('ganha','perdida','arquivada')
          AND o.decisao IS DISTINCT FROM 'nao_participar'
     ), agenda AS (
       SELECT p.oportunidade_id, p.vence_em FROM prazos_agenda p JOIN oportunidades o ON o.id=p.oportunidade_id
        WHERE p.tenant_id=$1 AND p.empresa_id=$2 AND p.status IN ('aberto','atrasado')
       UNION ALL
       SELECT t.oportunidade_id, t.vence_em FROM tarefas t JOIN oportunidades o ON o.id=t.oportunidade_id
        WHERE t.tenant_id=$1 AND t.empresa_id=$2 AND t.status IN ('aberta','em_andamento')
     ), agenda_totais AS (
       SELECT oportunidade_id, min(vence_em) AS prazo_interno,
              count(*) FILTER (WHERE vence_em <= now()+interval '72 hours')::int AS agenda_urgente
         FROM agenda GROUP BY oportunidade_id
     ), checklist AS (
       SELECT c.oportunidade_id,
              count(DISTINCT c.id) FILTER (WHERE c.tipo='habilitacao')::int AS checklists_habilitacao,
              count(i.id) FILTER (WHERE i.obrigatorio AND NOT i.concluido)::int AS obrigatorios_pendentes
         FROM checklists c JOIN oportunidades o ON o.id=c.oportunidade_id
         LEFT JOIN checklist_itens i ON i.checklist_id=c.id AND i.tenant_id=c.tenant_id AND i.empresa_id=c.empresa_id
        WHERE c.tenant_id=$1 AND c.empresa_id=$2
        GROUP BY c.oportunidade_id
     ), fatos AS (
       SELECT o.*, a.prazo_interno,
              coalesce(a.agenda_urgente,0) AS agenda_urgente,
              coalesce(c.checklists_habilitacao,0) AS checklists_habilitacao,
              coalesce(c.obrigatorios_pendentes,0) AS obrigatorios_pendentes
         FROM oportunidades o LEFT JOIN agenda_totais a ON a.oportunidade_id=o.id
         LEFT JOIN checklist c ON c.oportunidade_id=o.id
     ), classificadas AS (
       SELECT f.*,
         CASE
           WHEN fonte_inativa THEN 'conferir_situacao'
           WHEN fonte_resultado THEN 'conferir_resultado'
           WHEN agenda_urgente > 0 THEN 'tratar_agenda'
           WHEN status='proposta' THEN 'acompanhar_proposta'
           WHEN datas_divergentes THEN 'conferir_datas'
           WHEN encerramento <= now() THEN 'conferir_encerramento'
           WHEN decisao IS NULL THEN 'decidir_participacao'
           WHEN obrigatorios_pendentes > 0 OR (status='em_habilitacao' AND checklists_habilitacao=0)
             THEN 'completar_checklist'
           WHEN status IN ('salva','triagem','em_analise') THEN 'revisar_analise'
           ELSE 'preparar_proposta'
         END AS acao,
         CASE
           WHEN NOT fonte_inativa AND NOT fonte_resultado AND agenda_urgente > 0 THEN 0
           WHEN NOT fonte_inativa AND NOT fonte_resultado AND status <> 'proposta'
                AND NOT datas_divergentes AND encerramento > now()
                AND encerramento <= now()+interval '24 hours' THEN 0
           WHEN NOT fonte_inativa AND NOT fonte_resultado AND status <> 'proposta'
                AND NOT datas_divergentes AND encerramento > now()
                AND encerramento <= now()+interval '72 hours' THEN 1
           WHEN fonte_inativa OR fonte_resultado OR (status <> 'proposta' AND datas_divergentes)
                OR (status <> 'proposta' AND encerramento <= now() AND encerramento > now()-interval '7 days') THEN 1
           ELSE 2
         END AS prioridade
         FROM fatos f
     ), total AS (
       SELECT count(*)::int AS total, count(*) FILTER (WHERE prioridade=0)::int AS imediatas,
              count(*) FILTER (WHERE prioridade=1)::int AS altas
         FROM classificadas
     ), paginacao AS (
       SELECT total.*, greatest(1,ceil(total::numeric/$5)::int) AS paginas,
              least($4,greatest(1,ceil(total::numeric/$5)::int))::int AS pagina FROM total
     ), ordenadas AS (
       SELECT id,titulo,status,decisao,situacao,encerramento,datas_divergentes,
              prazo_interno,agenda_urgente,checklists_habilitacao,obrigatorios_pendentes,acao,prioridade,
              row_number() OVER (ORDER BY prioridade,
                CASE WHEN prioridade < 2 THEN
                  CASE WHEN acao='tratar_agenda' THEN prazo_interno
                       WHEN NOT datas_divergentes AND NOT fonte_inativa AND NOT fonte_resultado
                            AND status <> 'proposta' AND encerramento > now() THEN encerramento END
                END NULLS LAST,
                updated_at ASC,id) AS posicao
         FROM classificadas
     ), pagina_itens AS (
       SELECT o.* FROM ordenadas o
        WHERE posicao > (SELECT (pagina-1)::bigint*$5 FROM paginacao)
          AND posicao <= (SELECT pagina::bigint*$5 FROM paginacao)
     )
     SELECT CASE WHEN EXISTS(SELECT 1 FROM vinculo) THEN 'pronto' ELSE 'sem_empresa' END AS estado,
            now() AS gerado_em, p.total, p.imediatas, p.altas,p.pagina,p.paginas,
            coalesce((SELECT jsonb_agg(to_jsonb(i)-'posicao' ORDER BY posicao) FROM pagina_itens i),'[]'::jsonb) AS data
       FROM paginacao p`,
    [id.tenantId, id.empresaId, id.sub, pagina, LIMITE],
  );
  const result = rows[0]!;
  return result.estado === 'pronto' ? result : { estado: 'sem_empresa' };
}

export function registerFilaAcaoRoutes(app: FastifyInstance, pool: Pool | undefined) {
  app.get('/empresa/fila-acao', async (request, reply) => {
    if (!requireRoles(reply, request, ['admin', 'operador', 'colaborador'])) return reply;
    if (!pool) return sendDatabaseUnavailable(reply);
    const { pagina } = filtro.parse(request.query);
    const { tenantId, empresaId, sub } = request.user;
    reply.header('cache-control', 'private, no-store');
    if (!empresaId) return reply.send({ estado: 'sem_empresa' });
    const result = await withTenant(pool, authContext(request), (client) =>
      filaAcaoEmpresa(client, { tenantId, empresaId, sub }, pagina),
    );
    return reply.send(result);
  });
}
