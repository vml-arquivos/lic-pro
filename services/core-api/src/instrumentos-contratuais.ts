import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { z } from 'zod';
import { withTenant } from './db.js';
import { OPERATION_ROLES } from './auth.js';
import { audit, authContext, requireRoles, sendDatabaseUnavailable } from './request-context.js';

const TIPOS = ['contrato', 'ata'] as const;
const STATUS = ['formalizacao', 'vigente', 'encerrado', 'cancelado'] as const;
const tipo = z.enum(TIPOS);
const status = z.enum(STATUS);
const idParams = z.object({ id: z.string().uuid() });
const filtros = z
  .object({
    oportunidade_id: z.string().uuid().optional(),
    instrumento_id: z.string().uuid().optional(),
    tipo: tipo.optional(),
    status: status.optional(),
    pagina: z.coerce.number().int().min(1).max(1_000_000).default(1),
  })
  .strict();
const campos = z
  .object({
    tipo,
    numero: z.string().trim().min(1).max(120),
    objeto: z.string().trim().min(1).max(1000),
    status,
    inicio: z.string().date().nullable(),
    fim: z.string().date().nullable(),
    valor_centavos: z.number().int().min(0).max(999999999999).nullable(),
    observacoes: z.string().trim().max(4000).nullable(),
  })
  .strict();
const datasValidas = (data: { inicio: string | null; fim: string | null }) =>
  !data.inicio || !data.fim || data.inicio <= data.fim;
const criar = campos.refine(datasValidas, {
  path: ['fim'],
  message: 'O fim não pode anteceder o início.',
});
const alterar = campos
  .extend({ versao: z.number().int().min(1).max(2147483646) })
  .refine(datasValidas, { path: ['fim'], message: 'O fim não pode anteceder o início.' });

function empresa(request: FastifyRequest, reply: FastifyReply): string | null {
  if (!requireRoles(reply, request, OPERATION_ROLES)) return null;
  const id = request.user.empresaId;
  if (!id) {
    reply.code(403).send({
      error: 'empresa_necessaria',
      message: 'A gestão contratual exige uma empresa identificada na sessão.',
    });
    return null;
  }
  return id;
}
function duplicado(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505';
}
function duplicidade(reply: FastifyReply) {
  return reply.code(409).send({
    error: 'instrumento_duplicado',
    message: 'Já existe um instrumento deste tipo e número nesta oportunidade.',
  });
}
const COLUNAS = `id, oportunidade_id, edital_titulo, orgao, tipo, numero, objeto, status,
  inicio::text AS inicio, fim::text AS fim, valor_centavos::float8 AS valor_centavos,
  observacoes, versao, created_at, updated_at`;

