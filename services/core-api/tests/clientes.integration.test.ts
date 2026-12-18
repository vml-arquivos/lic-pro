import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runLifecycleEmails } from '../src/clientes.js';
import { loadConfig } from '../src/config.js';
import { hashPassword } from '../src/password.js';
import { buildApp } from '../src/server.js';

const connectionString = process.env.TEST_DATABASE_URL;
const setupConnectionString = process.env.TEST_ADMIN_DATABASE_URL;
const suite = describe.skipIf(!connectionString || !setupConnectionString);

suite('perfil da empresa, esteira de clientes e e-mails do teste (PostgreSQL real)', () => {
  let pool!: Pool;
  let setup!: Pool;
  let app!: ReturnType<typeof buildApp>;
  const config = loadConfig({ NODE_ENV: 'test', APP_URL: 'http://app.example.test' });
  const platformTenant = randomUUID();
  const clientTenant = randomUUID();
  const otherTenant = randomUUID();
  const platformUser = randomUUID();
  const clientAdmin = randomUUID();
  const otherAdmin = randomUUID();
  const suffix = randomUUID().slice(0, 8);
  const token = (sub: string, tenantId: string, role: string) =>
    app.jwt.sign({ sub, tenantId, role });
  const team = () => ({
    authorization: `Bearer ${token(platformUser, platformTenant, 'plataforma')}`,
  });
  const company = () => ({ authorization: `Bearer ${token(clientAdmin, clientTenant, 'admin')}` });
  const other = () => ({ authorization: `Bearer ${token(otherAdmin, otherTenant, 'admin')}` });

  beforeAll(async () => {
    pool = new Pool({ connectionString: connectionString! });
    setup = new Pool({ connectionString: setupConnectionString! });
    app = buildApp({ jwtSecret: 'test-secret', logger: false, pool, config });
    await app.ready();
    for (const [id, nome] of [
      [platformTenant, 'Plataforma CRM'],
      [clientTenant, 'Empresa CRM'],
      [otherTenant, 'Outra CRM'],
    ] as const) {
      await setup.query('INSERT INTO tenants (id, nome, slug) VALUES ($1, $2, $3)', [
        id,
        nome,
        `c-${id.slice(0, 8)}`,
      ]);
    }
    await setup.query('INSERT INTO plataforma_tenants (id) VALUES ($1)', [platformTenant]);
    for (const [id, tenant, papel, nome] of [
      [platformUser, platformTenant, 'plataforma', 'Equipe CRM'],
      [clientAdmin, clientTenant, 'admin', 'Dona CRM'],
      [otherAdmin, otherTenant, 'admin', 'Outra CRM'],
    ] as const) {
      await setup.query(
        `INSERT INTO usuarios (id, tenant_id, email, nome, papel, password_hash, email_verificado_em,
                               nicho_preferencias, onboarding_concluido)
         VALUES ($1, $2, $3, $4, $5, $6, now(), '["limpeza-conservacao"]'::jsonb, true)`,
        [
          id,
          tenant,
          `${nome.toLowerCase().replace(/\s+/g, '.')}.${suffix}@example.test`,
          nome,
          papel,
          hashPassword('Senha-Forte-2026!'),
        ],
      );
    }
  });

  afterAll(async () => {
    const tenants = [clientTenant, otherTenant];
    await setup.query('DELETE FROM crm_notas WHERE tenant_id = ANY($1)', [tenants]);
    await setup.query('DELETE FROM crm_clientes WHERE tenant_id = ANY($1)', [tenants]);
    await setup.query('DELETE FROM empresa_perfil WHERE tenant_id = ANY($1)', [tenants]);
    await setup.query("DELETE FROM emails_ciclo_vida WHERE chave LIKE 'teste_%'");
    await setup.query('DELETE FROM assinaturas WHERE tenant_id = ANY($1)', [tenants]);
    await app.close();
    await pool.end();
    await setup.end();
  });

  it('empresa responde o questionário, vê a análise, e outra empresa não enxerga', async () => {
    const empty = await app.inject({
      method: 'GET',
      url: '/me/perfil-empresa',
      headers: company(),
    });
    expect(empty.statusCode).toBe(200);
    expect(empty.json().perfil).toBeNull();
    expect(empty.json().questoes.length).toBeGreaterThan(5);

    const none = await app.inject({
      method: 'PUT',
      url: '/me/perfil-empresa',
      headers: company(),
      payload: { respostas: { inventada: 'x' } },
    });
    expect(none.statusCode).toBe(400);

    const saved = await app.inject({
      method: 'PUT',
      url: '/me/perfil-empresa',
      headers: company(),
      payload: {
        respostas: {
          experiencia: 'regular',
          documentacao: 'em_dia',
          equipe: '4+',
          volume: '10+',
          dificuldade: 'preco',
        },
      },
    });
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toMatchObject({
      maturidade: 'avancado',
      pontuacao: 100,
      plano_sugerido: 'empresa-equipe',
    });

    const mine = await app.inject({ method: 'GET', url: '/me/perfil-empresa', headers: company() });
    expect(mine.json().perfil).toMatchObject({ maturidade: 'avancado' });
    const theirs = await app.inject({ method: 'GET', url: '/me/perfil-empresa', headers: other() });
    expect(theirs.json().perfil).toBeNull();
  });

  it('o início da empresa sugere o diagnóstico só para quem ainda não respondeu', async () => {
    const semPerfil = await app.inject({ method: 'GET', url: '/empresa/inicio', headers: other() });
    expect(semPerfil.statusCode).toBe(200);
    expect(semPerfil.json().proximos_passos.map((s: { codigo: string }) => s.codigo)).toContain(
      'perfil',
    );
    const comPerfil = await app.inject({
      method: 'GET',
      url: '/empresa/inicio',
      headers: company(),
    });
    expect(comPerfil.json().proximos_passos.map((s: { codigo: string }) => s.codigo)).not.toContain(
      'perfil',
    );
  });

  it('a esteira mostra a etapa automática e só a equipe acessa', async () => {
    const denied = await app.inject({ method: 'GET', url: '/platform/crm', headers: company() });
    expect(denied.statusCode).toBe(403);
    const list = await app.inject({ method: 'GET', url: '/platform/crm', headers: team() });
    expect(list.statusCode).toBe(200);
    const row = list.json().data.find((c: { tenant_id: string }) => c.tenant_id === clientTenant);
    expect(row).toMatchObject({ maturidade: 'avancado', etapa_manual: null });
    expect(row.etapa).toBe(row.etapa_automatica);
    expect(
      list.json().data.some((c: { tenant_id: string }) => c.tenant_id === platformTenant),
    ).toBe(false);
  });

  it('a equipe define responsável, etapa e próxima ação e registra contatos', async () => {
    const patched = await app.inject({
      method: 'PATCH',
      url: `/platform/crm/${clientTenant}`,
      headers: team(),
      payload: {
        responsavel_id: platformUser,
        etapa_manual: 'negociacao',
        proxima_acao: 'Enviar proposta',
        proxima_acao_em: '2026-12-20',
      },
    });
    expect(patched.statusCode).toBe(200);
    expect(patched.json()).toMatchObject({
      etapa_manual: 'negociacao',
      proxima_acao_em: '2026-12-20',
    });
    // Mudar só a ação mantém o resto.
    const partial = await app.inject({
      method: 'PATCH',
      url: `/platform/crm/${clientTenant}`,
      headers: team(),
      payload: { proxima_acao: 'Ligar de novo' },
    });
    expect(partial.json()).toMatchObject({
      etapa_manual: 'negociacao',
      proxima_acao: 'Ligar de novo',
      responsavel_id: platformUser,
    });

    const missing = await app.inject({
      method: 'PATCH',
      url: `/platform/crm/${platformTenant}`,
      headers: team(),
      payload: { proxima_acao: 'x' },
    });
    expect(missing.statusCode).toBe(404);

    const note = await app.inject({
      method: 'POST',
      url: `/platform/crm/${clientTenant}/notas`,
      headers: team(),
      payload: { tipo: 'ligacao', texto: 'Pediu proposta para 3 usuários.' },
    });
    expect(note.statusCode).toBe(201);
    expect(note.json()).toMatchObject({ tipo: 'ligacao', autor_nome: 'Equipe CRM' });
    const notes = await app.inject({
      method: 'GET',
      url: `/platform/crm/${clientTenant}/notas`,
      headers: team(),
    });
    expect(notes.json().data).toHaveLength(1);

    const list = await app.inject({ method: 'GET', url: '/platform/crm', headers: team() });
    const row = list.json().data.find((c: { tenant_id: string }) => c.tenant_id === clientTenant);
    expect(row).toMatchObject({
      etapa: 'negociacao',
      crm_responsavel_nome: 'Equipe CRM',
      notas: 1,
      proxima_acao_em: '2026-12-20',
    });

    // A empresa não lê as anotações da equipe nem pelo banco.
    const direct = await pool.connect();
    try {
      await direct.query('BEGIN');
      await direct.query("SELECT set_config('app.tenant_id', $1, true)", [clientTenant]);
      await direct.query("SELECT set_config('app.role', 'admin', true)");
      expect((await direct.query('SELECT count(*)::int AS n FROM crm_notas')).rows[0].n).toBe(0);
      await direct.query('ROLLBACK');
    } finally {
      direct.release();
    }
  });

  it('e-mails do teste grátis: acabando e encerrado, uma vez só', async () => {
    const plano = (await setup.query("SELECT id FROM planos WHERE slug = 'empresa-essencial'"))
      .rows[0].id;
    await setup.query(
      `INSERT INTO assinaturas (tenant_id, plano_id, status, fim_em) VALUES ($1, $3, 'trial', now() + interval '1 day'),
                                                                     ($2, $3, 'trial', now() - interval '1 day')`,
      [clientTenant, otherTenant, plano],
    );
    const sent: Array<{ to: string; subject: string }> = [];
    const send = async (m: { to: string; subject: string }) => {
      sent.push(m);
    };
    const first = await runLifecycleEmails(pool, config, send);
    const mine = sent.filter((m) => m.to.endsWith(`.${suffix}@example.test`));
    expect(mine.map((m) => m.subject).sort()).toEqual([
      'Seu teste grátis do LicitAI Pro termina em breve',
      'Seu teste grátis do LicitAI Pro terminou',
    ]);
    expect(first.erros).toBe(0);
    sent.length = 0;
    await runLifecycleEmails(pool, config, send);
    expect(sent.filter((m) => m.to.endsWith(`.${suffix}@example.test`))).toHaveLength(0);
  });
});
