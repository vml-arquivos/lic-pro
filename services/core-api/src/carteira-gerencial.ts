import type { DbClient } from './request-context.js';

export const CARTEIRA_LIMITE = 25;

/** Contagens e página partilham a mesma fotografia, sem o teto do quadro legado. */
export async function carteiraGerencial(
  client: DbClient,
  tenantId: string,
  empresaId: string | null,
  filtro: { status?: string | undefined; decisao?: string | undefined; pagina: number },
) {
  const result = await client.query(
    `WITH carteira AS MATERIALIZED (
       SELECT o.id, o.status, o.decisao, o.updated_at, e.titulo, e.orgao, e.uf
         FROM oportunidades_salvas o
         JOIN editais e ON e.id = o.edital_id
        WHERE o.tenant_id = $1
          AND ($2::uuid IS NULL OR o.empresa_id = $2)
     ), filtrada AS (
       SELECT * FROM carteira
        WHERE ($3::text IS NULL OR status = $3)
          AND ($4::text IS NULL OR decisao = $4 OR ($4 = 'sem_decisao' AND decisao IS NULL))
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
     ), contagem AS (
       SELECT count(*)::int AS total FROM filtrada
     ), paginacao AS (
       SELECT total, greatest(1, ceil(total::numeric / $6)::int) AS paginas,
              least($5, greatest(1, ceil(total::numeric / $6)::int))::int AS pagina
         FROM contagem
     ), registros AS (
       SELECT * FROM filtrada
        ORDER BY updated_at DESC, id ASC
        LIMIT $6 OFFSET (SELECT (pagina - 1)::bigint * $6 FROM paginacao)
     )
     SELECT now() AS gerado_em, row_to_json(totais) AS totais,
            coalesce((SELECT jsonb_object_agg(status, quantidade)
                        FROM (SELECT status, count(*)::int AS quantidade
                                FROM carteira GROUP BY status) s), '{}'::jsonb) AS etapas,
            jsonb_build_object('status', $3::text, 'decisao', $4::text,
              'pagina', p.pagina, 'limite', $6::int, 'total', p.total, 'paginas', p.paginas) AS filtro,
            coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.updated_at DESC, r.id ASC)
                        FROM registros r), '[]'::jsonb) AS data
       FROM totais CROSS JOIN paginacao p`,
    [
      tenantId,
      empresaId,
      filtro.status ?? null,
      filtro.decisao ?? null,
      filtro.pagina,
      CARTEIRA_LIMITE,
    ],
  );
  return result.rows[0]!;
}
