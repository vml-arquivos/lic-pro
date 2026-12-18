import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import {
  analisarPerfil,
  etapaAutomatica,
  limparRespostas,
  QUESTIONARIO_EMPRESA,
  type RespostasEmpresa,
} from '@licitecomigo/shared';
import { z } from 'zod';
import { panelBaseUrl, type RuntimeConfig } from './config.js';
import { withTenant } from './db.js';
import { sendEmail } from './email.js';
import { emailLayout } from './email-templates.js';
import {
  authContext,
  requireRoles,
  sendDatabaseUnavailable,
  withPlatform,
} from './request-context.js';

/**
 * Perfil da empresa (questionário), esteira de clientes da equipe (CRM) e e-mails do ciclo do
 * cliente. Tudo é acréscimo: se a migration 0044 ainda não rodou, as rotas respondem 503 com
 * aviso claro e nenhuma outra tela é afetada.
 */

type Deps = { pool: Pool | undefined; config: RuntimeConfig };

const respostasBody = z.object({
  respostas: z.record(z.string().max(60)).refine((value) => Object.keys(value).length <= 30),
});

const tenantParams = z.object({ tenantId: z.string().uuid() });

const crmBody = z
  .object({
    responsavel_id: z.string().uuid().nullable().optional(),
    etapa_manual: z
      .enum(['novo', 'onboarding', 'teste', 'negociacao', 'cliente', 'em_risco', 'perdido'])
      .nullable()
      .optional(),
    proxima_acao: z.string().trim().max(300).nullable().optional(),
    proxima_acao_em: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'Nada para alterar.' });

const notaBody = z.object({
  tipo: z.enum(['nota', 'ligacao', 'whatsapp', 'email', 'reuniao']).default('nota'),
  texto: z.string().trim().min(1).max(2000),
});

/** Erro de tabela inexistente (migration ainda não aplicada). */
function tabelaFaltando(error: unknown): boolean {
  return Boolean(
    error && typeof error === 'object' && (error as { code?: string }).code === '42P01',
  );
}

const MIGRATION_PENDENTE = {
  error: 'migration_pendente',
  message: 'Atualização do banco pendente (migration 0044). Rode o licite-migrate.',
};

/** Grava o perfil a partir das respostas. Usado pela tela do perfil e pelo onboarding. */
export async function salvarPerfil(
  client: Parameters<Parameters<typeof withTenant>[2]>[0],
  tenantId: string,
  usuarioId: string,
  entrada: Record<string, unknown>,
): Promise<{ respostas: RespostasEmpresa; analise: ReturnType<typeof analisarPerfil> } | null> {
  const respostas = limparRespostas(entrada);
  if (Object.keys(respostas).length === 0) return null;
  const analise = analisarPerfil(respostas);
  await client.query(
    `INSERT INTO empresa_perfil (tenant_id, usuario_id, respostas, maturidade, pontuacao,
                                 plano_sugerido, recomendacoes, atualizado_em)
     VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7::jsonb, now())
     ON CONFLICT (tenant_id) DO UPDATE SET usuario_id = EXCLUDED.usuario_id,
       respostas = EXCLUDED.respostas, maturidade = EXCLUDED.maturidade,
       pontuacao = EXCLUDED.pontuacao, plano_sugerido = EXCLUDED.plano_sugerido,
       recomendacoes = EXCLUDED.recomendacoes, atualizado_em = now()`,
    [
      tenantId,
      usuarioId,
      JSON.stringify(respostas),
      analise.maturidade,
      analise.pontuacao,
      analise.plano_sugerido,
      JSON.stringify(analise.recomendacoes),
    ],
  );
  return { respostas, analise };
}

