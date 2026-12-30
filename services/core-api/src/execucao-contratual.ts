import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { z } from 'zod';
import { OPERATION_ROLES } from './auth.js';
import { withTenant } from './db.js';
import { audit, authContext, requireRoles, sendDatabaseUnavailable } from './request-context.js';

const tipo = z.enum(['entrega', 'medicao', 'recebimento']);
const status = z.enum(['previsto', 'realizado', 'cancelado']);
const params = z.object({ id: z.string().uuid() });
const paramsRegistro = params.extend({ registroId: z.string().uuid() });
const filtros = z
  .object({
    tipo: tipo.optional(),
    status: status.optional(),
    pagina: z.coerce.number().int().min(1).max(1_000_000).default(1),
  })
  .strict();
const campos = z
  .object({
    tipo,
    status,
    descricao: z.string().trim().min(1).max(1000),
    referencia: z.string().trim().min(1).max(120).nullable(),
    data_prevista: z.string().date().nullable(),
    data_realizada: z.string().date().nullable(),
    valor_centavos: z.number().int().min(0).max(999999999999).nullable(),
  })
  .strict();
type Campos = z.infer<typeof campos>;
function validar(body: Campos, ctx: z.RefinementCtx) {
  if ((body.status === 'realizado') !== (body.data_realizada !== null))
    ctx.addIssue({
      code: 'custom',
      path: ['data_realizada'],
      message: 'A data de realização é obrigatória apenas para registro realizado.',
    });
  if (
    body.tipo === 'recebimento' &&
    body.status === 'realizado' &&
    (!body.referencia || body.valor_centavos === null || body.valor_centavos <= 0)
  )
    ctx.addIssue({
      code: 'custom',
      path: ['valor_centavos'],
      message: 'Recebimento realizado exige referência e valor positivo informado.',
    });
}
const criar = campos.superRefine(validar);
const alterar = campos
  .extend({ versao: z.number().int().min(1).max(2147483646) })
  .superRefine(validar);
const COLUNAS = `id, tipo, descricao, referencia, status, data_prevista::text AS data_prevista,
  data_realizada::text AS data_realizada, valor_centavos::float8 AS valor_centavos, versao, created_at, updated_at`;
const base = '/opportunities/contratos/:id/execucao';
function empresa(request: FastifyRequest, reply: FastifyReply): string | null {
  if (!requireRoles(reply, request, OPERATION_ROLES)) return null;
  if (request.user.empresaId) return request.user.empresaId;
  reply.code(403).send({
    error: 'empresa_necessaria',
    message: 'A execução contratual exige uma empresa identificada na sessão.',
  });
  return null;
}
function duplicado(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505';
}
function respostaDuplicado(reply: FastifyReply) {
  return reply.code(409).send({
    error: 'execucao_referencia_duplicada',
    message:
      'Já existe um registro deste tipo com esta referência no instrumento. Consulte a lista antes de tentar novamente.',
  });
}
function futuro(reply: FastifyReply) {
  return reply.code(400).send({
    error: 'data_realizada_futura',
    message: 'A data realizada não pode estar no futuro (horário de Brasília).',
  });
}
function ausente(reply: FastifyReply) {
  return reply.code(404).send({
    error: 'execucao_not_found',
    message: 'Instrumento ou registro não encontrado neste escopo.',
  });
}
function valores(b: Campos) {
  return [
    b.tipo,
    b.descricao,
    b.referencia,
    b.status,
    b.data_prevista,
    b.data_realizada,
    b.valor_centavos,
  ];
}

