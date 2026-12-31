import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import { OPERATION_ROLES } from './auth.js';
import { modelByCode, suggestModel } from './checklist-models.js';
import { withTenant } from './db.js';
import { tipoDoItem } from './esteira-logic.js';
import { authContext, requireRoles, sendDatabaseUnavailable } from './request-context.js';

type Identidade = { tenantId: string; empresaId: string; sub: string };
export type ItemProntidao = {
  id: string;
  titulo: string;
  obrigatorio: boolean;
  concluido: boolean | null;
};
export type CadastroDoc = { id: string; tipo: string; nome: string; valido_ate: string | null };
export type PrazoProntidao = {
  estado: 'futuro' | 'decorrido' | 'sem_data' | 'divergente' | 'conferir_fonte';
  encerramento: string | null;
  alternativa: string | null;
  dia: string | null;
};
export type SituacaoProntidao =
  | 'sem_cadastro'
  | 'vencido'
  | 'vence_antes'
  | 'vence_no_dia'
  | 'sem_validade'
  | 'sem_referencia'
  | 'conferencia_manual'
  | 'cobre_data_informada';

type Oportunidade = {
  status: string;
  decisao: string | null;
  modalidade: string | null;
  fonte_revisar: boolean;
  encerramento: string | null;
  alternativa: string | null;
  encerramento_divergente: boolean;
  encerramento_decorrido: boolean;
  dia_encerramento: string | null;
  hoje: string;
  segmento: string | null;
  cnae_descricao: string | null;
  uf_empresa: string | null;
  porte: string | null;
  uf_edital: string | null;
  checklists: number;
  itens: ItemProntidao[];
  documentos: CadastroDoc[];
};

export function prazoProntidao(
  o: Pick<
    Oportunidade,
    | 'fonte_revisar'
    | 'encerramento'
    | 'alternativa'
    | 'encerramento_divergente'
    | 'encerramento_decorrido'
    | 'dia_encerramento'
  >,
): PrazoProntidao {
  const estado = o.fonte_revisar
    ? 'conferir_fonte'
    : o.encerramento_divergente
      ? 'divergente'
      : !o.encerramento
        ? 'sem_data'
        : o.encerramento_decorrido
          ? 'decorrido'
          : 'futuro';
  return {
    estado,
    encerramento: o.encerramento,
    alternativa: o.alternativa,
    dia: estado === 'futuro' ? o.dia_encerramento : null,
  };
}

/** Data ausente não é validade ilimitada. Entre registros datados, usa o de data mais distante.
 * As contagens preservam os vencimentos conhecidos mesmo quando há um cadastro sem data. */
function escolherCadastro(docs: readonly CadastroDoc[], hoje: string) {
  const datados = docs
    .filter((d) => d.valido_ate !== null)
    .sort((a, b) => b.valido_ate!.localeCompare(a.valido_ate!) || a.id.localeCompare(b.id));
  const semData = docs
    .filter((d) => d.valido_ate === null)
    .sort((a, b) => a.id.localeCompare(b.id));
  const melhor = datados[0];
  return melhor && melhor.valido_ate! >= hoje ? melhor : (semData[0] ?? melhor ?? null);
}

const ORDEM: Record<SituacaoProntidao, number> = {
  vencido: 0,
  vence_antes: 1,
  vence_no_dia: 2,
  sem_cadastro: 3,
  sem_validade: 4,
  sem_referencia: 5,
  conferencia_manual: 6,
  cobre_data_informada: 7,
};

