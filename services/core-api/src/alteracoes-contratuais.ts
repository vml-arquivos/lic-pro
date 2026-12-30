import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { z } from 'zod';
import { OPERATION_ROLES } from './auth.js';
import { withTenant } from './db.js';
import { audit, authContext, requireRoles, sendDatabaseUnavailable } from './request-context.js';

const tipo = z.enum(['aditivo', 'prorrogacao', 'renovacao']);
const status = z.enum(['em_analise', 'formalizado', 'cancelado']);
const params = z.object({ id: z.string().uuid() });
const paramsItem = params.extend({ alteracaoId: z.string().uuid() });
const versao = z.number().int().min(1).max(2147483646);
const filtros = z
  .object({
    tipo: tipo.optional(),
    status: status.optional(),
    pagina: z.coerce.number().int().min(1).max(1_000_000).default(1),
  })
  .strict();
const data = z.string().date().nullable();
const valor = z.number().int().min(0).max(999999999999).nullable();
const campos = z
  .object({
    tipo,
    referencia: z.string().trim().min(1).max(120),
    descricao: z.string().trim().min(1).max(2000),
    status: z.enum(['em_analise', 'formalizado']),
    data_prevista: data,
    data_formalizacao: data,
    fim_anterior: data,
    fim_novo: data,
    valor_anterior_centavos: valor,
    valor_novo_centavos: valor,
  })
  .strict();
type Campos = z.infer<typeof campos>;
function validar(b: Campos, ctx: z.RefinementCtx) {
  const issue = (path: string, message: string) =>
    ctx.addIssue({ code: 'custom', path: [path], message });
  if ((b.status === 'formalizado') !== (b.data_formalizacao !== null))
    issue('data_formalizacao', 'Informe a data documental apenas para formalizados.');
  if ((b.fim_anterior === null) !== (b.fim_novo === null))
    issue('fim_novo', 'Informe ambas as datas ou nenhuma.');
  if ((b.valor_anterior_centavos === null) !== (b.valor_novo_centavos === null))
    issue('valor_novo_centavos', 'Informe ambos os valores ou nenhum.');
  if (b.tipo === 'prorrogacao' && (!b.fim_anterior || !b.fim_novo || b.fim_novo <= b.fim_anterior))
    issue('fim_novo', 'Uma prorrogação de prazo exige fim anterior e novo fim posterior.');
}
const criar = campos.superRefine(validar);
const alterar = campos.extend({ versao }).superRefine(validar);
const cancelar = z.object({ versao, motivo: z.string().trim().min(1).max(1000) }).strict();
const BASE = '/opportunities/contratos/:id/alteracoes';
const COLUNAS = `id,tipo,referencia,descricao,status,data_prevista::text AS data_prevista,
  data_formalizacao::text AS data_formalizacao,fim_anterior::text AS fim_anterior,fim_novo::text AS fim_novo,
  valor_anterior_centavos::float8 AS valor_anterior_centavos,valor_novo_centavos::float8 AS valor_novo_centavos,
  motivo_cancelamento,cancelado_em,versao,created_at,updated_at`;
function empresa(request: FastifyRequest, reply: FastifyReply) {
  if (!requireRoles(reply, request, OPERATION_ROLES)) return null;
  if (request.user.empresaId) return request.user.empresaId;
  reply.code(403).send({
    error: 'empresa_necessaria',
    message: 'As alterações contratuais exigem empresa identificada na sessão.',
  });
  return null;
}
function erro(
  reply: FastifyReply,
  kind: 'missing' | 'conflict' | 'locked' | 'future' | 'duplicate',
) {
  const erros = {
    missing: [404, 'alteracao_not_found', 'Instrumento ou alteração não encontrado neste escopo.'],
    conflict: [
      409,
      'alteracao_desatualizada',
      'Registro atualizado por outra sessão. Recarregue a lista.',
    ],
    locked: [
      409,
      'alteracao_encerrada',
      'Registro formalizado ou cancelado não pode ser editado. Para correção, registre cancelamento com motivo e nova referência.',
    ],
    future: [
      400,
      'formalizacao_futura',
      'A data documental de formalização não pode estar no futuro (Brasília).',
    ],
    duplicate: [
      409,
      'alteracao_duplicada',
      'Esta referência já foi registrada no instrumento, inclusive em registros cancelados.',
    ],
  } as const;
  const [http, error, message] = erros[kind];
  return reply.code(http).send({ error, message });
}
const priv = (reply: FastifyReply) => reply.header('cache-control', 'private, no-store');
function valores(b: Campos) {
  return [
    b.tipo,
    b.referencia,
    b.descricao,
    b.status,
    b.data_prevista,
    b.data_formalizacao,
    b.fim_anterior,
    b.fim_novo,
    b.valor_anterior_centavos,
    b.valor_novo_centavos,
  ];
}
function duplicado(e: unknown) {
  return typeof e === 'object' && e !== null && 'code' in e && e.code === '23505';
}