/** Registros operacionais privados; não emite nota, atesta entrega, concilia ou executa pagamento. */
export function registerExecucaoContratual(
  app: FastifyInstance,
  { pool }: { pool: Pool | undefined },
) {
  app.get(base, async (request, reply) => {
    const company = empresa(request, reply);
    if (!company) return reply;
    if (!pool) return sendDatabaseUnavailable(reply);
    const { id } = params.parse(request.params);
    const f = filtros.parse(request.query);
    const result = await withTenant(pool, authContext(request), async (client) => {
      // Uma única consulta para instrumento, indicadores e paginação no mesmo snapshot.
      const r = await client.query(
        `
        WITH instrumento AS MATERIALIZED (
          SELECT id,tipo,numero,objeto,status,orgao FROM instrumentos_contratuais
          WHERE id=$1 AND tenant_id=$2 AND empresa_id=$3
        ), escopo AS MATERIALIZED (
          SELECT ${COLUNAS}, timezone('America/Sao_Paulo',now())::date AS hoje
          FROM registros_execucao_contratual WHERE instrumento_id=$1 AND tenant_id=$2 AND empresa_id=$3
        ), totais AS (
          SELECT count(*)::int AS total,
            count(*) FILTER (WHERE status='previsto')::int AS previstos,
            count(*) FILTER (WHERE status='realizado')::int AS realizados,
            count(*) FILTER (WHERE status='cancelado')::int AS cancelados,
            count(*) FILTER (WHERE status='previsto' AND data_prevista::date < hoje)::int AS atrasados,
            count(*) FILTER (WHERE status='previsto' AND data_prevista::date BETWEEN hoje AND hoje+7)::int AS proximos,
            count(*) FILTER (WHERE status='previsto' AND data_prevista IS NULL)::int AS sem_data,
            count(*) FILTER (WHERE tipo='recebimento' AND status='realizado')::int AS recebimentos,
            coalesce(sum(valor_centavos::bigint) FILTER (WHERE tipo='recebimento' AND status='realizado'),0)::text AS recebido_centavos
          FROM escopo
        ), filtrada AS (
          SELECT * FROM escopo WHERE ($4::text IS NULL OR tipo=$4) AND ($5::text IS NULL OR status=$5)
        ), contagem AS (
          SELECT count(*)::int AS total FROM filtrada
        ), limites AS (
          SELECT total,greatest(1,ceil(total::numeric/25)::int) AS paginas,
            least($6::int,greatest(1,ceil(total::numeric/25)::int)) AS pagina FROM contagem
        ), registros AS (
          SELECT * FROM filtrada ORDER BY updated_at DESC,id ASC
          LIMIT 25 OFFSET (SELECT (pagina-1)::bigint*25 FROM limites)
        )
        SELECT row_to_json(instrumento) AS instrumento, row_to_json(totais) AS totais,
          jsonb_build_object('total',l.total,'pagina',l.pagina,'paginas',l.paginas,'limite',25) AS filtro,
          coalesce((SELECT jsonb_agg(to_jsonb(r)-'hoje' ORDER BY r.updated_at DESC,r.id ASC) FROM registros r),'[]'::jsonb) AS data,
          timezone('America/Sao_Paulo',now())::date::text AS hoje
        FROM instrumento CROSS JOIN totais CROSS JOIN limites l`,
        [id, request.user.tenantId, company, f.tipo ?? null, f.status ?? null, f.pagina],
      );
      return r.rows[0];
    });
    if (!result) return ausente(reply);
    return reply.header('cache-control', 'private, no-store').send(result);
  });
  app.post(base, async (request, reply) => {
    const company = empresa(request, reply);
    if (!company) return reply;
    if (!pool) return sendDatabaseUnavailable(reply);
    const { id } = params.parse(request.params);
    const b = criar.parse(request.body);
    try {
      const result = await withTenant(pool, authContext(request), async (client) => {
        const pai = (
          await client.query<{ hoje: string }>(
            `SELECT timezone('America/Sao_Paulo',now())::date::text AS hoje FROM instrumentos_contratuais
            WHERE id=$1 AND tenant_id=$2 AND empresa_id=$3 FOR SHARE`,
            [id, request.user.tenantId, company],
          )
        ).rows[0];
        if (!pai) return { kind: 'missing' } as const;
        if (b.data_realizada && b.data_realizada > pai.hoje) return { kind: 'future' } as const;
        const row = (
          await client.query(
            `INSERT INTO registros_execucao_contratual
          (instrumento_id,tenant_id,empresa_id,tipo,descricao,referencia,status,data_prevista,data_realizada,valor_centavos)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING ${COLUNAS}`,
            [id, request.user.tenantId, company, ...valores(b)],
          )
        ).rows[0];
        await audit(client, request, 'execucao.created', 'registro_execucao', row.id, {
          instrumento_id: id,
          tipo: b.tipo,
          status: b.status,
        });
        return { kind: 'ok', row } as const;
      });
      if (result.kind === 'missing') return ausente(reply);
      if (result.kind === 'future') return futuro(reply);
      return reply.code(201).header('cache-control', 'private, no-store').send(result.row);
    } catch (error) {
      if (duplicado(error)) return respostaDuplicado(reply);
      throw error;
    }
  });
  app.patch(base + '/:registroId', async (request, reply) => {
    const company = empresa(request, reply);
    if (!company) return reply;
    if (!pool) return sendDatabaseUnavailable(reply);
    const { id, registroId } = paramsRegistro.parse(request.params);
    const b = alterar.parse(request.body);
    try {
      const result = await withTenant(pool, authContext(request), async (client) => {
        const old = (
          await client.query<{ versao: number; status: string; hoje: string }>(
            `SELECT versao,status,timezone('America/Sao_Paulo',now())::date::text AS hoje
            FROM registros_execucao_contratual WHERE id=$1 AND instrumento_id=$2 AND tenant_id=$3 AND empresa_id=$4 FOR UPDATE`,
            [registroId, id, request.user.tenantId, company],
          )
        ).rows[0];
        if (!old) return { kind: 'missing' } as const;
        if (old.versao !== b.versao) return { kind: 'conflict' } as const;
        if (b.data_realizada && b.data_realizada > old.hoje) return { kind: 'future' } as const;
        const row = (
          await client.query(
            `UPDATE registros_execucao_contratual SET tipo=$5,descricao=$6,referencia=$7,
          status=$8,data_prevista=$9,data_realizada=$10,valor_centavos=$11,versao=versao+1,updated_at=now()
          WHERE id=$1 AND instrumento_id=$2 AND tenant_id=$3 AND empresa_id=$4 RETURNING ${COLUNAS}`,
            [registroId, id, request.user.tenantId, company, ...valores(b)],
          )
        ).rows[0];
        await audit(client, request, 'execucao.updated', 'registro_execucao', registroId, {
          instrumento_id: id,
          tipo: b.tipo,
          status_anterior: old.status,
          status: b.status,
          versao: row.versao,
        });
        return { kind: 'ok', row } as const;
      });
      if (result.kind === 'missing') return ausente(reply);
      if (result.kind === 'future') return futuro(reply);
      if (result.kind === 'conflict')
        return reply.code(409).send({
          error: 'execucao_desatualizada',
          message:
            'O registro foi atualizado por outra sessão. Recarregue a lista antes de editar.',
        });
      return reply.header('cache-control', 'private, no-store').send(result.row);
    } catch (error) {
      if (duplicado(error)) return respostaDuplicado(reply);
      throw error;
    }
  });
}