/** Perfil da empresa: a própria empresa responde e vê a análise. */
export function registerPerfilEmpresaRoutes(app: FastifyInstance, { pool, config }: Deps): void {
  app.get('/me/perfil-empresa', async (request, reply) => {
    if (!requireRoles(reply, request, ['admin', 'operador'])) return reply;
    if (!pool) return sendDatabaseUnavailable(reply);
    try {
      const row = await withTenant(
        pool,
        authContext(request),
        async (client) =>
          (
            await client.query(
              `SELECT respostas, maturidade, pontuacao, plano_sugerido, recomendacoes, atualizado_em
               FROM empresa_perfil WHERE tenant_id = $1`,
              [request.user.tenantId],
            )
          ).rows[0],
      );
      return reply.send({ questoes: QUESTIONARIO_EMPRESA, perfil: row ?? null });
    } catch (error) {
      if (tabelaFaltando(error)) return reply.code(503).send(MIGRATION_PENDENTE);
      throw error;
    }
  });

  app.put('/me/perfil-empresa', async (request, reply) => {
    if (!requireRoles(reply, request, ['admin', 'operador'])) return reply;
    const body = respostasBody.parse(request.body);
    if (!pool) return sendDatabaseUnavailable(reply);
    try {
      const saved = await withTenant(pool, authContext(request), async (client) => {
        const antes = await client.query('SELECT 1 FROM empresa_perfil WHERE tenant_id = $1', [
          request.user.tenantId,
        ]);
        const result = await salvarPerfil(
          client,
          request.user.tenantId,
          request.user.sub,
          body.respostas,
        );
        const quem = await client.query<{ nome: string; email: string }>(
          'SELECT nome, email FROM usuarios WHERE tenant_id = $1 AND id = $2',
          [request.user.tenantId, request.user.sub],
        );
        return result ? { ...result, primeiro: !antes.rows[0], quem: quem.rows[0] } : null;
      });
      if (saved?.primeiro && saved.quem) {
        await sendPerfilEmail(config, {
          to: saved.quem.email,
          nome: saved.quem.nome,
          analise: saved.analise,
        });
      }
      if (!saved) {
        return reply
          .code(400)
          .send({ error: 'respostas_vazias', message: 'Responda pelo menos uma pergunta.' });
      }
      return reply.send({ respostas: saved.respostas, ...saved.analise });
    } catch (error) {
      if (tabelaFaltando(error)) return reply.code(503).send(MIGRATION_PENDENTE);
      throw error;
    }
  });
}

type ClienteRow = {
  tenant_id: string;
  nome: string;
  created_at: string;
  responsavel_nome: string | null;
  email: string | null;
  onboarding_concluido: boolean | null;
  razao_social: string | null;
  cnpj: string | null;
  ultimo_acesso: string | null;
  buscas_ativas: number;
  oportunidades: number;
  plano: string | null;
  assinatura_status: string | null;
  teste_fim_em: string | null;
  maturidade: string | null;
  pontuacao: number | null;
  plano_sugerido: string | null;
  respostas: Record<string, string> | null;
  crm_responsavel_id: string | null;
  crm_responsavel_nome: string | null;
  etapa_manual: string | null;
  proxima_acao: string | null;
  proxima_acao_em: string | null;
  notas: number;
  ultima_nota_em: string | null;
};