export function registerAlteracoesContratuais(
  app: FastifyInstance,
  { pool }: { pool: Pool | undefined },
) {
  app.get(BASE, async (request, reply) => {
    const company = empresa(request, reply);
    if (!company) return reply;
    if (!pool) return sendDatabaseUnavailable(reply);
    const { id } = params.parse(request.params),
      f = filtros.parse(request.query);
    const r = await withTenant(
      pool,
      authContext(request),
      async (c) =>
        (
          await c.query(
            `
      WITH pai AS MATERIALIZED (
        SELECT id,tipo,numero,objeto,status,fim::text AS fim,valor_centavos::float8 AS valor_centavos
        FROM instrumentos_contratuais WHERE id=$1 AND tenant_id=$2 AND empresa_id=$3
      ), escopo AS MATERIALIZED (
        SELECT ${COLUNAS},timezone('America/Sao_Paulo',now())::date AS hoje
        FROM alteracoes_contratuais WHERE instrumento_id=$1 AND tenant_id=$2 AND empresa_id=$3
      ), totais AS (
        SELECT count(*)::int AS total,
          count(*) FILTER (WHERE status='em_analise')::int AS em_analise,
          count(*) FILTER (WHERE status='formalizado')::int AS formalizados,
          count(*) FILTER (WHERE status='cancelado')::int AS cancelados,
          count(*) FILTER (WHERE status='em_analise' AND data_prevista::date<hoje)::int AS atrasados,
          count(*) FILTER (WHERE status='em_analise' AND data_prevista::date BETWEEN hoje AND hoje+30)::int AS proximos,
          count(*) FILTER (WHERE status='em_analise' AND data_prevista IS NULL)::int AS sem_data
        FROM escopo
      ), filtrada AS (SELECT * FROM escopo WHERE ($4::text IS NULL OR tipo=$4) AND ($5::text IS NULL OR status=$5)),
      contagem AS (SELECT count(*)::int AS total FROM filtrada),
      limites AS (SELECT total,greatest(1,ceil(total::numeric/25)::int) AS paginas,
        least($6::int,greatest(1,ceil(total::numeric/25)::int)) AS pagina FROM contagem),
      registros AS (SELECT * FROM filtrada ORDER BY updated_at DESC,id ASC LIMIT 25 OFFSET (SELECT (pagina-1)::bigint*25 FROM limites))
      SELECT row_to_json(pai) AS instrumento,row_to_json(totais) AS totais,
        jsonb_build_object('total',l.total,'pagina',l.pagina,'paginas',l.paginas,'limite',25) AS filtro,
        coalesce((SELECT jsonb_agg(to_jsonb(r)-'hoje' ORDER BY r.updated_at DESC,r.id ASC) FROM registros r),'[]'::jsonb) AS data,
        timezone('America/Sao_Paulo',now())::date::text AS hoje
      FROM pai CROSS JOIN totais CROSS JOIN limites l`,
            [id, request.user.tenantId, company, f.tipo ?? null, f.status ?? null, f.pagina],
          )
        ).rows[0],
    );
    return r ? priv(reply).send(r) : erro(reply, 'missing');
  });
  app.post(BASE, async (request, reply) => {
    const company = empresa(request, reply);
    if (!company) return reply;
    if (!pool) return sendDatabaseUnavailable(reply);
    const { id } = params.parse(request.params),
      b = criar.parse(request.body);
    try {
      const result = await withTenant(pool, authContext(request), async (c) => {
        const pai = (
          await c.query<{ hoje: string }>(
            `SELECT timezone('America/Sao_Paulo',now())::date::text AS hoje
          FROM instrumentos_contratuais WHERE id=$1 AND tenant_id=$2 AND empresa_id=$3 FOR SHARE`,
            [id, request.user.tenantId, company],
          )
        ).rows[0];
        if (!pai) return { kind: 'missing' } as const;
        if (b.data_formalizacao && b.data_formalizacao > pai.hoje)
          return { kind: 'future' } as const;
        const row = (
          await c.query(
            `INSERT INTO alteracoes_contratuais
          (instrumento_id,tenant_id,empresa_id,tipo,referencia,descricao,status,data_prevista,data_formalizacao,fim_anterior,fim_novo,valor_anterior_centavos,valor_novo_centavos)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING ${COLUNAS}`,
            [id, request.user.tenantId, company, ...valores(b)],
          )
        ).rows[0];
        await audit(c, request, 'alteracao_contratual.created', 'alteracao_contratual', row.id, {
          instrumento_id: id,
          tipo: b.tipo,
          status: b.status,
        });
        return { kind: 'ok', row } as const;
      });
      return result.kind === 'ok'
        ? priv(reply.code(201)).send(result.row)
        : erro(reply, result.kind);
    } catch (e) {
      if (duplicado(e)) return erro(reply, 'duplicate');
      throw e;
    }
  });
  app.patch(BASE + '/:alteracaoId', async (request, reply) => {
    const company = empresa(request, reply);
    if (!company) return reply;
    if (!pool) return sendDatabaseUnavailable(reply);
    const { id, alteracaoId } = paramsItem.parse(request.params),
      b = alterar.parse(request.body);
    try {
      const result = await withTenant(pool, authContext(request), async (c) => {
        const old = (
          await c.query<{ status: string; versao: number; hoje: string }>(
            `SELECT status,versao,timezone('America/Sao_Paulo',now())::date::text AS hoje
          FROM alteracoes_contratuais WHERE id=$1 AND instrumento_id=$2 AND tenant_id=$3 AND empresa_id=$4 FOR UPDATE`,
            [alteracaoId, id, request.user.tenantId, company],
          )
        ).rows[0];
        if (!old) return { kind: 'missing' } as const;
        if (old.versao !== b.versao) return { kind: 'conflict' } as const;
        if (old.status !== 'em_analise') return { kind: 'locked' } as const;
        if (b.data_formalizacao && b.data_formalizacao > old.hoje)
          return { kind: 'future' } as const;
        const row = (
          await c.query(
            `UPDATE alteracoes_contratuais SET tipo=$5,referencia=$6,descricao=$7,status=$8,data_prevista=$9,
          data_formalizacao=$10,fim_anterior=$11,fim_novo=$12,valor_anterior_centavos=$13,valor_novo_centavos=$14,
          versao=versao+1,updated_at=now() WHERE id=$1 AND instrumento_id=$2 AND tenant_id=$3 AND empresa_id=$4 RETURNING ${COLUNAS}`,
            [alteracaoId, id, request.user.tenantId, company, ...valores(b)],
          )
        ).rows[0];
        await audit(
          c,
          request,
          'alteracao_contratual.updated',
          'alteracao_contratual',
          alteracaoId,
          {
            instrumento_id: id,
            tipo: b.tipo,
            status_anterior: old.status,
            status: b.status,
            versao: row.versao,
          },
        );
        return { kind: 'ok', row } as const;
      });
      return result.kind === 'ok' ? priv(reply).send(result.row) : erro(reply, result.kind);
    } catch (e) {
      if (duplicado(e)) return erro(reply, 'duplicate');
      throw e;
    }
  });
  app.post(BASE + '/:alteracaoId/cancelar', async (request, reply) => {
    const company = empresa(request, reply);
    if (!company) return reply;
    if (!pool) return sendDatabaseUnavailable(reply);
    const { id, alteracaoId } = paramsItem.parse(request.params),
      b = cancelar.parse(request.body);
    const result = await withTenant(pool, authContext(request), async (c) => {
      const old = (
        await c.query<{ status: string; versao: number }>(
          `SELECT status,versao FROM alteracoes_contratuais
        WHERE id=$1 AND instrumento_id=$2 AND tenant_id=$3 AND empresa_id=$4 FOR UPDATE`,
          [alteracaoId, id, request.user.tenantId, company],
        )
      ).rows[0];
      if (!old) return { kind: 'missing' } as const;
      if (old.versao !== b.versao) return { kind: 'conflict' } as const;
      if (old.status === 'cancelado') return { kind: 'locked' } as const;
      const row = (
        await c.query(
          `UPDATE alteracoes_contratuais SET status='cancelado',motivo_cancelamento=$5,cancelado_em=now(),
        versao=versao+1,updated_at=now() WHERE id=$1 AND instrumento_id=$2 AND tenant_id=$3 AND empresa_id=$4 RETURNING ${COLUNAS}`,
          [alteracaoId, id, request.user.tenantId, company, b.motivo],
        )
      ).rows[0];
      await audit(
        c,
        request,
        'alteracao_contratual.cancelled',
        'alteracao_contratual',
        alteracaoId,
        { instrumento_id: id, status_anterior: old.status, versao: row.versao },
      );
      return { kind: 'ok', row } as const;
    });
    return result.kind === 'ok' ? priv(reply).send(result.row) : erro(reply, result.kind);
  });
}
