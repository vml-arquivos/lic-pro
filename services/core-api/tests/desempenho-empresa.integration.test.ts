import { randomUUID } from 'node:crypto';
import { NICHE_CATALOG } from '@licitecomigo/shared';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/server.js';

const db = process.env.TEST_DATABASE_URL;
const adminDb = process.env.TEST_ADMIN_DATABASE_URL;
const suite = describe.skipIf(!db || !adminDb);

suite('Experiência empresarial (PostgreSQL real)', () => {
  let pool: Pool, setup: Pool, app: ReturnType<typeof buildApp>;
  const ta = randomUUID(),
    tb = randomUUID(),
    pub = randomUUID();
  const ca = randomUUID(),
    ca2 = randomUUID(),
    cb = randomUUID(),
    empty = randomUUID();
  const ua = randomUUID(),
    ub = randomUUID(),
    ue = randomUUID(),
    plataforma = randomUUID(),
    aluno = randomUUID();
  const niche = NICHE_CATALOG[0]!;
  const A = { sub: ua, tenantId: ta, empresaId: ca, role: 'admin' };
  const B = { sub: ub, tenantId: tb, empresaId: cb, role: 'admin' };
  const E = { sub: ue, tenantId: ta, empresaId: empty, role: 'operador' };
  const ids: Record<string, string> = {};
  async function edital(
    key: string,
    opts: {
      uf?: string | null;
      modalidade?: number | null;
      tenant?: string;
      aberto?: boolean;
    } = {},
  ) {
    const id = randomUUID();
    await setup.query(
      `INSERT INTO editais (id,tenant_id,fonte,id_externo,titulo,hash_conteudo,uf,codigo_modalidade,modalidade,situacao,data_encerramento_proposta)
       VALUES ($1,$2,'fixture',$3,$4,$3,$5,$6,'Pregão','Divulgada',$7)`,
      [
        id,
        opts.tenant ?? pub,
        id,
        `Compra de ${niche.terms[0]} ${key}`,
        opts.uf === undefined ? 'DF' : opts.uf,
        opts.modalidade === undefined ? 6 : opts.modalidade,
        new Date(Date.now() + (opts.aberto ? 5 : -5) * 86400000),
      ],
    );
    ids[key] = id;
  }
  async function salvo(tenant: string, company: string, user: string, key: string, status: string) {
    await setup.query(
      'INSERT INTO oportunidades_salvas (tenant_id,empresa_id,usuario_id,edital_id,status) VALUES ($1,$2,$3,$4,$5)',
      [tenant, company, user, ids[key], status],
    );
  }
  const get = (keys: string[], who?: typeof A, query?: string) =>
    app.inject({
      method: 'GET',
      url:
        '/analise/desempenho-empresa?ids=' + keys.map((k) => ids[k] ?? k).join(',') + (query ?? ''),
      ...(who ? { headers: { authorization: 'Bearer ' + app.jwt.sign(who) } } : {}),
    });
  beforeAll(async () => {
    pool = new Pool({ connectionString: db! });
    setup = new Pool({ connectionString: adminDb! });
    app = buildApp({ jwtSecret: 'test-secret', logger: false, pool });
    await app.ready();
    for (const t of [ta, tb, pub])
      await setup.query('INSERT INTO tenants (id,nome,slug) VALUES ($1,$2,$3)', [t, t, 'de-' + t]);
    await setup.query('INSERT INTO plataforma_tenants (id) VALUES ($1)', [pub]);
    for (const [id, t, role] of [
      [ua, ta, 'admin'],
      [ub, tb, 'admin'],
      [ue, ta, 'operador'],
      [plataforma, pub, 'plataforma'],
      [aluno, pub, 'aluno'],
    ])
      await setup.query(
        `INSERT INTO usuarios (id,tenant_id,email,nome,papel,password_hash,nicho_preferencias,onboarding_concluido)
        VALUES ($1,$2,$3,$4,$5,'fixture',$6::jsonb,true)`,
        [id, t, id + '@example.test', id, role, JSON.stringify([niche.code])],
      );
    for (const [i, c, t] of [
      [1, ca, ta],
      [2, ca2, ta],
      [3, cb, tb],
      [4, empty, ta],
    ] as const)
      await setup.query(
        'INSERT INTO empresas (id,tenant_id,cnpj,razao_social) VALUES ($1,$2,$3,$4)',
        [c, t, String(i).padStart(14, '0'), c],
      );
    for (const [t, c, u] of [
      [ta, ca, ua],
      [tb, cb, ub],
      [ta, empty, ue],
    ])
      await setup.query(
        'INSERT INTO empresa_usuarios (tenant_id,empresa_id,usuario_id,papel) VALUES ($1,$2,$3,$4)',
        [t, c, u, 'membro'],
      );
    for (const key of ['win', 'loss', 'proposal', 'archive', 'other-company', 'other-tenant'])
      await edital(key);
    await edital('other-uf', { uf: 'GO' });
    await edital('other-mod', { modalidade: 8 });
    await edital('target', { aberto: true });
    await edital('target-go', { uf: 'GO', aberto: true });
    await edital('target-empty', { uf: 'SP', aberto: true });
    await edital('target-missing', { modalidade: null, aberto: true });
    await edital('private', { tenant: tb, aberto: true });
    for (const [key, status] of [
      ['win', 'ganha'],
      ['loss', 'perdida'],
      ['proposal', 'proposta'],
      ['archive', 'arquivada'],
      ['other-uf', 'ganha'],
      ['other-mod', 'ganha'],
      ['target', 'ganha'],
    ])
      await salvo(ta, ca, ua, key!, status!);
    await salvo(ta, ca2, ua, 'other-company', 'ganha');
    await salvo(tb, cb, ub, 'other-tenant', 'perdida');
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
    await setup.end();
  });
  it('compara somente os resultados finais da mesma UF/modalidade, exclui o próprio edital e dados de outras empresas', async () => {
    const r = await get(
      ['target', 'target-go', 'target-empty', 'target-missing', 'private', 'win'],
      A,
    );
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toEqual({
      estado: 'pronto',
      data: expect.arrayContaining([
        { edital_id: ids.target, comparavel: true, ganhas: 1, perdidas: 1 },
        { edital_id: ids['target-go'], comparavel: true, ganhas: 1, perdidas: 0 },
        { edital_id: ids['target-empty'], comparavel: true, ganhas: 0, perdidas: 0 },
        { edital_id: ids['target-missing'], comparavel: false, ganhas: 0, perdidas: 0 },
      ]),
    });
    expect(r.json().data).toHaveLength(4);
  });
  it('isola os tenants e mostra zero na carteira vazia', async () => {
    const b = await get(['target'], B);
    expect(b.statusCode, b.body).toBe(200);
    expect(b.json().data).toEqual([
      { edital_id: ids.target, comparavel: true, ganhas: 0, perdidas: 1 },
    ]);
    const e = await get(['target'], E);
    expect(e.statusCode, e.body).toBe(200);
    expect(e.json().data).toEqual([
      { edital_id: ids.target, comparavel: true, ganhas: 0, perdidas: 0 },
    ]);
  });
  it('não permite seleção de empresa por parâmetro, JWT sem vínculo ou acesso da plataforma', async () => {
    expect((await get(['target'], A, '&empresa_id=' + ca2)).json().data[0]).toMatchObject({
      ganhas: 1,
      perdidas: 1,
    });
    expect((await get(['target'], { ...A, empresaId: ca2 })).json()).toEqual({
      estado: 'sem_empresa',
      data: [],
    });
    expect((await get(['target'], { ...A, empresaId: cb })).json()).toEqual({
      estado: 'sem_empresa',
      data: [],
    });
    expect((await get(['target'], { ...A, empresaId: undefined! })).json()).toEqual({
      estado: 'sem_empresa',
      data: [],
    });
    expect(
      (await get(['target'], { ...A, sub: plataforma, tenantId: pub, role: 'plataforma' }))
        .statusCode,
    ).toBe(403);
    expect(
      (await get(['target'], { ...A, sub: aluno, tenantId: pub, role: 'aluno' })).statusCode,
    ).toBe(403);
    expect((await get(['target'])).statusCode).toBe(401);
    expect((await get(Array(11).fill('target'), A)).statusCode).toBe(400);
  });
  it('verifica vínculo revogado sem aguardar expiração do token', async () => {
    await setup.query(
      'UPDATE empresa_usuarios SET ativo=false WHERE empresa_id=$1 AND usuario_id=$2',
      [ca, ua],
    );
    try {
      expect((await get(['target'], A)).json()).toEqual({ estado: 'sem_empresa', data: [] });
    } finally {
      await setup.query(
        'UPDATE empresa_usuarios SET ativo=true WHERE empresa_id=$1 AND usuario_id=$2',
        [ca, ua],
      );
    }
  });
});