/** Esteira de clientes (CRM): só a equipe da plataforma. Registrar dentro do escopo `plataforma`. */
export function registerClientesRoutes(platform: FastifyInstance, { pool }: Deps): void {
  platform.get('/platform/crm', async (request, reply) => {
    try {
      const rows = await withPlatform(
        pool!,
        request,
        'platform.crm.listed',
        async (client) =>
          (
            await client.query<ClienteRow>(
              `SELECT t.id AS tenant_id, t.nome, t.created_at,
                    u.nome AS responsavel_nome, u.email, u.onboarding_concluido,
                    e.razao_social, e.cnpj,
                    (SELECT max(a.ultimo_em) FROM atividade_usuario a WHERE a.tenant_id = t.id) AS ultimo_acesso,
                    (SELECT count(*) FROM buscas_salvas b WHERE b.tenant_id = t.id AND b.ativa)::int AS buscas_ativas,
                    (SELECT count(*) FROM oportunidades_salvas o WHERE o.tenant_id = t.id)::int AS oportunidades,
                    s.plano, s.status AS assinatura_status, s.fim_em AS teste_fim_em,
                    p.maturidade, p.pontuacao, p.plano_sugerido, p.respostas,
                    c.responsavel_id AS crm_responsavel_id, r.nome AS crm_responsavel_nome,
                    c.etapa_manual, c.proxima_acao, c.proxima_acao_em::text AS proxima_acao_em,
                    (SELECT count(*) FROM crm_notas n WHERE n.tenant_id = t.id)::int AS notas,
                    (SELECT max(n.created_at) FROM crm_notas n WHERE n.tenant_id = t.id) AS ultima_nota_em
               FROM tenants t
               LEFT JOIN LATERAL (
                 SELECT x.nome, x.email, x.onboarding_concluido FROM usuarios x
                  WHERE x.tenant_id = t.id AND x.papel IN ('admin', 'operador')
                  ORDER BY x.created_at LIMIT 1
               ) u ON true
               LEFT JOIN LATERAL (
                 SELECT razao_social, cnpj FROM empresas y
                  WHERE y.tenant_id = t.id ORDER BY y.created_at LIMIT 1
               ) e ON true
               LEFT JOIN LATERAL (
                 SELECT pl.nome AS plano, a.status, a.fim_em FROM assinaturas a
                   JOIN planos pl ON pl.id = a.plano_id
                  WHERE a.tenant_id = t.id ORDER BY a.created_at DESC LIMIT 1
               ) s ON true
               LEFT JOIN empresa_perfil p ON p.tenant_id = t.id
               LEFT JOIN crm_clientes c ON c.tenant_id = t.id
               LEFT JOIN usuarios r ON r.id = c.responsavel_id
              WHERE NOT is_platform_tenant(t.id)
              ORDER BY t.created_at DESC
              LIMIT 1000`,
            )
          ).rows,
      );
      const agora = new Date();
      const data = rows.map((row) => {
        const automatica = etapaAutomatica({
          assinatura_status: row.assinatura_status,
          teste_fim_em: row.teste_fim_em,
          onboarding_concluido: row.onboarding_concluido,
          ultimo_acesso: row.ultimo_acesso,
          buscas_ativas: row.buscas_ativas,
          agora,
        });
        return { ...row, etapa_automatica: automatica, etapa: row.etapa_manual ?? automatica };
      });
      return reply.send({ data });
    } catch (error) {
      if (tabelaFaltando(error)) return reply.code(503).send(MIGRATION_PENDENTE);
      throw error;
    }
  });

  platform.patch('/platform/crm/:tenantId', async (request, reply) => {
    const { tenantId } = tenantParams.parse(request.params);
    const body = crmBody.parse(request.body);
    try {
      const row = await withPlatform(
        pool!,
        request,
        'platform.crm.updated',
        async (client) => {
          const exists = await client.query(
            'SELECT 1 FROM tenants WHERE id = $1 AND NOT is_platform_tenant(id)',
            [tenantId],
          );
          if (!exists.rows[0]) return null;
          const has = (key: keyof typeof body) => Object.prototype.hasOwnProperty.call(body, key);
          return (
            await client.query(
              `INSERT INTO crm_clientes (tenant_id, responsavel_id, etapa_manual, proxima_acao,
                                         proxima_acao_em, atualizado_por, updated_at)
               VALUES ($1, $2, $3, $4, $5, $10, now())
               ON CONFLICT (tenant_id) DO UPDATE SET
                 responsavel_id = CASE WHEN $6 THEN EXCLUDED.responsavel_id ELSE crm_clientes.responsavel_id END,
                 etapa_manual = CASE WHEN $7 THEN EXCLUDED.etapa_manual ELSE crm_clientes.etapa_manual END,
                 proxima_acao = CASE WHEN $8 THEN EXCLUDED.proxima_acao ELSE crm_clientes.proxima_acao END,
                 proxima_acao_em = CASE WHEN $9 THEN EXCLUDED.proxima_acao_em ELSE crm_clientes.proxima_acao_em END,
                 atualizado_por = EXCLUDED.atualizado_por, updated_at = now()
               RETURNING tenant_id, responsavel_id, etapa_manual, proxima_acao, proxima_acao_em::text AS proxima_acao_em`,
              [
                tenantId,
                body.responsavel_id ?? null,
                body.etapa_manual ?? null,
                body.proxima_acao || null,
                body.proxima_acao_em ?? null,
                has('responsavel_id'),
                has('etapa_manual'),
                has('proxima_acao'),
                has('proxima_acao_em'),
                request.user.sub,
              ],
            )
          ).rows[0];
        },
        { tenant_acompanhado: tenantId },
      );
      if (!row) return reply.code(404).send({ error: 'cliente_nao_encontrado' });
      return reply.send(row);
    } catch (error) {
      if (tabelaFaltando(error)) return reply.code(503).send(MIGRATION_PENDENTE);
      throw error;
    }
  });

  platform.get('/platform/crm/:tenantId/notas', async (request, reply) => {
    const { tenantId } = tenantParams.parse(request.params);
    try {
      const rows = await withPlatform(
        pool!,
        request,
        'platform.crm.notes.read',
        async (client) =>
          (
            await client.query(
              `SELECT id, tipo, texto, autor_nome, created_at FROM crm_notas
              WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 200`,
              [tenantId],
            )
          ).rows,
      );
      return reply.send({ data: rows });
    } catch (error) {
      if (tabelaFaltando(error)) return reply.code(503).send(MIGRATION_PENDENTE);
      throw error;
    }
  });

  platform.post('/platform/crm/:tenantId/notas', async (request, reply) => {
    const { tenantId } = tenantParams.parse(request.params);
    const body = notaBody.parse(request.body);
    try {
      const row = await withPlatform(
        pool!,
        request,
        'platform.crm.note.created',
        async (client) => {
          const exists = await client.query(
            'SELECT 1 FROM tenants WHERE id = $1 AND NOT is_platform_tenant(id)',
            [tenantId],
          );
          if (!exists.rows[0]) return null;
          const autor = await client.query<{ nome: string }>(
            'SELECT nome FROM usuarios WHERE id = $1',
            [request.user.sub],
          );
          return (
            await client.query(
              `INSERT INTO crm_notas (tenant_id, autor_id, autor_nome, tipo, texto)
               VALUES ($1, $2, $3, $4, $5)
               RETURNING id, tipo, texto, autor_nome, created_at`,
              [tenantId, request.user.sub, autor.rows[0]?.nome ?? null, body.tipo, body.texto],
            )
          ).rows[0];
        },
        { tenant_acompanhado: tenantId },
      );
      if (!row) return reply.code(404).send({ error: 'cliente_nao_encontrado' });
      return reply.code(201).send(row);
    } catch (error) {
      if (tabelaFaltando(error)) return reply.code(503).send(MIGRATION_PENDENTE);
      throw error;
    }
  });
}

