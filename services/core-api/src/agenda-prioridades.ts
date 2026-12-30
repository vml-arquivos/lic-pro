import type { DbClient } from './request-context.js';

export const AGENDA_LIMITE_POR_GRUPO = 10;

/**
 * Uma consulta, uma fotografia do banco. Os contadores usam todas as pendências
 * visíveis, não só as linhas mostradas. O escopo vem da sessão autenticada.
 * Não altera prazo, prioridade, decisão ou status de nenhum registro.
 */
export async function agendaPrioridades(
  client: DbClient,
  tenantId: string,
  empresaId: string | null,
) {
  const result = await client.query(
    `WITH pendencias AS (
       SELECT p.id, p.empresa_id, p.oportunidade_id, p.titulo, p.vence_em,
              'prazo'::text AS tipo, NULL::text AS prioridade
         FROM prazos_agenda p
        WHERE p.tenant_id = $1
          AND ($2::uuid IS NULL OR p.empresa_id = $2)
          AND p.status IN ('aberto', 'atrasado')
       UNION ALL
       SELECT t.id, t.empresa_id, t.oportunidade_id, t.titulo, t.vence_em,
              'tarefa'::text, t.prioridade
         FROM tarefas t
        WHERE t.tenant_id = $1
          AND ($2::uuid IS NULL OR t.empresa_id = $2)
          AND t.status IN ('aberta', 'em_andamento')
     ), classificadas AS (
       SELECT p.*,
              CASE
                WHEN p.vence_em < now() THEN 'vencidos'
                WHEN p.vence_em <= now() + interval '168 hours' THEN 'proximos'
                WHEN p.prioridade IN ('alta', 'urgente') THEN 'prioritarias'
                ELSE NULL
              END AS grupo
         FROM pendencias p
     ), totais AS (
       SELECT count(*) FILTER (WHERE tipo = 'prazo')::int AS prazos_abertos,
              count(*) FILTER (WHERE tipo = 'tarefa')::int AS tarefas_abertas,
              count(*) FILTER (WHERE grupo = 'vencidos')::int AS vencidos,
              count(*) FILTER (WHERE grupo = 'proximos')::int AS proximos,
              count(*) FILTER (WHERE grupo = 'prioritarias')::int AS prioritarias,
              count(*) FILTER (WHERE tipo = 'tarefa' AND vence_em IS NULL)::int AS tarefas_sem_data
         FROM classificadas
     ), ordenadas AS (
       SELECT c.*, row_number() OVER (
                PARTITION BY c.grupo
                ORDER BY CASE WHEN c.grupo = 'prioritarias'
                           THEN CASE c.prioridade WHEN 'urgente' THEN 0 ELSE 1 END ELSE 0 END,
                         c.vence_em NULLS LAST,
                         CASE c.prioridade WHEN 'urgente' THEN 0 WHEN 'alta' THEN 1
                           WHEN 'normal' THEN 2 WHEN 'baixa' THEN 3 ELSE 4 END,
                         c.tipo, c.id
              ) AS posicao
         FROM classificadas c
        WHERE c.grupo IS NOT NULL
     ), destaques AS (
       SELECT r.id, r.tipo, r.titulo, r.vence_em, r.prioridade, r.grupo, r.posicao,
              o.id AS oportunidade_id, e.titulo AS edital_titulo
         FROM ordenadas r
         LEFT JOIN oportunidades_salvas o
           ON o.id = r.oportunidade_id AND o.tenant_id = $1 AND o.empresa_id = r.empresa_id
         LEFT JOIN editais e ON e.id = o.edital_id
        WHERE r.posicao <= $3
     )
     SELECT now() AS gerado_em, $3::int AS limite_por_grupo,
            row_to_json(totais) AS totais,
            coalesce((SELECT jsonb_agg(to_jsonb(d) - 'posicao' ORDER BY d.grupo, d.posicao)
                        FROM destaques d), '[]'::jsonb) AS destaques
       FROM totais`,
    [tenantId, empresaId, AGENDA_LIMITE_POR_GRUPO],
  );
  // Uma agregação sem GROUP BY sempre produz uma linha, mesmo sem pendências.
  return result.rows[0]!;
}
