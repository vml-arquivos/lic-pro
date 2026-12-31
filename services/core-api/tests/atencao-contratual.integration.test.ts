import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/server.js';

const db = process.env.TEST_DATABASE_URL,
  adminDb = process.env.TEST_ADMIN_DATABASE_URL;
describe.skipIf(!db || !adminDb)('Atenção contratual integrada (PostgreSQL real)', () => {
  let pool: Pool, setup: Pool, app: ReturnType<typeof buildApp>;
  const ta = randomUUID(),
    tb = randomUUID(),
    ca = randomUUID(),
    ca2 = randomUUID(),
    cb = randomUUID(),
    empty = randomUUID();
  const ua = randomUUID(),
    ua2 = randomUUID(),
    ub = randomUUID(),
    ue = randomUUID(),
    aluno = randomUUID();
  const A = { sub: ua, tenantId: ta, empresaId: ca, role: 'admin' },
    A2 = { sub: ua2, tenantId: ta, empresaId: ca2, role: 'admin' };
  const B = { sub: ub, tenantId: tb, empresaId: cb, role: 'admin' },
    E = { sub: ue, tenantId: ta, empresaId: empty, role: 'operador' };
  const ids: Record<string, string> = {};
  const get = (path = '/empresa/atencao-contratual', who: typeof A | null = A) =>
    app.inject({
      method: 'GET',
      url: path,
      ...(who ? { headers: { authorization: 'Bearer ' + app.jwt.sign(who) } } : {}),
    });
  async function instrumento(numero: string, fim: number | null, status = 'vigente', who = A) {
    const id = randomUUID();
    await setup.query(
      `INSERT INTO instrumentos_contratuais(id,tenant_id,empresa_id,edital_titulo,tipo,numero,objeto,status,fim)
       VALUES($1,$2,$3,'Edital','contrato',$4,$4,$5,timezone('America/Sao_Paulo',now())::date+$6::int)`,
      [id, who.tenantId, who.empresaId, numero, status, fim],
    );
    ids[numero] = id;
    return id;
  }
  async function execucao(id: string, dia: number | null, status = 'previsto', who = A) {
    await setup.query(
      `INSERT INTO registros_execucao_contratual(tenant_id,empresa_id,instrumento_id,tipo,descricao,status,data_prevista,data_realizada)
       VALUES($1,$2,$3,'entrega','Registro de entrega',$4,timezone('America/Sao_Paulo',now())::date+$5::int,
              CASE WHEN $4='realizado' THEN timezone('America/Sao_Paulo',now())::date END)`,
      [who.tenantId, who.empresaId, id, status, dia],
    );
  }
  async function alteracao(id: string, dia: number | null, status = 'em_analise', who = A) {
    await setup.query(
      `INSERT INTO alteracoes_contratuais(tenant_id,empresa_id,instrumento_id,tipo,referencia,descricao,status,data_prevista,data_formalizacao)
       VALUES($1,$2,$3,'aditivo',$4,'Alteração informada',$5,timezone('America/Sao_Paulo',now())::date+$6::int,
              CASE WHEN $5='formalizado' THEN timezone('America/Sao_Paulo',now())::date END)`,
      [who.tenantId, who.empresaId, id, randomUUID(), status, dia],
    );
  }
  beforeAll(async () => {
    setup = new Pool({ connectionString: adminDb! });
    pool = new Pool({ connectionString: db! });
    app = buildApp({ logger: false, pool, jwtSecret: 'test-secret' });
    await app.ready();
    for (const t of [ta, tb])
      await setup.query('INSERT INTO tenants(id,nome,slug) VALUES($1,$2,$3)', [
        t,
        t,
        'atencao-' + t,
      ]);
    for (const [u, t, r] of [
      [ua, ta, 'admin'],
      [ua2, ta, 'admin'],
      [ub, tb, 'admin'],
      [ue, ta, 'operador'],
      [aluno, ta, 'aluno'],
    ])
      await setup.query(
        'INSERT INTO usuarios(id,tenant_id,email,nome,papel,onboarding_concluido) VALUES($1,$2,$3,$4,$5,true)',
        [u, t, u + '@example.test', u, r],
      );
    for (const [i, c, t] of [
      [1, ca, ta],
      [2, ca2, ta],
      [3, cb, tb],
      [4, empty, ta],
    ] as const)
      await setup.query(
        'INSERT INTO empresas(id,tenant_id,cnpj,razao_social) VALUES($1,$2,$3,$4)',
        [c, t, String(i).padStart(14, '0'), c],
      );
    for (const [t, c, u] of [
      [ta, ca, ua],
      [ta, ca2, ua2],
      [tb, cb, ub],
      [ta, empty, ue],
    ])
      await setup.query(
        "INSERT INTO empresa_usuarios(tenant_id,empresa_id,usuario_id,papel) VALUES($1,$2,$3,'membro')",
        [t, c, u],
      );
    await instrumento('fim ultrapassado', -2);
    const ex = await instrumento('execucao vencida', 100);
    await execucao(ex, -1);
    await execucao(ex, 3);
    await execucao(ex, null);
    await execucao(ex, -3, 'realizado');
    const al = await instrumento('alteracao proxima', 90);
    await alteracao(al, 3);
    await alteracao(al, 20);
    await alteracao(al, -10, 'formalizado');
    await instrumento('fim em 7 dias', 7);
    await instrumento('sem fim', null);
    await instrumento('formalizacao', null, 'formalizacao');
    const sem = await instrumento('execucao sem data', 100);
    await execucao(sem, null);
    await alteracao(sem, null);
    const ok = await instrumento('sem sinal', 90);
    await execucao(ok, 9);
    await alteracao(ok, 31);
    const closed = await instrumento('encerrado', -10, 'encerrado');
    await execucao(closed, -9);
    const canceled = await instrumento('cancelado', -10, 'cancelado');
    await alteracao(canceled, -9);
    await instrumento('SEGREDO mesma conta', -1, 'vigente', A2);
    await instrumento('SEGREDO outro tenant', -1, 'vigente', B);
  });
  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await setup?.end();
  });

  it('prioriza instrumentos e agrega todos os sinais sem duplicar nem alterar registros', async () => {
    const first = await get();
    expect(first.statusCode, first.body).toBe(200);
    expect(first.headers['cache-control']).toContain('no-store');
    const page = first.json();
    expect(page).toMatchObject({
      estado: 'pronto',
      instrumentos_ativos: 8,
      total: 7,
      imediatas: 2,
      proximas: 2,
      revisar: 3,
      paginas: 2,
      pagina: 1,
    });
    expect(page.data.slice(0, 2).map((x: { numero: string }) => x.numero)).toEqual([
      'fim ultrapassado',
      'execucao vencida',
    ]);
    const second = (await get('/empresa/atencao-contratual?pagina=2')).json();
    const all = [...page.data, ...second.data];
    expect(new Set(all.map((x) => x.id)).size).toBe(7);
    expect(all.find((x) => x.numero === 'execucao vencida')).toMatchObject({
      acao: 'acompanhar_execucao',
      exec_hoje_ou_antes: 1,
      exec_proximos: 1,
      exec_sem_data: 1,
    });
    expect(all.find((x) => x.numero === 'alteracao proxima')).toMatchObject({
      acao: 'acompanhar_alteracoes',
      alt_proximos: 1,
      alt_proximos_30: 1,
    });
    expect(all.find((x) => x.numero === 'sem fim')).toMatchObject({
      acao: 'conferir_vigencia',
      fim: null,
      prioridade: 2,
    });
    expect(all.find((x) => x.numero === 'formalizacao')).toMatchObject({
      acao: 'conferir_formalizacao',
      prioridade: 2,
    });
    expect(all.find((x) => x.numero === 'execucao sem data')).toMatchObject({
      acao: 'acompanhar_execucao',
      exec_sem_data: 1,
      alt_sem_data: 1,
    });
    expect(all.map((x) => x.numero)).not.toContain('encerrado');
    expect(all.map((x) => x.numero)).not.toContain('cancelado');
    expect(JSON.stringify(all)).not.toContain('SEGREDO');
    expect((await get('/empresa/atencao-contratual?pagina=999')).json().pagina).toBe(2);
    const persisted = await setup.query(
      'SELECT status,versao FROM instrumentos_contratuais WHERE id=$1',
      [ids['fim ultrapassado']],
    );
    expect(persisted.rows[0]).toEqual({ status: 'vigente', versao: 1 });
    const filtered = await get(
      '/opportunities/contratos?instrumento_id=' + ids['fim ultrapassado'],
    );
    expect(filtered.statusCode, filtered.body).toBe(200);
    expect(filtered.json().filtro.total).toBe(1);
    expect(filtered.json().totais.total).toBe(10);
    expect(filtered.json().data[0].id).toBe(ids['fim ultrapassado']);
  });

  it('isola empresas e tenants, bloqueia filtros de escopo e revalida vínculo', async () => {
    const route = '/empresa/atencao-contratual';
    expect((await get(route, null)).statusCode).toBe(401);
    expect((await get(route, { ...A, sub: aluno, role: 'aluno' })).statusCode).toBe(403);
    expect((await get(route + '?empresa_id=' + ca2)).statusCode).toBe(400);
    expect((await get(route + '?pagina=0')).statusCode).toBe(400);
    expect((await get(route, A2)).json().data[0].numero).toBe('SEGREDO mesma conta');
    expect((await get(route, B)).json().data[0].numero).toBe('SEGREDO outro tenant');
    expect((await get(route, E)).json()).toMatchObject({
      estado: 'pronto',
      instrumentos_ativos: 0,
      total: 0,
      data: [],
    });
    expect((await get(route, { ...A, empresaId: ca2 })).json()).toEqual({ estado: 'sem_empresa' });
    expect(
      (await get('/opportunities/contratos?instrumento_id=' + ids['SEGREDO outro tenant'])).json()
        .data,
    ).toEqual([]);
    await setup.query(
      'UPDATE empresa_usuarios SET ativo=false WHERE usuario_id=$1 AND empresa_id=$2',
      [ua, ca],
    );
    try {
      expect((await get(route)).json()).toEqual({ estado: 'sem_empresa' });
    } finally {
      await setup.query(
        'UPDATE empresa_usuarios SET ativo=true WHERE usuario_id=$1 AND empresa_id=$2',
        [ua, ca],
      );
    }
  });
});