/**
 * E-mails do ciclo do cliente: teste grátis acabando e teste encerrado. Roda junto com o motor
 * de alertas; cada aviso sai uma vez só. Sem SMTP, não faz nada.
 */
export async function runLifecycleEmails(
  pool: Pool,
  config: RuntimeConfig,
  send: (message: { to: string; subject: string; text: string; html?: string }) => Promise<void>,
  now: Date = new Date(),
): Promise<{ enviados: number; erros: number }> {
  const result = { enviados: 0, erros: 0 };
  let alvos: Array<{ email: string; nome: string; tipo: string; chave: string; fim_em: Date }>;
  try {
    alvos = (
      await pool.query('SELECT email, nome, tipo, chave, fim_em FROM ciclo_vida_alvos($1)', [now])
    ).rows;
  } catch (error) {
    // Migration 0044 ainda não aplicada: nada a fazer.
    if (error && typeof error === 'object' && (error as { code?: string }).code === '42883') {
      return result;
    }
    throw error;
  }
  const painel = `${panelBaseUrl(config, 'empresa')}/assinatura`;
  for (const alvo of alvos) {
    try {
      const marcado = await pool.query<{ ok: boolean }>('SELECT ciclo_vida_marcar($1) AS ok', [
        alvo.chave,
      ]);
      if (!marcado.rows[0]?.ok) continue;
      const acabando = alvo.tipo === 'teste_acabando';
      const subject = acabando
        ? 'Seu teste grátis do LicitAI Pro termina em breve'
        : 'Seu teste grátis do LicitAI Pro terminou';
      const mail = emailLayout({
        titulo: subject,
        paragrafos: [
          `Olá, ${alvo.nome}.`,
          acabando
            ? `Seu teste grátis termina em ${new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(new Date(alvo.fim_em))}. Para não perder as buscas salvas, os alertas e as oportunidades em andamento, escolha um plano.`
            : 'Seu teste grátis terminou. Suas buscas, oportunidades e documentos continuam guardados: escolha um plano para voltar a usar tudo.',
        ],
        botao: { texto: 'Escolher um plano', link: painel },
        observacao: 'Sem fidelidade: você pode cancelar quando quiser no próprio painel.',
      });
      await send({ to: alvo.email, subject, ...mail });
      result.enviados += 1;
    } catch {
      result.erros += 1;
    }
  }
  return result;
}

/** E-mail de boas-vindas com a análise do perfil, ao terminar o questionário. Nunca falha a rota. */
export async function sendPerfilEmail(
  config: RuntimeConfig,
  input: { to: string; nome: string; analise: ReturnType<typeof analisarPerfil> },
): Promise<void> {
  try {
    const nivel = { iniciante: 'iniciante', intermediario: 'intermediária', avancado: 'avançada' }[
      input.analise.maturidade
    ];
    const mail = emailLayout({
      titulo: 'Seu diagnóstico no LicitAI Pro',
      paragrafos: [
        `Olá, ${input.nome}.`,
        `Analisamos as respostas da sua empresa: a maturidade em licitações é ${nivel} (${input.analise.pontuacao} de 100). Estes são os primeiros passos que mais vão render para você:`,
        ...input.analise.recomendacoes.map((texto, i) => `${i + 1}. ${texto}`),
      ],
      botao: { texto: 'Abrir o LicitAI Pro', link: `${panelBaseUrl(config, 'empresa')}/painel` },
    });
    await sendEmail(config, { to: input.to, subject: 'Seu diagnóstico no LicitAI Pro', ...mail });
  } catch {
    // aviso apenas
  }
}
