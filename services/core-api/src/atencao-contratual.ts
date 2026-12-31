import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import { withTenant } from './db.js';
import { OPERATION_ROLES } from './auth.js';
import { authContext, requireRoles, sendDatabaseUnavailable } from './request-context.js';

const LIMITE = 5;
const filtros = z
  .object({ pagina: z.coerce.number().int().min(1).max(100_000).default(1) })
  .strict();
type Identidade = { tenantId: string; empresaId: string; sub: string };

/** Sinais operacionais dos registros manuais; não infere a situação jurídica nem modifica o contrato. */
export async function atencaoContratual(client: PoolClient, id: Identidade, pagina: number) {
  await client.query("SET LOCAL statement_timeout = '5s'");
  const { rows } = await client.query(
    `WITH vinculo AS MATERIALIZED (
       SELECT 1 FROM empresa_usuarios eu
       JOIN empresas e ON e.id=eu.empresa_id AND e.tenant_id=eu.tenant_id
       WHERE eu.tenant_id=$1 AND eu.empresa_id=$2 AND eu.usuario_id=$3 AND eu.ativo AND e.ativo
     ), base AS MATERIALIZED (
       SELECT i.id,i.tipo,i.numero,i.objeto,i.status,i.fim,
              timezone('America/Sao_Paulo',now())::date AS hoje
         FROM instrumentos_contratuais i
        WHERE i.tenant_id=$1 AND i.empresa_id=$2 AND i.status IN ('formalizacao','vigente')
          AND EXISTS(SELECT 1 FROM vinculo)
     ), execucao AS (
       SELECT b.id, min(r.data_prevista) AS primeira,
              count(*) FILTER(WHERE r.data_prevista <= b.hoje)::int AS hoje_ou_antes,
              count(*) FILTER(WHERE r.data_prevista > b.hoje AND r.data_prevista <= b.hoje+7)::int AS proximos,
              count(*) FILTER(WHERE r.data_prevista IS NULL)::int AS sem_data
         FROM base b JOIN registros_execucao_contratual r ON r.instrumento_id=b.id
        WHERE r.tenant_id=$1 AND r.empresa_id=$2 AND r.status='previsto'
        GROUP BY b.id
     ), alteracoes AS (
       SELECT b.id,min(a.data_prevista) AS primeira,
              count(*) FILTER(WHERE a.data_prevista <= b.hoje)::int AS hoje_ou_antes,
              count(*) FILTER(WHERE a.data_prevista > b.hoje AND a.data_prevista <= b.hoje+7)::int AS proximos,
              count(*) FILTER(WHERE a.data_prevista > b.hoje+7 AND a.data_prevista <= b.hoje+30)::int AS proximos_30,
              count(*) FILTER(WHERE a.data_prevista IS NULL)::int AS sem_data
         FROM base b JOIN alteracoes_contratuais a ON a.instrumento_id=b.id
        WHERE a.tenant_id=$1 AND a.empresa_id=$2 AND a.status='em_analise'
        GROUP BY b.id
     ), fatos AS MATERIALIZED (
       SELECT b.*,
          e.primeira AS primeira_execucao, coalesce(e.hoje_ou_antes,0) AS exec_hoje_ou_antes,
          coalesce(e.proximos,0) AS exec_proximos, coalesce(e.sem_data,0) AS exec_sem_data,
          a.primeira AS primeira_alteracao,coalesce(a.hoje_ou_antes,0) AS alt_hoje_ou_antes,
          coalesce(a.proximos,0) AS alt_proximos,coalesce(a.proximos_30,0) AS alt_proximos_30,
          coalesce(a.sem_data,0) AS alt_sem_data
       FROM base b LEFT JOIN execucao e ON e.id=b.id LEFT JOIN alteracoes a ON a.id=b.id
     ), sinais AS (
       SELECT f.id,'conferir_vigencia' AS acao,
              CASE WHEN fim<=hoje THEN 0 WHEN fim<=hoje+7 THEN 1 ELSE 2 END AS prioridade,
              fim AS data_acao, 0 AS ordem
         FROM fatos f WHERE status='vigente' AND (fim IS NULL OR fim<=hoje+30)
       UNION ALL
       SELECT f.id,'acompanhar_execucao',
              CASE WHEN exec_hoje_ou_antes>0 THEN 0 WHEN exec_proximos>0 THEN 1 ELSE 2 END,
              CASE WHEN exec_hoje_ou_antes+exec_proximos>0 THEN primeira_execucao END, 1
         FROM fatos f WHERE exec_hoje_ou_antes+exec_proximos+exec_sem_data>0
       UNION ALL
       SELECT f.id,'acompanhar_alteracoes',
              CASE WHEN alt_hoje_ou_antes>0 THEN 0 WHEN alt_proximos>0 THEN 1 ELSE 2 END,
              CASE WHEN alt_hoje_ou_antes+alt_proximos+alt_proximos_30>0 THEN primeira_alteracao END, 2
         FROM fatos f WHERE alt_hoje_ou_antes+alt_proximos+alt_proximos_30+alt_sem_data>0
       UNION ALL
       SELECT f.id,'conferir_formalizacao',2,NULL::date,3
         FROM fatos f WHERE status='formalizacao'
     ), principais AS (
       SELECT DISTINCT ON (id) id,acao,prioridade,data_acao FROM sinais
       ORDER BY id,prioridade,data_acao NULLS LAST,ordem
     ), total AS (
       SELECT count(*)::int AS total,count(*) FILTER(WHERE prioridade=0)::int AS imediatas,
              count(*) FILTER(WHERE prioridade=1)::int AS proximas,
              count(*) FILTER(WHERE prioridade=2)::int AS revisar
         FROM principais
     ), paginacao AS (
       SELECT *,greatest(1,ceil(total::numeric/$5)::int) AS paginas,
              least($4,greatest(1,ceil(total::numeric/$5)::int))::int AS pagina FROM total
     ), ordenados AS (
       SELECT f.id,f.tipo,f.numero,f.objeto,f.status,f.fim::text AS fim,
              f.exec_hoje_ou_antes,f.exec_proximos,f.exec_sem_data,
              f.alt_hoje_ou_antes,f.alt_proximos,f.alt_proximos_30,f.alt_sem_data,
              p.acao,p.prioridade,p.data_acao::text AS data_acao,
              row_number() OVER(ORDER BY p.prioridade,p.data_acao NULLS LAST,f.id) AS posicao
         FROM principais p JOIN fatos f ON f.id=p.id
     ), itens AS (
       SELECT o.* FROM ordenados o
       WHERE posicao>(SELECT (pagina-1)::bigint*$5 FROM paginacao)
         AND posicao<=(SELECT pagina::bigint*$5 FROM paginacao)
     )
     SELECT CASE WHEN EXISTS(SELECT 1 FROM vinculo) THEN 'pronto' ELSE 'sem_empresa' END AS estado,
            timezone('America/Sao_Paulo',now())::date::text AS hoje,
            (SELECT count(*)::int FROM base) AS instrumentos_ativos,
            p.total,p.imediatas,p.proximas,p.revisar,p.pagina,p.paginas,
            coalesce((SELECT jsonb_agg(to_jsonb(i)-'posicao' ORDER BY posicao) FROM itens i),'[]'::jsonb) AS data
       FROM paginacao p`,
    [id.tenantId, id.empresaId, id.sub, pagina, LIMITE],
  );
  const r = rows[0]!;
  return r.estado === 'pronto' ? r : { estado: 'sem_empresa' };
}

export function registerAtencaoContratualRoutes(app: FastifyInstance, pool: Pool | undefined) {
  app.get('/empresa/atencao-contratual', async (request, reply) => {
    if (!requireRoles(reply, request, OPERATION_ROLES)) return reply;
    if (!pool) return sendDatabaseUnavailable(reply);
    const { pagina } = filtros.parse(request.query);
    const { tenantId, empresaId, sub } = request.user;
    reply.header('cache-control', 'private, no-store');
    if (!empresaId) return reply.send({ estado: 'sem_empresa' });
    return reply.send(
      await withTenant(pool, authContext(request), (client) =>
        atencaoContratual(client, { tenantId, empresaId, sub }, pagina),
      ),
    );
  });
}