/** Sugestões por tipo do cadastro, não avaliação jurídica nem validação do conteúdo do arquivo. */
export function avaliarProntidao(
  itens: readonly ItemProntidao[],
  documentos: readonly CadastroDoc[],
  hoje: string,
  prazo: PrazoProntidao,
) {
  const porTipo = new Map<string, CadastroDoc[]>();
  for (const d of documentos) {
    const grupo = porTipo.get(d.tipo) ?? [];
    grupo.push(d);
    porTipo.set(d.tipo, grupo);
  }
  const resumoPorTipo = new Map(
    [...porTipo].map(
      ([tipo, docs]) =>
        [
          tipo,
          {
            escolhido: escolherCadastro(docs, hoje),
            quantidade: docs.length,
            vencidos: docs.filter((d) => d.valido_ate !== null && d.valido_ate < hoje).length,
          },
        ] as const,
    ),
  );
  const linhas = itens.map((item) => {
    const tipo = tipoDoItem(item.titulo);
    const grupo = tipo ? resumoPorTipo.get(tipo) : undefined;
    const doc = grupo?.escolhido ?? null;
    let situacao: SituacaoProntidao;
    // Atestados e declarações podem ser específicos do objeto; a presença de um tipo nunca os valida.
    if (!tipo || tipo === 'declaracao' || tipo === 'atestado_capacidade')
      situacao = 'conferencia_manual';
    else if (!doc) situacao = 'sem_cadastro';
    else if (!doc.valido_ate) situacao = 'sem_validade';
    else if (doc.valido_ate < hoje) situacao = 'vencido';
    else if (prazo.estado !== 'futuro' || !prazo.dia) situacao = 'sem_referencia';
    else if (doc.valido_ate < prazo.dia) situacao = 'vence_antes';
    else if (doc.valido_ate === prazo.dia) situacao = 'vence_no_dia';
    else situacao = 'cobre_data_informada';
    return {
      ...item,
      situacao,
      candidatos: grupo?.quantidade ?? 0,
      cadastros_vencidos: grupo?.vencidos ?? 0,
      documento: doc ? { nome: doc.nome, valido_ate: doc.valido_ate } : null,
    };
  });
  linhas.sort(
    (a, b) =>
      Number(b.obrigatorio) - Number(a.obrigatorio) ||
      ORDEM[a.situacao] - ORDEM[b.situacao] ||
      a.id.localeCompare(b.id),
  );
  const obrigatorios = linhas.filter((l) => l.obrigatorio);
  const dataCobre = (l: (typeof linhas)[number]) => l.situacao === 'cobre_data_informada';
  return {
    total: linhas.length,
    obrigatorios: obrigatorios.length,
    obrigatorios_a_conferir: obrigatorios.filter((l) => !dataCobre(l)).length,
    obrigatorios_datas_cobrem: obrigatorios.filter(dataCobre).length,
    marcados: linhas.filter((l) => l.concluido === true).length,
    linhas,
  };
}

