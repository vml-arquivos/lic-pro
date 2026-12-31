import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/server.js';
import { loadConfig } from '../src/config.js';
import { emitirMcpToken, verificarMcpToken } from '../src/mcp-integracao.js';

const db = process.env.TEST_DATABASE_URL;
const adminDb = process.env.TEST_ADMIN_DATABASE_URL;
const suite = describe.skipIf(!db || !adminDb);

suite('Carteira estratégica (PostgreSQL real)', () => {
  let pool: Pool, setup: Pool, app: ReturnType<typeof buildApp>;
  const ta = randomUUID(),
    tb = randomUUID(),
    pub = randomUUID();
  const ca = randomUUID(),
    ca2 = randomUUID(),
    cb = randomUUID(),
    empty = randomUUID();
  const ua = randomUUID(),
    ua2 = randomUUID(),
    ub = randomUUID(),
    ue = randomUUID(),
    admin = randomUUID(),
    aluno = randomUUID();
  const A = { sub: ua, tenantId: ta, empresaId: ca, role: 'admin' };
  const A2 = { sub: ua2, tenantId: ta, empresaId: ca2, role: 'admin' };
  const B = { sub: ub, tenantId: tb, empresaId: cb, role: 'admin' };
  const E = { sub: ue, tenantId: ta, empresaId: empty, role: 'operador' };
  const org = '12345678901234',
    org2 = '23456789012345';
  const prefix = randomUUID();
  const ids: Record<string, string> = {};
  const route = '/opportunities/carteira/estrategia';
  const get = (query = 'dimensao=uf', who: typeof A | null = A, url = route) =>
    app.inject({
      method: 'GET',
      url: url + '?' + query,
      ...(who ? { headers: { authorization: 'Bearer ' + app.jwt.sign(who) } } : {}),
    });

  async function registro(
    key: string,
    status: string,
    opts: {
      uf?: string | null;
      modalidade?: number | null;
      cnpj?: string | null;
      nome?: string;
      tenant?: string;
      empresa?: string;
      usuario?: string;
      decisao?: string;
    } = {},
  ) {
    const edital = randomUUID();
    await setup.query(
      `INSERT INTO editais (id,tenant_id,fonte,id_externo,titulo,hash_conteudo,uf,codigo_modalidade,modalidade,orgao_cnpj,orgao)
       VALUES ($1,$2,'fixture',$3,$4,$3,$5,$6,$7,$8,$9)`,
      [
        edital,
        pub,
        edital,
        key,
        opts.uf === undefined ? 'DF' : opts.uf,
        opts.modalidade === undefined ? 6 : opts.modalidade,
        opts.modalidade === 8 ? 'Dispensa' : 'Pregão',
        opts.cnpj === undefined ? org : opts.cnpj,
        opts.nome ?? 'Órgão A',
      ],
    );
    const id = randomUUID();
    await setup.query(
      `INSERT INTO oportunidades_salvas (id,tenant_id,empresa_id,usuario_id,edital_id,status,decisao,updated_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,now()+interval '1 day')`,
      [
        id,
        opts.tenant ?? ta,
        opts.empresa ?? ca,
        opts.usuario ?? ua,
        edital,
        status,
        opts.decisao ?? null,
      ],
    );
    ids[key] = id;
  }

  beforeAll(async () => {
    setup = new Pool({ connectionString: adminDb! });
    pool = new Pool({ connectionString: db! });
    app = buildApp({
      jwtSecret: 'test-secret',
      logger: false,
      pool,
      config: {
        ...loadConfig({ NODE_ENV: 'test' }),
        mcpTokenSecret: 'fixture-mcp-secret-distinct-from-jwt-123456789',
      },
    });
    await app.ready();
    for (const t of [ta, tb, pub])
      await setup.query('INSERT INTO tenants (id,nome,slug) VALUES ($1,$2,$3)', [t, t, 'ce-' + t]);
    await setup.query('INSERT INTO plataforma_tenants (id) VALUES ($1)', [pub]);
    for (const [u, t, papel] of [
      [ua, ta, 'admin'],
      [ua2, ta, 'admin'],
      [ub, tb, 'admin'],
      [ue, ta, 'operador'],
      [admin, pub, 'plataforma'],
      [aluno, pub, 'aluno'],
    ])
      await setup.query(
        'INSERT INTO usuarios (id,tenant_id,email,nome,papel,password_hash,onboarding_concluido) VALUES ($1,$2,$3,$4,$5,$6,true)',
        [u, t, u + '@example.test', u, papel, 'fixture'],
      );
    for (const [n, c, t] of [
      [1, ca, ta],
      [2, ca2, ta],
      [3, cb, tb],
      [4, empty, ta],
    ] as const)
      await setup.query(
        'INSERT INTO empresas (id,tenant_id,cnpj,razao_social) VALUES ($1,$2,$3,$4)',
        [c, t, String(n).padStart(14, '0'), c],
      );
    for (const [t, c, u] of [
      [ta, ca, ua],
      [ta, ca2, ua2],
      [tb, cb, ub],
      [ta, empty, ue],
    ])
      await setup.query(
        'INSERT INTO empresa_usuarios (tenant_id,empresa_id,usuario_id,papel) VALUES ($1,$2,$3,$4)',
        [t, c, u, 'membro'],
      );

    await setup.query(
      `WITH e AS (
           INSERT INTO editais (tenant_id,fonte,id_externo,titulo,hash_conteudo,uf,codigo_modalidade,modalidade,orgao_cnpj,orgao)
           SELECT $1,'fixture',$2||':'||g,'Lote carteira '||g,$2||':'||g,'DF',6,'Pregão',$3,'Órgão A'
             FROM generate_series(1,505) g RETURNING id
         )
         INSERT INTO oportunidades_salvas (tenant_id,empresa_id,usuario_id,edital_id,status)
         SELECT $4,$5,$6,id,'salva' FROM e`,
      [pub, prefix, org, ta, ca, ua],
    );
    await registro('ganha 1', 'ganha', { decisao: 'participar' });
    await registro('ganha 2', 'ganha', { decisao: 'participar' });
    await registro('perdida DF', 'perdida', { decisao: 'participar' });
    await registro('proposta DF', 'proposta', { decisao: 'participar' });
    await registro('arquivada DF', 'arquivada', { decisao: 'nao_participar' });
    await registro('perdida GO', 'perdida', { uf: 'GO' });
    await registro('ganha dispensa', 'ganha', { modalidade: 8, nome: 'Órgão A - nome atualizado' });
    await registro('sem identificacao', 'perdida', { uf: 'ZZ', modalidade: null, cnpj: null });
    await registro('ganha orgao homonimo', 'ganha', { cnpj: org2 });
    for (let i = 1; i <= 11; i++)
      await registro('outra carteira ' + i, 'salva', {
        uf: 'SP',
        modalidade: 7,
        cnpj: String(900 + i).padStart(14, '0'),
      });
    await registro('SEGREDO mesma conta', 'ganha', { empresa: ca2, usuario: ua2 });
    await registro('SEGREDO outro tenant', 'perdida', { tenant: tb, empresa: cb, usuario: ub });
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
    await setup.end();
  });

  it('usa a carteira completa (sem teto de 500) e preserva os totais do endpoint legado', async () => {
    const r = await get();
    expect(r.statusCode, r.body).toBe(200);
    expect(r.headers['cache-control']).toBe('private, no-store');
    const j = r.json();
    expect(j.estado).toBe('pronto');
    expect(j.totais).toMatchObject({
      total: 525,
      ganhas: 4,
      perdidas: 3,
      propostas: 1,
      arquivadas: 1,
      etapas_nao_finais: 517,
    });
    expect(j.estrategia).toMatchObject({
      dimensao: 'uf',
      grupo: null,
      total_grupo: 525,
      sem_dados: 1,
      total_grupos: 4,
    });
    expect(j.estrategia.grupos).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          grupo: 'DF',
          total: 512,
          ganhas: 4,
          perdidas: 1,
          etapas_nao_finais: 506,
        }),
        expect.objectContaining({ grupo: 'GO', total: 1, ganhas: 0, perdidas: 1 }),
        expect.objectContaining({ grupo: 'SP', total: 11, etapas_nao_finais: 11 }),
        expect.objectContaining({ grupo: 'sem_dados', total: 1, perdidas: 1 }),
      ]),
    );
    expect(j.data).toHaveLength(25);
    expect(r.body).not.toContain('SEGREDO');
    const legado = (await get('pagina=1', A, '/opportunities/carteira')).json();
    expect(j.totais).toEqual(legado.totais);
    expect(j.etapas).toEqual(legado.etapas);
    expect(j.filtro).toEqual(legado.filtro);
    expect(j.data.map(({ grupo, ...item }: { grupo: string; id: string }) => item)).toEqual(
      legado.data,
    );
  });
  it('combina grupo, etapa e decisão na mesma tabela, com paginação estável', async () => {
    const j = (await get('dimensao=uf&grupo=DF&status=ganha')).json();
    expect(j.estrategia.total_grupo).toBe(512);
    expect(j.filtro.total).toBe(4);
    expect(
      j.data.every(
        (r: { grupo: string; status: string }) => r.grupo === 'DF' && r.status === 'ganha',
      ),
    ).toBe(true);
    const decisao = (await get('dimensao=uf&grupo=DF&status=ganha&decisao=participar')).json();
    expect(decisao.filtro.total).toBe(2);
    expect(decisao.data.map((r: { id: string }) => r.id)).toEqual(
      expect.arrayContaining([ids['ganha 1'], ids['ganha 2']]),
    );
    const a = (await get('dimensao=uf&grupo=DF&pagina=1')).json();
    const b = (await get('dimensao=uf&grupo=DF&pagina=2')).json();
    expect(a.filtro.paginas).toBe(21);
    expect(b.data).toHaveLength(25);
    const vistos = new Set(a.data.map((r: { id: string }) => r.id));
    expect(
      b.data.every((r: { id: string; grupo: string }) => !vistos.has(r.id) && r.grupo === 'DF'),
    ).toBe(true);
    const fim = (await get('dimensao=uf&grupo=DF&pagina=999')).json();
    expect(fim.filtro.pagina).toBe(21);
    expect(fim.data).toHaveLength(12);
  });
  it('agrupa órgão pelo CNPJ e modalidade por código, sem fundir homônimos nem identificações faltantes', async () => {
    const m = (await get('dimensao=modalidade')).json();
    expect(m.estrategia.grupos).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ grupo: '6', total: 512 }),
        expect.objectContaining({ grupo: '8', total: 1, ganhas: 1 }),
        expect.objectContaining({ grupo: '7', total: 11 }),
        expect.objectContaining({ grupo: 'sem_dados', total: 1 }),
      ]),
    );
    const o = (await get('dimensao=orgao')).json();
    expect(o.estrategia.total_grupos).toBe(14);
    expect(o.estrategia.grupos).toHaveLength(10);
    const o2 = (await get('dimensao=orgao&pagina_grupos=999')).json();
    expect(o2.estrategia.pagina).toBe(2);
    expect(o2.estrategia.grupos).toHaveLength(4);
    const todos = [...o.estrategia.grupos, ...o2.estrategia.grupos];
    expect(new Set(todos.map((g) => g.grupo)).size).toBe(14);
    expect(todos.reduce((s, g) => s + g.total, 0)).toBe(525);
    expect(todos).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ grupo: org, total: 512 }),
        expect.objectContaining({ grupo: org2, total: 1, ganhas: 1 }),
        expect.objectContaining({ grupo: 'sem_dados', total: 1 }),
      ]),
    );
    const homonimo = (await get('dimensao=orgao&grupo=' + org2)).json();
    expect(homonimo.filtro.total).toBe(1);
    expect(homonimo.data[0].id).toBe(ids['ganha orgao homonimo']);
    const vazio = (await get('dimensao=orgao&grupo=99999999999999')).json();
    expect(vazio.estrategia).toMatchObject({ total_grupo: 0, rotulo_grupo: null });
    expect(vazio.data).toEqual([]);
  });
  it('separa empresas do mesmo tenant e de outros tenants, inclusive a carteira vazia', async () => {
    const a2 = (await get('dimensao=uf', A2)).json();
    expect(a2.totais).toMatchObject({ total: 1, ganhas: 1, perdidas: 0 });
    const b = (await get('dimensao=uf', B)).json();
    expect(b.totais).toMatchObject({ total: 1, ganhas: 0, perdidas: 1 });
    const e = (await get('dimensao=uf', E)).json();
    expect(e.estrategia).toMatchObject({ total_grupos: 0, grupos: [], pagina: 1, paginas: 1 });
    expect(e.data).toEqual([]);
  });
  it('não permite escolher outra empresa nem usar vínculo ausente, revogado ou papel incompatível', async () => {
    expect((await get('dimensao=uf', { ...A, empresaId: ca2 })).json()).toEqual({
      estado: 'sem_empresa',
    });
    expect((await get('dimensao=uf', { ...A, empresaId: cb })).json()).toEqual({
      estado: 'sem_empresa',
    });
    expect((await get('dimensao=uf', { ...A, empresaId: undefined! })).json()).toEqual({
      estado: 'sem_empresa',
    });
    expect(
      (await get('dimensao=uf', { ...A, sub: admin, tenantId: pub, role: 'plataforma' }))
        .statusCode,
    ).toBe(403);
    expect(
      (await get('dimensao=uf', { ...A, sub: aluno, tenantId: pub, role: 'aluno' })).statusCode,
    ).toBe(403);
    expect((await get('dimensao=uf', null)).statusCode).toBe(401);
    for (const query of [
      'dimensao=uf&empresa_id=' + ca2,
      'dimensao=uf&grupo=123',
      'dimensao=orgao&grupo=DF',
      'dimensao=modalidade&grupo=9999999999',
      'dimensao=uf&pagina_grupos=0',
      'dimensao=outra',
    ])
      expect((await get(query)).statusCode).toBe(400);
    await setup.query(
      'UPDATE empresa_usuarios SET ativo=false WHERE empresa_id=$1 AND usuario_id=$2',
      [ca, ua],
    );
    try {
      expect((await get()).json()).toEqual({ estado: 'sem_empresa' });
    } finally {
      await setup.query(
        'UPDATE empresa_usuarios SET ativo=true WHERE empresa_id=$1 AND usuario_id=$2',
        [ca, ua],
      );
    }
    await setup.query('UPDATE empresas SET ativo=false WHERE id=$1', [ca]);
    try {
      expect((await get()).json()).toEqual({ estado: 'sem_empresa' });
    } finally {
      await setup.query('UPDATE empresas SET ativo=true WHERE id=$1', [ca]);
    }
  });
  it('MCP: exige consentimento, admin e credencial exclusiva; preserva isolamento de empresa e tenant', async () => {
    const session = (who = A) => ({ authorization: 'Bearer ' + app.jwt.sign(who) });
    const mint = (who = A, consentimento = true) =>
      app.inject({
        method: 'POST',
        url: '/integracoes/mcp/token',
        headers: session(who),
        payload: { consentimento },
      });
    const query = (token: string, tool = 'consultar_carteira', args = {}) =>
      app.inject({
        method: 'POST',
        url: '/integracoes/mcp/consulta',
        headers: { authorization: 'Bearer ' + token },
        payload: { tool, arguments: args },
      });
    expect((await mint(E)).statusCode).toBe(403);
    expect((await mint(A, false)).statusCode).toBe(400);
    expect((await query(app.jwt.sign(A))).statusCode).toBe(401);
    const first = await mint();
    expect(first.statusCode, first.body).toBe(200);
    const token = first.json().token as string;
    expect(first.headers['cache-control']).toContain('no-store');
    expect(
      (
        await app.inject({
          method: 'GET',
          url: '/me',
          headers: { authorization: 'Bearer ' + token },
        })
      ).statusCode,
    ).toBe(401);
    expect((await query(token, 'consultar_carteira', { tenantId: tb })).statusCode).toBe(400);
    for (const [tool, args] of [
      ['consultar_carteira', {}],
      ['consultar_estrategia', { dimensao: 'uf' }],
      ['consultar_prioridades', {}],
    ] as const) {
      const res = await query(token, tool, args);
      expect(res.statusCode, res.body).toBe(200);
      expect(res.body).not.toContain('SEGREDO');
      expect(res.body).not.toContain(ids['SEGREDO mesma conta']);
      expect(res.body).not.toContain(ids['SEGREDO outro tenant']);
    }
    const other = await mint(A2);
    expect(other.statusCode, other.body).toBe(200);
    const otherData = await query(other.json().token);
    expect(otherData.statusCode, otherData.body).toBe(200);
    expect(otherData.body).toContain('SEGREDO mesma conta');
    expect(otherData.body).not.toContain('SEGREDO outro tenant');
    const replacement = await mint();
    expect(replacement.statusCode, replacement.body).toBe(200);
    expect((await query(token)).statusCode).toBe(403);
    const current = replacement.json().token;
    expect((await query(current)).statusCode).toBe(200);
    await setup.query(
      'UPDATE empresa_usuarios SET ativo=false WHERE usuario_id=$1 AND empresa_id=$2',
      [ua, ca],
    );
    try {
      expect((await query(current)).statusCode).toBe(403);
    } finally {
      await setup.query(
        'UPDATE empresa_usuarios SET ativo=true WHERE usuario_id=$1 AND empresa_id=$2',
        [ua, ca],
      );
    }
    const revoke = await app.inject({
      method: 'POST',
      url: '/integracoes/mcp/revogar',
      headers: session(),
    });
    expect(revoke.statusCode, revoke.body).toBe(200);
    expect((await query(current)).statusCode).toBe(403);
    expect((await query(other.json().token)).statusCode).toBe(200);
    const rows = await setup.query(
      "SELECT metadata::text AS metadata FROM auditoria WHERE tenant_id=$1 AND origem='mcp'",
      [ta],
    );
    expect(rows.rows.length).toBeGreaterThan(5);
    expect(JSON.stringify(rows.rows)).not.toContain(token);
  });

  it('MCP: configuração desabilitada por padrão e assinatura expirada ou adulterada rejeitada', () => {
    const secret = 'fixture-mcp-secret-distinct-from-jwt-123456789';
    expect(
      loadConfig({ NODE_ENV: 'test', MCP_TOKEN_SECRET: secret }).mcpTokenSecret,
    ).toBeUndefined();
    expect(
      loadConfig({ NODE_ENV: 'test', MCP_ENABLED: 'true', MCP_TOKEN_SECRET: 'short' })
        .mcpTokenSecret,
    ).toBeUndefined();
    expect(
      loadConfig({
        NODE_ENV: 'test',
        MCP_ENABLED: 'true',
        MCP_TOKEN_SECRET: secret,
        JWT_SECRET: secret,
      }).mcpTokenSecret,
    ).toBeUndefined();
    expect(
      loadConfig({ NODE_ENV: 'test', MCP_ENABLED: 'true', MCP_TOKEN_SECRET: secret })
        .mcpTokenSecret,
    ).toBe(secret);
    const now = Math.floor(Date.now() / 1000);
    const token = emitirMcpToken(
      { ...A, role: 'admin', grant: randomUUID(), exp: now + 60 },
      secret,
    );
    expect(verificarMcpToken(token, secret, now)?.empresaId).toBe(ca);
    expect(verificarMcpToken(token, secret, now + 60)).toBeNull();
    expect(verificarMcpToken(token, secret + 'x', now)).toBeNull();
  });
});
