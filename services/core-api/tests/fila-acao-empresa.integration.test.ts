import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/server.js';

const db = process.env.TEST_DATABASE_URL;
const adminDb = process.env.TEST_ADMIN_DATABASE_URL;
const suite = describe.skipIf(!db || !adminDb);

suite('Fila de próximas ações da empresa (PostgreSQL real)', () => {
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
    aluno = randomUUID();
  const A = { sub: ua, tenantId: ta, empresaId: ca, role: 'admin' };
  const A2 = { sub: ua2, tenantId: ta, empresaId: ca2, role: 'admin' };
  const B = { sub: ub, tenantId: tb, empresaId: cb, role: 'admin' };
  const E = { sub: ue, tenantId: ta, empresaId: empty, role: 'operador' };
  const ids: Record<string, string> = {};
  const get = (query = '', who: typeof A | null = A) =>
    app.inject({
      method: 'GET',
      url: '/empresa/fila-acao' + (query ? '?' + query : ''),
      ...(who ? { headers: { authorization: 'Bearer ' + app.jwt.sign(who) } } : {}),
    });

  async function add(
    title: string,
    opts: {
      status?: string;
      decisao?: string;
      close?: number;
      otherClose?: number;
      situacao?: string;
      who?: typeof A;
    } = {},
  ) {
    const who = opts.who ?? A;
    const edital = randomUUID();
    const toDate = (hours: number | undefined) =>
      hours === undefined ? null : new Date(Date.now() + hours * 3600000).toISOString();
    await setup.query(
      `INSERT INTO editais(id,tenant_id,fonte,id_externo,titulo,hash_conteudo,data_encerramento_proposta,data_encerramento_propostas,situacao)
       VALUES($1::uuid,$2,'fixture',$1::uuid::text,$3,$1::uuid::text,$4,$5,$6)`,
      [edital, pub, title, toDate(opts.close), toDate(opts.otherClose), opts.situacao ?? null],
    );
    const id = randomUUID();
    await setup.query(
      `INSERT INTO oportunidades_salvas(id,tenant_id,empresa_id,usuario_id,edital_id,status,decisao)
       VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [
        id,
        who.tenantId,
        who.empresaId,
        who.sub,
        edital,
        opts.status ?? 'salva',
        opts.decisao ?? null,
      ],
    );
    ids[title] = id;
    return id;
  }
  beforeAll(async () => {
    setup = new Pool({ connectionString: adminDb! });
    pool = new Pool({ connectionString: db! });
    app = buildApp({ jwtSecret: 'test-secret', logger: false, pool });
    await app.ready();
    for (const t of [ta, tb, pub])
      await setup.query('INSERT INTO tenants(id,nome,slug) VALUES($1,$2,$3)', [t, t, 'fila-' + t]);
    await setup.query('INSERT INTO plataforma_tenants(id) VALUES($1)', [pub]);
    for (const [u, t, role] of [
      [ua, ta, 'admin'],
      [ua2, ta, 'admin'],
      [ub, tb, 'admin'],
      [ue, ta, 'operador'],
      [aluno, ta, 'aluno'],
    ])
      await setup.query(
        'INSERT INTO usuarios(id,tenant_id,email,nome,papel,onboarding_concluido) VALUES($1,$2,$3,$4,$5,true)',
        [u, t, u + '@example.test', u, role],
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
    const agenda = await add('agenda vencida', { status: 'em_analise', close: 150 });
    await setup.query(
      "INSERT INTO tarefas(tenant_id,empresa_id,oportunidade_id,titulo,vence_em) VALUES($1,$2,$3,'atrasada',now()-interval '1 day')",
      [ta, ca, agenda],
    );
    await setup.query(
      "INSERT INTO prazos_agenda(tenant_id,empresa_id,oportunidade_id,titulo,vence_em,status) VALUES($1,$2,$3,'concluído',now()-interval '1 day','concluido')",
      [ta, ca, agenda],
    );
    await add('decisao urgente', { close: 3 });
    const check = await add('checklist pendente', {
      status: 'em_habilitacao',
      decisao: 'participar',
      close: 48,
    });
    const cl = randomUUID();
    await setup.query(
      "INSERT INTO checklists(id,tenant_id,empresa_id,oportunidade_id,titulo) VALUES($1,$2,$3,$4,'Checklist')",
      [cl, ta, ca, check],
    );
    await setup.query(
      "INSERT INTO checklist_itens(tenant_id,empresa_id,checklist_id,titulo,obrigatorio,concluido) VALUES($1,$2,$3,'pendente',true,false),($1,$2,$3,'opcional',false,false),($1,$2,$3,'feito',true,true)",
      [ta, ca, cl],
    );
    await add('suspensa', { close: 1, situacao: 'Suspensa' });
    await add('homologada', { close: 1, situacao: 'Homologada' });
    await add('datas divergentes', { close: 2, otherClose: 50 });
    await add('encerrada', { close: -48 });
    await add('enviada', { status: 'proposta', decisao: 'participar', close: -48 });
    await add('completar sem checklist', {
      status: 'em_habilitacao',
      decisao: 'participar',
      close: 200,
    });
    await add('sem data');
    await add('nao participar', { status: 'decidida', decisao: 'nao_participar', close: 1 });
    await add('ganha', { status: 'ganha', close: 1 });
    await add('perdida', { status: 'perdida', close: 1 });
    await add('arquivada', { status: 'arquivada', close: 1 });
    await add('SEGREDO mesma conta', { who: A2, close: 1 });
    await add('SEGREDO outro tenant', { who: B, close: 1 });
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await setup?.end();
  });

  it('uma ação verificável por oportunidade ativa, contagens completas e paginação estável', async () => {
    const first = await get();
    expect(first.statusCode, first.body).toBe(200);
    expect(first.headers['cache-control']).toContain('no-store');
    const page = first.json();
    expect(page.estado).toBe('pronto');
    expect(page.total).toBe(10);
    expect(page.imediatas).toBe(2);
    expect(page.altas).toBe(5);
    expect(page.paginas).toBe(2);
    expect(page.data.slice(0, 2).map((x: { titulo: string }) => x.titulo)).toEqual([
      'agenda vencida',
      'decisao urgente',
    ]);
    expect(page.data[0].agenda_urgente).toBe(1);
    const second = (await get('pagina=2')).json();
    const all = [...page.data, ...second.data];
    expect(new Set(all.map((x) => x.id)).size).toBe(10);
    expect(all.find((x) => x.titulo === 'checklist pendente')).toMatchObject({
      acao: 'completar_checklist',
      obrigatorios_pendentes: 1,
    });
    expect(all.find((x) => x.titulo === 'suspensa')).toMatchObject({
      acao: 'conferir_situacao',
      prioridade: 1,
    });
    expect(all.find((x) => x.titulo === 'homologada').acao).toBe('conferir_resultado');
    expect(all.find((x) => x.titulo === 'datas divergentes')).toMatchObject({
      acao: 'conferir_datas',
      datas_divergentes: true,
      prioridade: 1,
    });
    expect(all.find((x) => x.titulo === 'encerrada').acao).toBe('conferir_encerramento');
    expect(all.find((x) => x.titulo === 'enviada').acao).toBe('acompanhar_proposta');
    expect(all.find((x) => x.titulo === 'completar sem checklist').acao).toBe(
      'completar_checklist',
    );
    expect(all.find((x) => x.titulo === 'sem data')).toMatchObject({
      acao: 'decidir_participacao',
      encerramento: null,
    });
    expect(JSON.stringify(all)).not.toContain('SEGREDO');
    expect((await get('pagina=99')).json().pagina).toBe(2);
    const again = (await get()).json();
    expect(again.data.map((x: { id: string }) => x.id)).toEqual(
      page.data.map((x: { id: string }) => x.id),
    );
    expect(
      (
        await setup.query('SELECT status,decisao FROM oportunidades_salvas WHERE id=$1', [
          ids['decisao urgente'],
        ])
      ).rows[0],
    ).toEqual({ status: 'salva', decisao: null });
  });

  it('escopo da sessão, empresa vazia, bloqueio de papel e vínculo revogado', async () => {
    expect((await get('', null)).statusCode).toBe(401);
    expect((await get('', { ...A, sub: aluno, role: 'aluno' })).statusCode).toBe(403);
    expect((await get('empresa_id=' + ca2)).statusCode).toBe(400);
    expect((await get('pagina=0')).statusCode).toBe(400);
    expect((await get('', A2)).json().data[0].titulo).toBe('SEGREDO mesma conta');
    expect((await get('', B)).json().data[0].titulo).toBe('SEGREDO outro tenant');
    expect((await get('', E)).json()).toMatchObject({ estado: 'pronto', total: 0, data: [] });
    expect((await get('', { ...A, empresaId: '' })).statusCode).toBe(401);
    expect((await get('', { ...A, empresaId: ca2 })).json()).toEqual({ estado: 'sem_empresa' });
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
  });
});