/** Instrumentos registrados manualmente. Nenhuma inferência de contrato, vigência ou receita. */
export function registerInstrumentosContratuais(
  app: FastifyInstance,
  { pool }: { pool: Pool | undefined },
) {
  app.get('/opportunities/contratos', async (request, reply) => {
    const company = empresa(request, reply);
    if (!company) return reply;
    if (!pool) return sendDatabaseUnavailable(reply);
    const f = filtros.parse(request.query);
    const result = await withTenant(pool, authContext(request), async (client) => {
      const r = await client.query(
        `WITH base AS MATERIALIZED (
          SELECT ${COLUNAS}, timezone('America/Sao_Paulo', now())::date AS hoje
          FROM instrumentos_contratuais
          WHERE tenant_id = $1 AND empresa_id = $2 AND ($3::uuid IS NULL OR oportunidade_id = $3)
        ), totais AS (
          SELECT count(*)::int AS total,
            count(*) FILTER (WHERE status = 'formalizacao')::int AS formalizacao,
            count(*) FILTER (WHERE status = 'vigente')::int AS vigente,
            count(*) FILTER (WHERE status = 'encerrado')::int AS encerrado,
            count(*) FILTER (WHERE status = 'cancelado')::int AS cancelado,
            count(*) FILTER (WHERE status = 'vigente' AND fim::date < hoje)::int AS vencidos,
            count(*) FILTER (WHERE status = 'vigente' AND fim::date BETWEEN hoje AND hoje + 30)::int AS vencendo,
            count(*) FILTER (WHERE status = 'vigente' AND fim IS NULL)::int AS sem_fim
          FROM base
        ), filtrada AS (
          SELECT * FROM base WHERE ($4::text IS NULL OR tipo = $4) AND ($5::text IS NULL OR status = $5)
            AND ($7::uuid IS NULL OR id=$7)
        ), contagem AS (
          SELECT count(*)::int AS total FROM filtrada
        ), limites AS (
          SELECT total, greatest(1,ceil(total::numeric / 25)::int) AS paginas,
            least($6::int,greatest(1,ceil(total::numeric / 25)::int)) AS pagina FROM contagem
        ), registros AS (
          SELECT * FROM filtrada ORDER BY updated_at DESC, id ASC
          LIMIT 25 OFFSET (SELECT (pagina-1)::bigint * 25 FROM limites)
        )
        SELECT row_to_json(totais) AS totais,
          jsonb_build_object('total',l.total,'pagina',l.pagina,'paginas',l.paginas,'limite',25) AS filtro,
          coalesce((SELECT jsonb_agg(to_jsonb(r)-'hoje' ORDER BY r.updated_at DESC,r.id ASC) FROM registros r),'[]'::jsonb) AS data,
          timezone('America/Sao_Paulo',now())::date::text AS hoje
        FROM totais CROSS JOIN limites l`,
        [
          request.user.tenantId,
          company,
          f.oportunidade_id ?? null,
          f.tipo ?? null,
          f.status ?? null,
          f.pagina,
          f.instrumento_id ?? null,
        ],
      );
      return r.rows[0];
    });
    return reply.header('cache-control', 'private, no-store').send(result);
  });

  app.post('/opportunities/:id/contratos', async (request, reply) => {
    const company = empresa(request, reply);
    if (!company) return reply;
    if (!pool) return sendDatabaseUnavailable(reply);
    const { id } = idParams.parse(request.params);
    const body = criar.parse(request.body);
    try {
      const result = await withTenant(pool, authContext(request), async (client) => {
        // Bloqueia a etapa durante a criação explícita; não converte o pipeline.
        const o = (
          await client.query<{ status: string; titulo: string; orgao: string | null }>(
            `SELECT o.status, e.titulo, e.orgao FROM oportunidades_salvas o JOIN editais e ON e.id = o.edital_id
            WHERE o.id = $1 AND o.tenant_id = $2 AND o.empresa_id = $3 FOR SHARE OF o`,
            [id, request.user.tenantId, company],
          )
        ).rows[0];
        if (!o) return { kind: 'missing' } as const;
        if (o.status !== 'ganha') return { kind: 'not_won' } as const;
        const r = (
          await client.query(
            `INSERT INTO instrumentos_contratuais
           (tenant_id, empresa_id, oportunidade_id, edital_titulo, orgao, tipo, numero, objeto, status, inicio, fim, valor_centavos, observacoes)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING ${COLUNAS}`,
            [
              request.user.tenantId,
              company,
              id,
              o.titulo,
              o.orgao,
              body.tipo,
              body.numero,
              body.objeto,
              body.status,
              body.inicio,
              body.fim,
              body.valor_centavos,
              body.observacoes,
            ],
          )
        ).rows[0];
        await audit(client, request, 'instrumento.created', 'instrumento_contratual', r.id, {
          tipo: body.tipo,
          status: body.status,
          oportunidade_id: id,
        });
        return { kind: 'ok', row: r } as const;
      });
      if (result.kind === 'missing')
        return reply.code(404).send({ error: 'opportunity_not_found' });
      if (result.kind === 'not_won')
        return reply.code(409).send({
          error: 'oportunidade_nao_ganha',
          message: 'Registre o resultado da oportunidade antes de cadastrar um instrumento.',
        });
      return reply.code(201).header('cache-control', 'private, no-store').send(result.row);
    } catch (error) {
      if (duplicado(error)) return duplicidade(reply);
      throw error;
    }
  });

  app.patch('/opportunities/contratos/:id', async (request, reply) => {
    const company = empresa(request, reply);
    if (!company) return reply;
    if (!pool) return sendDatabaseUnavailable(reply);
    const { id } = idParams.parse(request.params);
    const body = alterar.parse(request.body);
    try {
      const result = await withTenant(pool, authContext(request), async (client) => {
        const old = (
          await client.query<{ versao: number; status: string }>(
            `SELECT versao,status FROM instrumentos_contratuais WHERE id=$1 AND tenant_id=$2 AND empresa_id=$3 FOR UPDATE`,
            [id, request.user.tenantId, company],
          )
        ).rows[0];
        if (!old) return { kind: 'missing' } as const;
        if (old.versao !== body.versao) return { kind: 'conflict' } as const;
        const r = (
          await client.query(
            `UPDATE instrumentos_contratuais SET tipo=$4, numero=$5, objeto=$6, status=$7, inicio=$8,
           fim=$9, valor_centavos=$10, observacoes=$11, versao=versao+1, updated_at=now()
           WHERE id=$1 AND tenant_id=$2 AND empresa_id=$3 RETURNING ${COLUNAS}`,
            [
              id,
              request.user.tenantId,
              company,
              body.tipo,
              body.numero,
              body.objeto,
              body.status,
              body.inicio,
              body.fim,
              body.valor_centavos,
              body.observacoes,
            ],
          )
        ).rows[0];
        await audit(client, request, 'instrumento.updated', 'instrumento_contratual', id, {
          tipo: body.tipo,
          status_anterior: old.status,
          status: body.status,
          versao: r.versao,
        });
        return { kind: 'ok', row: r } as const;
      });
      if (result.kind === 'missing')
        return reply.code(404).send({ error: 'instrumento_not_found' });
      if (result.kind === 'conflict')
        return reply.code(409).send({
          error: 'instrumento_desatualizado',
          message: 'O registro foi atualizado por outra sessão. Recarregue antes de editar.',
        });
      return reply.header('cache-control', 'private, no-store').send(result.row);
    } catch (error) {
      if (duplicado(error)) return duplicidade(reply);
      throw error;
    }
  });
}
