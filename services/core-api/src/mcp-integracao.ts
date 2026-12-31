import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import { withTenant } from './db.js';
import { actingAs, authContext, requireRoles, sendDatabaseUnavailable } from './request-context.js';
import { carteiraGerencial } from './carteira-gerencial.js';
import { carteiraEstrategica, filtroEstrategiaSchema } from './carteira-estrategica.js';
import { agendaPrioridades } from './agenda-prioridades.js';

export const MCP_CONSULTA_PATH = '/integracoes/mcp/consulta';
const PREFIX = 'lcmcp1';
const TTL = 30 * 60;
const RECURSO = 'mcp_conexao';
const identitySchema = z
  .object({
    sub: z.string().uuid(),
    tenantId: z.string().uuid(),
    empresaId: z.string().uuid(),
    role: z.literal('admin'),
    grant: z.string().uuid(),
    exp: z.number().int().positive(),
  })
  .strict();
type Identity = z.infer<typeof identitySchema>;
const status = z.enum([
  'salva',
  'triagem',
  'em_analise',
  'em_habilitacao',
  'decidida',
  'proposta',
  'arquivada',
  'ganha',
  'perdida',
]);
const decisao = z.enum(['participar', 'nao_participar', 'sem_decisao']);
const querySchema = z.discriminatedUnion('tool', [
  z
    .object({
      tool: z.literal('consultar_carteira'),
      arguments: z
        .object({
          pagina: z.number().int().min(1).max(100_000).default(1),
          status: status.optional(),
          decisao: decisao.optional(),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      tool: z.literal('consultar_estrategia'),
      arguments: z
        .object({
          dimensao: z.enum(['uf', 'modalidade', 'orgao']),
          grupo: z.string().max(14).optional(),
          pagina: z.number().int().min(1).max(100_000).default(1),
          pagina_grupos: z.number().int().min(1).max(100_000).default(1),
          status: status.optional(),
          decisao: decisao.optional(),
        })
        .strict(),
    })
    .strict(),
  z.object({ tool: z.literal('consultar_prioridades'), arguments: z.object({}).strict() }).strict(),
]);

function signature(payload: string, secret: string): Buffer {
  return createHmac('sha256', secret)
    .update(PREFIX + '.' + payload)
    .digest();
}
export function emitirMcpToken(identity: Identity, secret: string): string {
  const payload = Buffer.from(JSON.stringify(identity)).toString('base64url');
  return PREFIX + '.' + payload + '.' + signature(payload, secret).toString('base64url');
}
export function verificarMcpToken(
  token: string,
  secret: string,
  now = Math.floor(Date.now() / 1000),
): Identity | null {
  if (token.length > 1000) return null;
  const parts = token.split('.');
  if (
    parts.length !== 3 ||
    parts[0] !== PREFIX ||
    !/^[A-Za-z0-9_-]+$/.test(parts[1]!) ||
    !/^[A-Za-z0-9_-]{43}$/.test(parts[2]!)
  )
    return null;
  const provided = Buffer.from(parts[2]!, 'base64url');
  if (
    provided.length !== 32 ||
    provided.toString('base64url') !== parts[2] ||
    !timingSafeEqual(signature(parts[1]!, secret), provided)
  )
    return null;
  try {
    const data = identitySchema.safeParse(
      JSON.parse(Buffer.from(parts[1]!, 'base64url').toString('utf8')),
    );
    return data.success && data.data.exp > now && data.data.exp <= now + TTL ? data.data : null;
  } catch {
    return null;
  }
}

type Binding = Pick<Identity, 'sub' | 'tenantId' | 'empresaId'>;
async function membroAtivo(client: PoolClient, id: Binding) {
  const result = await client.query<{ ok: boolean }>(
    `SELECT EXISTS (
      SELECT 1 FROM usuarios u
      JOIN empresa_usuarios eu ON eu.tenant_id=u.tenant_id AND eu.usuario_id=u.id
      JOIN empresas e ON e.tenant_id=eu.tenant_id AND e.id=eu.empresa_id
      WHERE u.tenant_id=$1 AND u.id=$2 AND e.id=$3
        AND u.ativo AND u.papel='admin' AND eu.ativo AND e.ativo
    ) AS ok`,
    [id.tenantId, id.sub, id.empresaId],
  );
  return result.rows[0]?.ok === true;
}
const tenantContext = (id: Binding) => ({
  tenantId: id.tenantId,
  userId: id.sub,
  empresaId: id.empresaId,
  role: 'admin',
});

async function travarGrant(client: PoolClient, id: Binding) {
  await client.query("SET LOCAL lock_timeout = '2s'");
  await client.query("SET LOCAL statement_timeout = '5s'");
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
    id.tenantId + ':' + id.sub + ':' + id.empresaId + ':mcp',
  ]);
}
async function registrarGrant(
  client: PoolClient,
  id: Binding,
  acao: string,
  grant: string | null,
  requestId: string,
) {
  await client.query(
    `INSERT INTO auditoria (tenant_id, usuario_id, empresa_id, acao, recurso, recurso_id, request_id, origem, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'mcp',clock_timestamp())`,
    [id.tenantId, id.sub, id.empresaId, acao, RECURSO, grant, requestId],
  );
}

