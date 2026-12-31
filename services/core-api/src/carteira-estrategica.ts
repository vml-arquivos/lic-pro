import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import { withTenant } from './db.js';
import { authContext, requireRoles, sendDatabaseUnavailable } from './request-context.js';
import { CARTEIRA_LIMITE } from './carteira-gerencial.js';

const LIMITE_GRUPOS = 10;
const SEM_DADOS = 'sem_dados';
const UFS = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
] as const;
const pagina = z.coerce.number().int().min(1).max(1_000_000).default(1);
export const filtroEstrategiaSchema = z
  .object({
    dimensao: z.enum(['uf', 'modalidade', 'orgao']),
    grupo: z.string().max(14).optional(),
    pagina,
    pagina_grupos: pagina,
    status: z
      .enum([
        'salva',
        'triagem',
        'em_analise',
        'em_habilitacao',
        'decidida',
        'proposta',
        'arquivada',
        'ganha',
        'perdida',
      ])
      .optional(),
    decisao: z.enum(['participar', 'nao_participar', 'sem_decisao']).optional(),
  })
  .strict()
  .superRefine((f, ctx) => {
    const g = f.grupo;
    if (g === undefined || g === SEM_DADOS) return;
    const valido =
      f.dimensao === 'uf'
        ? UFS.some((uf) => uf === g)
        : f.dimensao === 'modalidade'
          ? /^[1-9][0-9]{0,9}$/.test(g) && Number(g) <= 2147483647
          : /^[0-9]{14}$/.test(g);
    if (!valido)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['grupo'],
        message: 'Grupo inválido para a dimensão.',
      });
  });

/**
 * A visão por grupos é opcional e usa a mesma fotografia para indicadores, grupos e
 * registros. Nunca amplia o escopo da carteira legada ou aceita empresa indicada pelo cliente.
 */
export function registerCarteiraEstrategicaRoutes(app: FastifyInstance, pool: Pool | undefined) {
  app.get('/opportunities/carteira/estrategia', async (request, reply) => {
    if (!requireRoles(reply, request, ['admin', 'operador', 'colaborador'])) return reply;
    if (!pool) return sendDatabaseUnavailable(reply);
    const filtro = filtroEstrategiaSchema.parse(request.query);
    const { tenantId, empresaId, sub } = request.user;
    reply.header('cache-control', 'private, no-store');
    if (!empresaId) return reply.send({ estado: 'sem_empresa' });

    const resposta = await withTenant(pool, authContext(request), (client) =>
      carteiraEstrategica(client, { tenantId, empresaId, sub }, filtro),
    );
    return reply.send(resposta);
  });
}

