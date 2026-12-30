import {
  JANELA_HISTORICA_DIAS,
  MIN_AMOSTRAS_PROJECAO,
  projetarValorHistorico,
  type AmostraHistorica,
} from '@licitecomigo/shared';
import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { z } from 'zod';
import { ANALISE_ROLES } from './auth.js';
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

type Alvo = {
  id: string;
  fonte: string;
  id_externo: string;
  orgao_cnpj: string | null;
  codigo_modalidade: number | null;
  valor_estimado: string | null;
  valor_homologado: string | null;
  situacao: string | null;
};
type Chave = { orgao_cnpj: string; codigo_modalidade: number };
const chave = (orgao: string, modalidade: number) => `${orgao}:${modalidade}`;
const situacaoInvalida = /suspens|revog|anula|cancel|fracass|desert/i;

function temChave(alvo: Alvo): alvo is Alvo & Chave {
  return (
    /^\d{14}$/.test(alvo.orgao_cnpj ?? '') &&
    Number.isInteger(alvo.codigo_modalidade) &&
    (alvo.codigo_modalidade ?? 0) > 0
  );
}

function elegivel(alvo: Alvo): alvo is Alvo & Chave {
  return (
    temChave(alvo) &&
    !situacaoInvalida.test(alvo.situacao ?? '') &&
    !/homologad/i.test(alvo.situacao ?? '') &&
    !(Number(alvo.valor_homologado) > 0) &&
    Number(alvo.valor_estimado) > 0
  );
}

/**
 * Complemento opcional do ranking. Não altera nota, ordenação, lucro ou o perfil;
 * não consulta fontes externas, nem usa dados de outras empresas assinantes.
 */
export function registerProjecaoHistoricaRoutes(app: FastifyInstance, pool: Pool | undefined) {
  app.get('/analise/projecoes', async (request, reply) => {
    if (!requireRoles(reply, request, ANALISE_ROLES)) return reply;
    if (!pool) return sendDatabaseUnavailable(reply);
    const { ids } = querySchema.parse(request.query);
    const agora = new Date();
    const inicio = new Date(agora.getTime() - JANELA_HISTORICA_DIAS * 86_400_000);
    const data = await withTenant(pool, authContext(request), async (client) => {
      // A projeção é complementar: limite local da consulta para não prender
      // conexões do catálogo durante picos de utilização.
      await client.query("SET LOCAL statement_timeout = '5s'");
      // Mesmo escopo de nichos e catálogo que as análises já existentes.
      const filters = await scopedFilters(client, request, {
        ids: ids.join(','),
        page_size: 10,
        facetas: false,
        situacao_prazo: 'abertas',
      });
      const consulta = buildEditalExportQuery(filters, { userId: request.user.sub }, 10);
      const { rows: alvos } = await client.query<Alvo>(consulta.text, consulta.values);
      const elegiveis = alvos.filter(elegivel);
      const pares = [
        ...new Map(
          elegiveis.map((alvo) => [
            chave(alvo.orgao_cnpj, alvo.codigo_modalidade),
            { orgao_cnpj: alvo.orgao_cnpj, codigo_modalidade: alvo.codigo_modalidade },
          ]),
        ).values(),
      ];
      const resultados = new Map<string, AmostraHistorica>();
      if (pares.length > 0) {
        // Só catálogo público PNCP, nunca registros próprios dos assinantes.
        // Uma contratação por identificador PNCP por chave, preferindo a versão mais recente.
        // Deduplicação antecede o filtro de validade para não ressuscitar versão cancelada.
        const { rows } = await client.query<Chave & AmostraHistorica>(
          `WITH chaves AS (
             SELECT * FROM jsonb_to_recordset($1::jsonb)
               AS x(orgao_cnpj text, codigo_modalidade int)
           ), unicos AS (
             SELECT DISTINCT ON (e.orgao_cnpj, e.codigo_modalidade, e.id_externo)
                    e.orgao_cnpj, e.codigo_modalidade, e.id_externo, e.situacao,
                    e.data_encerramento_proposta, e.valor_estimado, e.valor_homologado
               FROM editais e JOIN chaves c USING (orgao_cnpj, codigo_modalidade)
              WHERE e.fonte = 'pncp' AND e.tenant_id IN (SELECT id FROM plataforma_tenants)
                AND e.id_externo <> ALL($4::text[]) AND e.id_externo <> ''
              ORDER BY e.orgao_cnpj, e.codigo_modalidade, e.id_externo,
                       COALESCE(e.data_atualizacao, e.updated_at) DESC, e.id DESC
           ), amostras AS (
             SELECT orgao_cnpj, codigo_modalidade,
                    (valor_homologado / NULLIF(valor_estimado, 0))::float8 AS razao
               FROM unicos
              WHERE data_encerramento_proposta >= $2::timestamptz
                AND data_encerramento_proposta < $3::timestamptz
                AND valor_estimado > 0 AND valor_homologado > 0
                AND COALESCE(situacao, '') !~* '(suspens|revog|anula|cancel|fracass|desert)'
           )
           SELECT orgao_cnpj, codigo_modalidade, count(*)::int AS amostras,
                  percentile_cont(0.25) WITHIN GROUP (ORDER BY razao) AS q25,
                  percentile_cont(0.5) WITHIN GROUP (ORDER BY razao) AS mediana,
                  percentile_cont(0.75) WITHIN GROUP (ORDER BY razao) AS q75
             FROM amostras GROUP BY orgao_cnpj, codigo_modalidade`,
          [
            JSON.stringify(pares),
            inicio,
            agora,
            alvos.filter((alvo) => alvo.fonte === 'pncp').map((alvo) => alvo.id_externo),
          ],
        );
        for (const row of rows) resultados.set(chave(row.orgao_cnpj, row.codigo_modalidade), row);
      }
      return alvos.map((alvo) => {
        const utilizavel = elegivel(alvo);
        return {
          edital_id: alvo.id,
          projecao: utilizavel
            ? projetarValorHistorico(
                Number(alvo.valor_estimado),
                resultados.get(chave(alvo.orgao_cnpj, alvo.codigo_modalidade)) ?? null,
              )
            : projetarValorHistorico(null, null),
        };
      });
    });
    reply.header('Cache-Control', 'no-store');
    return reply.send({
      dias: JANELA_HISTORICA_DIAS,
      minimo_amostras: MIN_AMOSTRAS_PROJECAO,
      observacao_inicio: inicio.toISOString(),
      observacao_fim: agora.toISOString(),
      data,
    });
  });
}