/** Um único grant atual por usuário/empresa. Auditoria existente é append-only e contém somente IDs. */
async function grantAtivo(client: PoolClient, id: Identity) {
  const result = await client.query<{ acao: string; recurso_id: string | null }>(
    `SELECT acao, recurso_id FROM auditoria
      WHERE tenant_id=$1 AND usuario_id=$2 AND empresa_id=$3 AND recurso=$4
        AND acao IN ('mcp_emitido','mcp_revogado') AND created_at >= now() - interval '31 minutes'
      ORDER BY created_at DESC, id DESC LIMIT 1`,
    [id.tenantId, id.sub, id.empresaId, RECURSO],
  );
  return result.rows[0]?.acao === 'mcp_emitido' && result.rows[0].recurso_id === id.grant;
}

/** Limites locais, fail-closed e memória limitada. A credencial nunca entra na chave. */
class Limite {
  private readonly hits = new Map<string, { minute: number; count: number }>();
  constructor(
    private readonly max: number,
    private readonly maxKeys = 2000,
  ) {}
  permite(key: string) {
    const minute = Math.floor(Date.now() / 60000);
    let hit = this.hits.get(key);
    if (!hit || hit.minute !== minute) {
      if (this.hits.size >= this.maxKeys) {
        for (const [k, v] of this.hits) if (v.minute !== minute) this.hits.delete(k);
        if (this.hits.size >= this.maxKeys && !this.hits.has(key)) return false;
      }
      hit = { minute, count: 0 };
      this.hits.set(key, hit);
    }
    return ++hit.count <= this.max;
  }
}
export function registerMcpRoutes(
  app: FastifyInstance,
  pool: Pool | undefined,
  secret: string | undefined,
  apiUrl?: string,
) {
  const enabled = Boolean(secret && secret.length >= 32);
  const limiter = new Limite(20);
  const issuance = new Limite(5);
  const total = new Limite(180, 1);
  const scope = ['consultar_carteira', 'consultar_estrategia', 'consultar_prioridades'];
  app.get('/integracoes/mcp/status', async (request, reply) => {
    reply.header('cache-control', 'private, no-store');
    if (!requireRoles(reply, request, ['admin'])) return reply;
    if (actingAs(request)) return reply.code(403).send({ error: 'mcp_impersonacao_proibida' });
    return reply.send({
      habilitado: Boolean(enabled && pool && request.user.empresaId),
      ferramentas: scope,
      expiracao_minutos: TTL / 60,
      transporte: 'stdio',
      api_url: apiUrl ?? null,
    });
  });
  app.post('/integracoes/mcp/token', async (request, reply) => {
    reply.header('cache-control', 'private, no-store');
    if (!requireRoles(reply, request, ['admin'])) return reply;
    if (actingAs(request)) return reply.code(403).send({ error: 'mcp_impersonacao_proibida' });
    if (!enabled || !secret) return reply.code(503).send({ error: 'mcp_desabilitado' });
    if (!pool) return sendDatabaseUnavailable(reply);
    z.object({ consentimento: z.literal(true) })
      .strict()
      .parse(request.body);
    const { sub, tenantId, empresaId } = request.user;
    if (!empresaId) return reply.code(403).send({ error: 'vinculo_necessario' });
    if (!issuance.permite(tenantId + ':' + sub))
      return reply.code(429).send({ error: 'rate_limited' });
    const grant = randomUUID();
    const id: Identity = {
      sub,
      tenantId,
      empresaId,
      role: 'admin',
      grant,
      exp: Math.floor(Date.now() / 1000) + TTL,
    };
    const ok = await withTenant(pool, authContext(request), async (client) => {
      await travarGrant(client, id);
      if (!(await membroAtivo(client, id))) return false;
      id.exp = Math.floor(Date.now() / 1000) + TTL;
      await registrarGrant(client, id, 'mcp_emitido', grant, request.id);
      return true;
    });
    if (!ok) return reply.code(403).send({ error: 'vinculo_necessario' });
    return reply.send({
      token: emitirMcpToken(id, secret),
      expira_em: new Date(id.exp * 1000).toISOString(),
      ferramentas: scope,
    });
  });
  app.post('/integracoes/mcp/revogar', async (request, reply) => {
    reply.header('cache-control', 'private, no-store');
    if (!requireRoles(reply, request, ['admin'])) return reply;
    if (actingAs(request)) return reply.code(403).send({ error: 'mcp_impersonacao_proibida' });
    if (!pool) return sendDatabaseUnavailable(reply);
    const { sub, tenantId, empresaId } = request.user;
    if (!empresaId) return reply.code(403).send({ error: 'vinculo_necessario' });
    await withTenant(pool, authContext(request), async (client) => {
      const id = { sub, tenantId, empresaId };
      await travarGrant(client, id);
      await registrarGrant(client, id, 'mcp_revogado', null, request.id);
    });
    return reply.send({ revogado: true });
  });
  app.post(MCP_CONSULTA_PATH, { bodyLimit: 4096 }, async (request, reply) => {
    reply.header('cache-control', 'private, no-store');
    if (!enabled || !secret) return reply.code(503).send({ error: 'mcp_desabilitado' });
    const bearer = request.headers.authorization;
    const id = bearer?.startsWith('Bearer ') ? verificarMcpToken(bearer.slice(7), secret) : null;
    if (!id) return reply.code(401).send({ error: 'mcp_token_invalido' });
    if (!pool) return sendDatabaseUnavailable(reply);
    if (!limiter.permite(id.tenantId + ':' + id.sub) || !total.permite('mcp'))
      return reply.code(429).send({ error: 'rate_limited' });
    const consulta = querySchema.parse(request.body);
    const result = await withTenant(pool, tenantContext(id), async (client) => {
      await travarGrant(client, id);
      if (
        id.exp <= Math.floor(Date.now() / 1000) ||
        !(await membroAtivo(client, id)) ||
        !(await grantAtivo(client, id))
      )
        return null;
      const data =
        consulta.tool === 'consultar_carteira'
          ? await carteiraGerencial(client, id.tenantId, id.empresaId, consulta.arguments)
          : consulta.tool === 'consultar_prioridades'
            ? await agendaPrioridades(client, id.tenantId, id.empresaId)
            : await carteiraEstrategica(
                client,
                id,
                filtroEstrategiaSchema.parse(consulta.arguments),
              );
      // Não registra token, argumentos, títulos ou conteúdo da resposta.
      await client.query(
        `INSERT INTO auditoria (tenant_id, usuario_id, empresa_id, acao, recurso, recurso_id, metadata, origem)
         VALUES ($1,$2,$3,'mcp_consulta','mcp_ferramenta',$4,$5::jsonb,'mcp')`,
        [id.tenantId, id.sub, id.empresaId, id.grant, JSON.stringify({ tool: consulta.tool })],
      );
      return data;
    });
    if (!result) return reply.code(403).send({ error: 'mcp_conexao_revogada' });
    return reply.send(result);
  });
}