/** Reutilizada pela carteira Web e integrações autorizadas; não aceita escopo do cliente. */
export async function carteiraEstrategica(
  client: PoolClient,
  { tenantId, empresaId, sub }: { tenantId: string; empresaId: string; sub: string },
  filtro: z.infer<typeof filtroEstrategiaSchema>,
) {
  await client.query("SET LOCAL statement_timeout = '5s'");
  const { rows } = await client.query(
    `WITH vinculo AS MATERIALIZED (
           SELECT 1 FROM empresa_usuarios eu
           JOIN empresas e ON e.id = eu.empresa_id AND e.tenant_id = eu.tenant_id
           WHERE eu.tenant_id = $1 AND eu.empresa_id = $2 AND eu.usuario_id = $3
             AND eu.ativo AND e.ativo
         ), identificadas AS (
           SELECT o.id, o.status, o.decisao, o.updated_at, e.titulo, e.orgao, e.uf,
                  e.modalidade, e.orgao_cnpj, e.codigo_modalidade,
                  CASE $4::text
                    WHEN 'uf' THEN CASE WHEN upper(btrim(e.uf::text)) = ANY($12::text[])
                                        THEN upper(btrim(e.uf::text)) END
                    WHEN 'modalidade' THEN CASE WHEN e.codigo_modalidade > 0
                                                THEN e.codigo_modalidade::text END
                    WHEN 'orgao' THEN CASE WHEN e.orgao_cnpj ~ '^[0-9]{14}$'
                                           THEN e.orgao_cnpj END
                  END AS chave
             FROM oportunidades_salvas o JOIN editais e ON e.id = o.edital_id
            WHERE o.tenant_id = $1 AND o.empresa_id = $2 AND EXISTS (SELECT 1 FROM vinculo)
         ), carteira AS MATERIALIZED (
           SELECT id, status, decisao, updated_at, titulo, orgao, uf,
                  coalesce(chave, 'sem_dados') AS grupo,
                  CASE WHEN chave IS NULL THEN 'Sem identificação'
                       WHEN $4 = 'uf' THEN chave
                       WHEN $4 = 'modalidade' THEN coalesce(nullif(btrim(modalidade), ''), 'Modalidade ' || chave)
                       ELSE coalesce(nullif(btrim(orgao), ''), 'Órgão ' || chave)
                  END AS rotulo
             FROM identificadas
         ), totais AS (
           SELECT count(*)::int AS total,
                  count(*) FILTER (WHERE status NOT IN ('ganha','perdida','arquivada'))::int AS etapas_nao_finais,
                  count(*) FILTER (WHERE status = 'proposta')::int AS propostas,
                  count(*) FILTER (WHERE status = 'ganha')::int AS ganhas,
                  count(*) FILTER (WHERE status = 'perdida')::int AS perdidas,
                  count(*) FILTER (WHERE status = 'arquivada')::int AS arquivadas,
                  count(*) FILTER (WHERE decisao = 'participar')::int AS participar,
                  count(*) FILTER (WHERE decisao = 'nao_participar')::int AS nao_participar,
                  count(*) FILTER (WHERE decisao IS NULL)::int AS sem_decisao
             FROM carteira
         ), agregados AS MATERIALIZED (
           SELECT grupo, count(*)::int AS total,
                  count(*) FILTER (WHERE status NOT IN ('ganha','perdida','arquivada'))::int AS etapas_nao_finais,
                  count(*) FILTER (WHERE status = 'proposta')::int AS propostas,
                  count(*) FILTER (WHERE status = 'ganha')::int AS ganhas,
                  count(*) FILTER (WHERE status = 'perdida')::int AS perdidas,
                  count(*) FILTER (WHERE status = 'arquivada')::int AS arquivadas,
                  count(*) FILTER (WHERE decisao IS NULL)::int AS sem_decisao
             FROM carteira GROUP BY grupo
         ), rotulos AS (
           SELECT DISTINCT ON (grupo) grupo, rotulo FROM carteira
            ORDER BY grupo, updated_at DESC, id ASC
         ), grupos AS MATERIALIZED (
           SELECT a.*, r.rotulo FROM agregados a JOIN rotulos r USING (grupo)
         ), total_grupos AS (
           SELECT count(*)::int AS total FROM grupos
         ), pag_grupos AS (
           SELECT total, greatest(1, ceil(total::numeric / $11)::int) AS paginas,
                  least($10, greatest(1, ceil(total::numeric / $11)::int))::int AS pagina
             FROM total_grupos
         ), destaques AS (
           SELECT * FROM grupos
            ORDER BY (grupo = 'sem_dados'), (ganhas + perdidas) DESC, total DESC, grupo ASC
            LIMIT $11 OFFSET (SELECT (pagina - 1)::bigint * $11 FROM pag_grupos)
         ), filtrada AS (
           SELECT id, status, decisao, updated_at, titulo, orgao, uf, grupo FROM carteira
            WHERE ($5::text IS NULL OR grupo = $5)
              AND ($6::text IS NULL OR status = $6)
              AND ($7::text IS NULL OR decisao = $7 OR ($7 = 'sem_decisao' AND decisao IS NULL))
         ), contagem AS (
           SELECT count(*)::int AS total FROM filtrada
         ), paginacao AS (
           SELECT total, greatest(1, ceil(total::numeric / $9)::int) AS paginas,
                  least($8, greatest(1, ceil(total::numeric / $9)::int))::int AS pagina
             FROM contagem
         ), registros AS (
           SELECT * FROM filtrada ORDER BY updated_at DESC, id ASC
            LIMIT $9 OFFSET (SELECT (pagina - 1)::bigint * $9 FROM paginacao)
         )
         SELECT CASE WHEN EXISTS(SELECT 1 FROM vinculo) THEN 'pronto' ELSE 'sem_empresa' END AS estado,
                now() AS gerado_em, row_to_json(totais) AS totais,
                coalesce((SELECT jsonb_object_agg(status, quantidade)
                            FROM (SELECT status, count(*)::int AS quantidade FROM carteira GROUP BY status) s),
                         '{}'::jsonb) AS etapas,
                jsonb_build_object('status', $6::text, 'decisao', $7::text, 'pagina', p.pagina,
                  'limite', $9::int, 'total', p.total, 'paginas', p.paginas) AS filtro,
                coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.updated_at DESC, r.id ASC) FROM registros r),
                         '[]'::jsonb) AS data,
                jsonb_build_object('dimensao', $4::text, 'grupo', $5::text,
                  'rotulo_grupo', (SELECT rotulo FROM grupos WHERE grupo = $5),
                  'total_grupo', CASE WHEN $5 IS NULL THEN totais.total
                                     ELSE coalesce((SELECT total FROM grupos WHERE grupo = $5), 0) END,
                  'sem_dados', coalesce((SELECT total FROM grupos WHERE grupo = 'sem_dados'), 0),
                  'pagina', g.pagina, 'limite', $11::int, 'total_grupos', g.total, 'paginas', g.paginas,
                  'grupos', coalesce((SELECT jsonb_agg(to_jsonb(d) ORDER BY (d.grupo = 'sem_dados'),
                    (d.ganhas + d.perdidas) DESC, d.total DESC, d.grupo ASC) FROM destaques d), '[]'::jsonb)
                ) AS estrategia
           FROM totais CROSS JOIN paginacao p CROSS JOIN pag_grupos g`,
    [
      tenantId,
      empresaId,
      sub,
      filtro.dimensao,
      filtro.grupo ?? null,
      filtro.status ?? null,
      filtro.decisao ?? null,
      filtro.pagina,
      CARTEIRA_LIMITE,
      filtro.pagina_grupos,
      LIMITE_GRUPOS,
      UFS,
    ],
  );
  const r = rows[0]!;
  return r.estado === 'pronto' ? r : { estado: 'sem_empresa' };
}