/** Uma leitura consistente; só empresa vinculada nesta sessão, inclusive dentro do mesmo tenant. */
export async function prontidaoEmpresa(client: PoolClient, id: Identidade, oportunidadeId: string) {
  await client.query("SET LOCAL statement_timeout = '5s'");
  const { rows } = await client.query<Oportunidade>(
    `WITH op AS MATERIALIZED (
        SELECT o.id,o.tenant_id,o.empresa_id,o.status,o.decisao,e.modalidade,
               (coalesce(e.situacao,'') ~* '(suspens|revogad|anulad|cancelad|fracassad|deserta|homologad)'
                  OR e.valor_homologado IS NOT NULL) AS fonte_revisar,
               to_char(timezone('UTC',coalesce(e.data_encerramento_proposta,e.data_encerramento_propostas)),
                       'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS encerramento,
               CASE WHEN e.data_encerramento_proposta IS NOT NULL
                      AND e.data_encerramento_propostas IS NOT NULL
                      AND e.data_encerramento_proposta <> e.data_encerramento_propostas
                    THEN to_char(timezone('UTC',e.data_encerramento_propostas),'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') END AS alternativa,
               (e.data_encerramento_proposta IS NOT NULL AND e.data_encerramento_propostas IS NOT NULL
                     AND e.data_encerramento_proposta <> e.data_encerramento_propostas) AS encerramento_divergente,
               coalesce(coalesce(e.data_encerramento_proposta,e.data_encerramento_propostas)<=now(),false)
                    AS encerramento_decorrido,
               timezone('America/Sao_Paulo',coalesce(e.data_encerramento_proposta,e.data_encerramento_propostas))::date::text AS dia_encerramento,
               timezone('America/Sao_Paulo',now())::date::text AS hoje,
               em.segmento,em.cnae_descricao,em.uf AS uf_empresa,em.porte,e.uf AS uf_edital
          FROM oportunidades_salvas o
          JOIN editais e ON e.id=o.edital_id
          JOIN empresas em ON em.id=o.empresa_id AND em.tenant_id=o.tenant_id
         WHERE o.id=$4 AND o.tenant_id=$1 AND o.empresa_id=$2 AND em.ativo
           AND EXISTS(SELECT 1 FROM empresa_usuarios eu WHERE eu.tenant_id=$1
             AND eu.empresa_id=$2 AND eu.usuario_id=$3 AND eu.ativo)
      ), listas AS MATERIALIZED (
        SELECT c.id,c.created_at FROM checklists c JOIN op ON op.id=c.oportunidade_id
         WHERE c.tenant_id=$1 AND c.empresa_id=$2 AND c.tipo='habilitacao'
      )
      SELECT op.*,
        (SELECT count(*)::int FROM listas) AS checklists,
        coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.id,'titulo',i.titulo,
          'obrigatorio',i.obrigatorio,'concluido',i.concluido) ORDER BY l.created_at,i.ordem,i.id)
          FROM checklist_itens i JOIN listas l ON l.id=i.checklist_id
          WHERE i.tenant_id=$1 AND i.empresa_id=$2),'[]'::jsonb) AS itens,
        coalesce((SELECT jsonb_agg(jsonb_build_object('id',d.id,'tipo',d.tipo,'nome',d.nome,
          'valido_ate',d.valido_ate::text) ORDER BY d.id)
          FROM empresa_documentos d WHERE d.tenant_id=$1 AND d.empresa_id=$2),'[]'::jsonb) AS documentos
      FROM op`,
    [id.tenantId, id.empresaId, id.sub, oportunidadeId],
  );
  const op = rows[0];
  if (!op) return null;
  if (
    ['proposta', 'ganha', 'perdida', 'arquivada'].includes(op.status) ||
    op.decisao === 'nao_participar'
  )
    return { estado: 'nao_aplicavel' as const };
  const prazo = prazoProntidao(op);
  // Prévia do modelo existente, se não há checklist. Nunca materializa ou marca itens.
  const modelo = modelByCode(suggestModel(op.modalidade));
  const fonte = op.checklists ? 'checklist_registrado' : 'modelo_sugerido';
  const itens = op.checklists
    ? op.itens
    : (modelo?.itens ?? []).map((i, pos) => ({
        id: 'modelo-' + pos,
        titulo: i.titulo,
        obrigatorio: i.obrigatorio !== false,
        concluido: null,
      }));
  return {
    estado: 'pronto' as const,
    hoje: op.hoje,
    prazo,
    fonte,
    modelo: fonte === 'modelo_sugerido' ? (modelo?.nome ?? null) : null,
    perfil: {
      segmento: op.segmento,
      cnae_descricao: op.cnae_descricao,
      porte: op.porte,
      uf_empresa: op.uf_empresa,
      uf_edital: op.uf_edital,
    },
    ...avaliarProntidao(itens, op.documentos, op.hoje, prazo),
  };
}

export function registerProntidaoRoutes(app: FastifyInstance, pool: Pool | undefined) {
  app.get('/opportunities/:id/prontidao', async (request, reply) => {
    if (!requireRoles(reply, request, OPERATION_ROLES)) return reply;
    if (!pool) return sendDatabaseUnavailable(reply);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    z.object({}).strict().parse(request.query);
    const { tenantId, empresaId, sub } = request.user;
    reply.header('cache-control', 'private, no-store');
    if (!empresaId) return reply.send({ estado: 'sem_empresa' });
    const result = await withTenant(pool, authContext(request), (client) =>
      prontidaoEmpresa(client, { tenantId, empresaId, sub }, id),
    );
    if (!result) return reply.code(404).send({ error: 'opportunity_not_found' });
    return reply.send(result);
  });
}
