import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/server.js';

const connectionString = process.env.TEST_DATABASE_URL;
const setupConnectionString = process.env.TEST_ADMIN_DATABASE_URL;
const suite = describe.skipIf(!connectionString || !setupConnectionString);

suite('Carteira gerencial (PostgreSQL real)', () => {
  let pool!: Pool;
  let setup!: Pool;
  let app!: ReturnType<typeof buildApp>;
  const tenantA = randomUUID(),
    tenantB = randomUUID();
  const companyA = randomUUID(),
    companyA2 = randomUUID(),
    companyEmpty = randomUUID(),
    companyB = randomUUID();
  const userA = randomUUID(),
    userB = randomUUID(),
    aluno = randomUUID();
  const A = { sub: userA, tenantId: tenantA, empresaId: companyA, role: 'admin' };
  const A2 = { ...A, empresaId: companyA2 };
  const EMPTY = { ...A, empresaId: companyEmpty };
  const B = { sub: userB, tenantId: tenantB, empresaId: companyB, role: 'admin' };
  const ALUNO = { ...A, sub: aluno, role: 'aluno' };
  const route = '/opportunities/carteira';
  const get = (url: string, who?: typeof A) =>
    app.inject({
      method: 'GET',
      url,
      ...(who ? { headers: { authorization: `Bearer ${app.jwt.sign(who)}` } } : {}),
    });
  async function lote(tenant: string, company: string, user: string, label: string, size: number) {
    await setup.query(
      `WITH e AS (
         INSERT INTO editais (tenant_id, fonte, id_externo, titulo, hash_conteudo)
         SELECT $1, 'fixture', $2::text || ':' || g, $4::text || ' ' || g, $2::text || ':' || g
         FROM generate_series(1, $5::int) g RETURNING id, id_externo
       ), numeradas AS (
         SELECT id, split_part(id_externo, ':', 2)::int AS n FROM e
       )
       INSERT INTO oportunidades_salvas (tenant_id, empresa_id, usuario_id, edital_id, status, decisao, updated_at)
       SELECT $1, $2::uuid, $3, id,
         CASE n WHEN 502 THEN 'triagem' WHEN 503 THEN 'em_analise'
           WHEN 504 THEN 'em_habilitacao' WHEN 505 THEN 'decidida'
           WHEN 506 THEN 'proposta' WHEN 507 THEN 'ganha' WHEN 508 THEN 'perdida'
           WHEN 509 THEN 'arquivada' ELSE 'salva' END,
         CASE WHEN n IN (505,506,507) THEN 'participar'
           WHEN n IN (508,509) THEN 'nao_participar' ELSE NULL END,
         '2025-01-01T12:00:00Z'::timestamptz
       FROM numeradas`,
      [tenant, company, user, label, size],
    );
  }
  beforeAll(async () => {
    pool = new Pool({ connectionString: connectionString! });
    setup = new Pool({ connectionString: setupConnectionString! });
    app = buildApp({ jwtSecret: 'test-secret', logger: false, pool });
    await app.ready();
    for (const tenant of [tenantA, tenantB]) {
      await setup.query('INSERT INTO tenants (id, nome, slug) VALUES ($1, $2, $3)', [
        tenant,
        'Carteira',
        'carteira-' + tenant,
      ]);
    }
    for (const [id, tenant, papel] of [
      [userA, tenantA, 'admin'],
      [userB, tenantB, 'admin'],
      [aluno, tenantA, 'aluno'],
    ]) {
      await setup.query(
        `INSERT INTO usuarios (id, tenant_id, email, nome, papel, email_verificado_em, onboarding_concluido)
        VALUES ($1, $2, $3, 'Teste carteira', $4, now(), true)`,
        [id, tenant, id + '@example.test', papel],
      );
    }
    for (const [company, tenant] of [
      [companyA, tenantA],
      [companyA2, tenantA],
      [companyEmpty, tenantA],
      [companyB, tenantB],
    ]) {
      await setup.query(
        'INSERT INTO empresas (id, tenant_id, cnpj, razao_social) VALUES ($1, $2, $3, $4)',
        [
          company,
          tenant,
          String(Math.floor(Math.random() * 1e14)).padStart(14, '0'),
          'Empresa ' + company,
        ],
      );
    }
    await lote(tenantA, companyA, userA, 'Carteira A', 509);
    await lote(tenantA, companyA2, userA, 'Segredo A2', 2);
    await lote(tenantB, companyB, userB, 'Segredo B', 3);
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
    await setup.end();
  });

  it('conta todas as oportunidades, sem alterar a lista legada limitada a 500', async () => {
    const resposta = await get(route, A);
    expect(resposta.statusCode, resposta.body).toBe(200);
    expect(resposta.headers['cache-control']).toBe('private, no-store');
    const r = resposta.json();
    expect(r.totais).toEqual({
      total: 509,
      etapas_nao_finais: 506,
      propostas: 1,
      ganhas: 1,
      perdidas: 1,
      arquivadas: 1,
      participar: 3,
      nao_participar: 2,
      sem_decisao: 504,
    });
    expect(r.etapas).toEqual({
      salva: 501,
      triagem: 1,
      em_analise: 1,
      em_habilitacao: 1,
      decidida: 1,
      proposta: 1,
      ganha: 1,
      perdida: 1,
      arquivada: 1,
    });
    expect(r.filtro).toEqual({
      status: null,
      decisao: null,
      pagina: 1,
      limite: 25,
      total: 509,
      paginas: 21,
    });
    expect(r.data).toHaveLength(25);
    expect((await get('/opportunities', A)).json().data).toHaveLength(500);
    expect(resposta.body).not.toContain('Segredo');
  });

  it('pagina sem sobreposição mesmo com datas iguais e ajusta página acima do total', async () => {
    const first = (await get(route, A)).json().data;
    const second = (await get(route + '?pagina=2', A)).json().data;
    const ids = new Set(first.map((r: { id: string }) => r.id));
    expect(second).toHaveLength(25);
    expect(second.some((r: { id: string }) => ids.has(r.id))).toBe(false);
    expect((await get(route, A)).json().data).toEqual(first);
    const final = (await get(route + '?pagina=999', A)).json();
    expect(final.filtro).toMatchObject({ pagina: 21, paginas: 21 });
    expect(final.data).toHaveLength(9);
    expect(final.data[0].id > second[24].id).toBe(true);
  });

  it('combina filtros sem truncar os totais globais e trata ausência de decisão', async () => {
    const result = (await get(route + '?status=ganha&decisao=participar', A)).json();
    expect(result.totais.total).toBe(509);
    expect(result.filtro).toEqual({
      status: 'ganha',
      decisao: 'participar',
      pagina: 1,
      limite: 25,
      total: 1,
      paginas: 1,
    });
    expect(result.data[0]).toMatchObject({
      titulo: 'Carteira A 507',
      status: 'ganha',
      decisao: 'participar',
    });
    const undecided = (await get(route + '?decisao=sem_decisao', A)).json();
    expect(undecided.filtro.total).toBe(504);
    expect(undecided.data.every((r: { decisao: unknown }) => r.decisao === null)).toBe(true);
    const none = (await get(route + '?status=ganha&decisao=nao_participar', A)).json();
    expect(none.filtro).toMatchObject({ total: 0, pagina: 1, paginas: 1 });
    expect(none.data).toEqual([]);
  });

  it('isola a empresa da sessão e o tenant, sem aceitar escopo informado pela URL', async () => {
    expect((await get(route)).statusCode).toBe(401);
    expect((await get(route, ALUNO)).statusCode).toBe(403);
    const a2 = (await get(route, A2)).json();
    expect(a2.totais.total).toBe(2);
    expect(a2.data.every((r: { titulo: string }) => r.titulo.startsWith('Segredo A2'))).toBe(true);
    const b = (await get(route, B)).json();
    expect(b.totais.total).toBe(3);
    expect(b.data.every((r: { titulo: string }) => r.titulo.startsWith('Segredo B'))).toBe(true);
    expect((await get(route + '?empresa_id=' + companyB, A)).statusCode).toBe(400);
  });

  it('retorna carteira vazia real e rejeita filtros inválidos', async () => {
    const empty = (await get(route, EMPTY)).json();
    expect(empty.totais).toEqual({
      total: 0,
      etapas_nao_finais: 0,
      propostas: 0,
      ganhas: 0,
      perdidas: 0,
      arquivadas: 0,
      participar: 0,
      nao_participar: 0,
      sem_decisao: 0,
    });
    expect(empty.etapas).toEqual({});
    expect(empty.data).toEqual([]);
    for (const query of [
      'pagina=0',
      'pagina=1.5',
      'pagina=1000001',
      'status=invalid',
      'decisao=invalid',
      'limite=10000',
    ]) {
      expect((await get(route + '?' + query, A)).statusCode, query).toBe(400);
    }
  });
});
