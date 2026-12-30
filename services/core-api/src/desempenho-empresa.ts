import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { z } from 'zod';
import { withTenant } from './db.js';
import { scopedFilters } from './radar.js';
import { authContext, requireRoles, sendDatabaseUnavailable } from './request-context.js';
import { buildEditalExportQuery } from './search.js';

const querySchema = z.object({
  ids: z
    .string()
    .max(369)
    .transform((value) => value.split(',').map((id) => id.trim()))
    .pipe(z.array(z.string().uuid()).min(1).max(10))
    .transform((ids) => [...new Set(ids)]),
});
type Alvo = { id: string; uf: string | null; codigo_modalidade: number | null };
type Resultado = { ganhas: number; perdidas: number };

/** Histórico da carteira, não probabilidade de vitória. Sem empresa vinculada, não agrega o tenant. */
export function registerDesempenhoEmpresaRoutes(app: FastifyInstance, pool: Pool | undefined) {
  app.get('/analise/desempenho-empresa', async (request, reply) => {
    if (!requireRoles(reply, request, ['admin', 'operador', 'colaborador'])) return reply;
    if (!pool) return sendDatabaseUnavailable(reply);
    const { ids } = querySchema.parse(request.query);
    const { tenantId, empresaId, sub } = request.user;
    if (!empresaId) return reply.send({ estado: 'sem_empresa', data: [] });
    const resposta = await withTenant(pool, authContext(request), async (client) => {
      await client.query("SET LOCAL statement_timeout = '5s'");
      // Revalida o vínculo ativo em cada consulta; o JWT isolado não basta.
      const vinculo = await client.query(
        `SELECT 1 FROM empresa_usuarios eu
           JOIN empresas e ON e.id = eu.empresa_id AND e.tenant_id = eu.tenant_id
          WHERE eu.tenant_id = $1 AND eu.empresa_id = $2 AND eu.usuario_id = $3
            AND eu.ativo AND e.ativo`,
        [tenantId, empresaId, sub],
      );
      if (!vinculo.rowCount) return { estado: 'sem_empresa', data: [] };
      const filters = await scopedFilters(client, request, {
        ids: ids.join(','),
        page_size: 10,
        facetas: false,
        situacao_prazo: 'abertas',
      });
      const consulta = buildEditalExportQuery(filters, { userId: sub }, 10);
      const { rows: alvos } = await client.query<Alvo>(consulta.text, consulta.values);
      const { rows } = await client.query<Resultado & { edital_id: string; comparavel: boolean }>(
        `WITH alvos AS (
           SELECT * FROM jsonb_to_recordset($3::jsonb)
             AS x(id uuid, uf text, codigo_modalidade int)
         ), finalizadas AS MATERIALIZED (
           SELECT o.edital_id, o.status, e.uf, e.codigo_modalidade
             FROM oportunidades_salvas o JOIN editais e ON e.id = o.edital_id
            WHERE o.tenant_id = $1 AND o.empresa_id = $2
              AND o.status IN ('ganha', 'perdida')
         )
         SELECT a.id AS edital_id,
                coalesce(a.uf ~ '^[A-Z]{2}$' AND a.codigo_modalidade > 0, false) AS comparavel,
                count(f.edital_id) FILTER (WHERE f.status = 'ganha')::int AS ganhas,
                count(f.edital_id) FILTER (WHERE f.status = 'perdida')::int AS perdidas
           FROM alvos a LEFT JOIN finalizadas f
             ON f.uf = a.uf AND f.codigo_modalidade = a.codigo_modalidade
            AND a.codigo_modalidade > 0 AND a.uf ~ '^[A-Z]{2}$' AND f.edital_id <> a.id
          GROUP BY a.id, a.uf, a.codigo_modalidade`,
        [
          tenantId,
          empresaId,
          JSON.stringify(
            alvos.map(({ id, uf, codigo_modalidade }) => ({ id, uf, codigo_modalidade })),
          ),
        ],
      );
      return { estado: 'pronto', data: rows };
    });
    return reply.send(resposta);
  });
}
