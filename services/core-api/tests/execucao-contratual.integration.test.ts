import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/server.js';
import { withTenant } from '../src/db.js';

const cs = process.env.TEST_DATABASE_URL,
  adminCs = process.env.TEST_ADMIN_DATABASE_URL;
describe.skipIf(!cs || !adminCs)('Execução contratual (PostgreSQL real)', () => {
  let pool: Pool, setup: Pool, app: ReturnType<typeof buildApp>;
  const a = randomUUID(),
    b = randomUUID(),
    ea = randomUUID(),
    ea2 = randomUUID(),
    eb = randomUUID(),
    ua = randomUUID(),
    ub = randomUUID(),
    aluno = randomUUID();
  const A = { sub: ua, tenantId: a, empresaId: ea, role: 'admin' },
    A2 = { ...A, empresaId: ea2 },
    B = { sub: ub, tenantId: b, empresaId: eb, role: 'admin' };
  const ALUNO = { ...A, sub: aluno, role: 'aluno' };
  const oa = randomUUID(),
    oa2 = randomUUID(),
    ob = randomUUID();
  const ia = randomUUID(),
    iaB = randomUUID(),
    ia2 = randomUUID(),
    ib = randomUUID();
  let hoje: string, ontem: string, amanha: string, id: string, rid: string;
  const path = (inst = ia) => '/opportunities/contratos/' + inst + '/execucao';
  const input = {
    tipo: 'entrega',
    status: 'previsto',
    descricao: 'Entrega registrada',
    referencia: 'E-1',
    data_prevista: null,
    data_realizada: null,
    valor_centavos: null,
  };
  type Who = { sub: string; tenantId: string; empresaId?: string; role: string };
  const req = (
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    who?: Who,
    payload?: object,
  ) =>
    app.inject({
      method,
      url,
      ...(who ? { headers: { authorization: 'Bearer ' + app.jwt.sign(who) } } : {}),
      ...(payload ? { payload } : {}),
    });
  const ctxt = { tenantId: a, empresaId: ea, userId: ua, role: 'admin' };
  beforeAll(async () => {
    pool = new Pool({ connectionString: cs! });
    setup = new Pool({ connectionString: adminCs! });
    app = buildApp({ jwtSecret: 'test-secret', logger: false, pool });
    await app.ready();
    for (const t of [a, b])
      await setup.query('INSERT INTO tenants (id,nome,slug) VALUES ($1,$2,$3)', [
        t,
        'Execução',
        'exec-' + t,
      ]);
    for (const [u, t, r] of [
      [ua, a, 'admin'],
      [ub, b, 'admin'],
      [aluno, a, 'aluno'],
    ])
      await setup.query(
        "INSERT INTO usuarios (id,tenant_id,email,nome,papel,email_verificado_em,onboarding_concluido) VALUES ($1,$2,$3,'Teste',$4,now(),true)",
        [u, t, u + '@example.test', r],
      );
    for (const [e, t] of [
      [ea, a],
      [ea2, a],
      [eb, b],
    ])
      await setup.query(
        'INSERT INTO empresas (id,tenant_id,cnpj,razao_social) VALUES ($1,$2,$3,$4)',
        [e, t, String(Math.floor(Math.random() * 1e14)).padStart(14, '0'), 'Empresa ' + e],
      );
    for (const [o, t, e, u] of [
      [oa, a, ea, ua],
      [oa2, a, ea2, ua],
      [ob, b, eb, ub],
    ]) {
      const edital = (
        await setup.query(
          "INSERT INTO editais (tenant_id,fonte,id_externo,titulo,hash_conteudo) VALUES ($1,'fixture',$2,$2,$2) RETURNING id",
          [t, o],
        )
      ).rows[0].id;
      await setup.query(
        "INSERT INTO oportunidades_salvas (id,tenant_id,empresa_id,usuario_id,edital_id,status) VALUES ($1,$2,$3,$4,$5,'ganha')",
        [o, t, e, u, edital],
      );
    }
    for (const [i, t, e, o] of [
      [ia, a, ea, oa],
      [iaB, a, ea, oa],
      [ia2, a, ea2, oa2],
      [ib, b, eb, ob],
    ])
      await setup.query(
        "INSERT INTO instrumentos_contratuais (id,tenant_id,empresa_id,oportunidade_id,edital_titulo,tipo,numero,objeto,status) VALUES ($1,$2,$3,$4,'Edital','contrato',$1::uuid::text,'Objeto','vigente')",
        [i, t, e, o],
      );
    ({ hoje, ontem, amanha } = (
      await setup.query(
        "SELECT d::text AS hoje,(d-1)::text AS ontem,(d+1)::text AS amanha FROM (SELECT timezone('America/Sao_Paulo',now())::date d) q",
      )
    ).rows[0]);
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
    await setup.end();
  });
  it('escopo explícito, leitura privada, ausência de registros inventados', async () => {
    expect((await req('GET', path())).statusCode).toBe(401);
    expect((await req('GET', path(), ALUNO)).statusCode).toBe(403);
    expect((await req('GET', path(), { sub: ua, tenantId: a, role: 'admin' })).statusCode).toBe(
      403,
    );
    expect((await req('GET', path(ia2), A)).statusCode).toBe(404);
    expect((await req('GET', path(ib), A)).statusCode).toBe(404);
    expect((await req('POST', path(ia2), A, input)).statusCode).toBe(404);
    expect((await req('GET', path() + '?empresa_id=' + ea2, A)).statusCode).toBe(400);
    const r = await req('GET', path(), A);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.headers['cache-control']).toBe('private, no-store');
    expect(r.json()).toMatchObject({
      instrumento: { id: ia },
      data: [],
      totais: { total: 0, recebido_centavos: '0' },
      hoje,
    });
  });
  it('valida status, datas, referência e dinheiro sem modificar instrumento ou oportunidade', async () => {
    for (const invalid of [
      { ...input, status: 'realizado' },
      { ...input, data_realizada: hoje },
      { ...input, status: 'realizado', data_realizada: amanha },
      {
        ...input,
        tipo: 'recebimento',
        status: 'realizado',
        data_realizada: hoje,
        valor_centavos: 0,
      },
      {
        ...input,
        tipo: 'recebimento',
        status: 'realizado',
        data_realizada: hoje,
        valor_centavos: 100,
        referencia: null,
      },
      { ...input, valor_centavos: 1.2 },
      { ...input, empresa_id: ea2 },
      { ...input, descricao: ' ' },
      { ...input, data_prevista: '2026-02-30' },
    ])
      expect((await req('POST', path(), A, invalid)).statusCode).toBe(400);
    const created = await req('POST', path(), A, { ...input, data_prevista: ontem });
    expect(created.statusCode, created.body).toBe(201);
    id = created.json().id;
    expect(created.json()).toMatchObject({ versao: 1, status: 'previsto', data_prevista: ontem });
    expect((await req('POST', path(), A, { ...input, referencia: ' e-1 ' })).statusCode).toBe(409);
    const r = await req('POST', path(), A, {
      ...input,
      tipo: 'recebimento',
      status: 'realizado',
      data_realizada: hoje,
      valor_centavos: 999999999999,
      referencia: 'REC-1',
    });
    expect(r.statusCode, r.body).toBe(201);
    rid = r.json().id;
    const m = await req('POST', path(), A, {
      ...input,
      tipo: 'medicao',
      status: 'realizado',
      data_realizada: hoje,
      valor_centavos: 500,
      referencia: 'M-1',
    });
    expect(m.statusCode, m.body).toBe(201);
    for (const status of ['previsto', 'cancelado']) {
      const r = await req('POST', path(), A, {
        ...input,
        tipo: 'recebimento',
        status,
        valor_centavos: 100,
        referencia: status,
        data_prevista: hoje,
      });
      expect(r.statusCode, r.body).toBe(201);
    }
    const x = await req('GET', path(), A);
    expect(x.json().totais).toMatchObject({
      total: 5,
      previstos: 2,
      realizados: 2,
      cancelados: 1,
      atrasados: 1,
      proximos: 1,
      recebimentos: 1,
      recebido_centavos: '999999999999',
    });
    expect(
      (await setup.query('SELECT status,versao FROM instrumentos_contratuais WHERE id=$1', [ia]))
        .rows[0],
    ).toEqual({ status: 'vigente', versao: 1 });
    expect(
      (await setup.query('SELECT status FROM oportunidades_salvas WHERE id=$1', [oa])).rows[0]
        .status,
    ).toBe('ganha');
    expect(
      (
        await setup.query(
          "SELECT count(*)::int AS n FROM auditoria WHERE recurso_id=$1 AND acao='execucao.created'",
          [id],
        )
      ).rows[0].n,
    ).toBe(1);
  });
  it('impede referências cruzadas no banco e no Core, inclusive dentro do tenant', async () => {
    for (const [inst, who] of [
      [ia2, A2],
      [ib, B],
    ] as const) {
      expect(
        (await req('POST', path(inst), who, { ...input, descricao: 'Segredo ' + inst })).statusCode,
      ).toBe(201);
    }
    expect((await req('GET', path(), A)).body).not.toContain('Segredo');
    for (const who of [A2, B])
      expect((await req('PATCH', path() + '/' + id, who, { ...input, versao: 1 })).statusCode).toBe(
        404,
      );
    expect((await req('PATCH', path(iaB) + '/' + id, A, { ...input, versao: 1 })).statusCode).toBe(
      404,
    );
    const direct = await withTenant(pool, ctxt, (c) =>
      c.query('SELECT DISTINCT instrumento_id,empresa_id FROM registros_execucao_contratual'),
    );
    expect(direct.rows).toEqual([{ instrumento_id: ia, empresa_id: ea }]);
    for (const inst of [ia2, ib])
      await expect(
        withTenant(pool, ctxt, (c) =>
          c.query(
            "INSERT INTO registros_execucao_contratual (tenant_id,empresa_id,instrumento_id,tipo,status,descricao) VALUES ($1,$2,$3,'entrega','previsto','Invasão')",
            [a, ea, inst],
          ),
        ),
      ).rejects.toMatchObject({ code: '42501' });
    await expect(
      withTenant(pool, ctxt, (c) =>
        c.query('UPDATE registros_execucao_contratual SET instrumento_id=$1 WHERE id=$2', [
          iaB,
          id,
        ]),
      ),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      withTenant(pool, ctxt, (c) =>
        c.query('DELETE FROM registros_execucao_contratual WHERE id=$1', [id]),
      ),
    ).rejects.toMatchObject({ code: '42501' });
    expect((await req('DELETE', path() + '/' + id, A)).statusCode).toBe(404);
  });
  it('controle de concorrência, conflito de referência, e cancelamento retira valor da soma', async () => {
    const edits = await Promise.all([
      req('PATCH', path() + '/' + id, A, {
        ...input,
        status: 'realizado',
        data_realizada: hoje,
        versao: 1,
      }),
      req('PATCH', path() + '/' + id, A, { ...input, status: 'cancelado', versao: 1 }),
    ]);
    expect(edits.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect((await req('PATCH', path() + '/' + id, A, { ...input, versao: 1 })).statusCode).toBe(
      409,
    );
    expect(
      (
        await req('PATCH', path() + '/' + rid, A, {
          ...input,
          tipo: 'recebimento',
          referencia: 'previsto',
          versao: 1,
        })
      ).statusCode,
    ).toBe(409);
    expect(
      (
        await req('PATCH', path() + '/' + rid, A, {
          ...input,
          tipo: 'recebimento',
          referencia: 'REC-1',
          status: 'cancelado',
          valor_centavos: 999999999999,
          versao: 1,
        })
      ).statusCode,
    ).toBe(200);
    expect((await req('GET', path(), A)).json().totais).toMatchObject({
      recebimentos: 0,
      recebido_centavos: '0',
    });
    expect(
      (
        await setup.query(
          "SELECT count(*)::int AS n FROM auditoria WHERE recurso_id=$1 AND acao='execucao.updated'",
          [id],
        )
      ).rows[0].n,
    ).toBe(1);
  });
  it('pagina de forma estável, mantém indicadores fora do filtro e soma centavos sem arredondar', async () => {
    await setup.query(
      `INSERT INTO registros_execucao_contratual (tenant_id,empresa_id,instrumento_id,tipo,status,descricao,referencia,valor_centavos,data_realizada)
      SELECT $1,$2,$3,'recebimento','realizado','Recebimento adicional','REC-extra-'||g,999999999999,$4::date FROM generate_series(1,27) g`,
      [a, ea, ia, hoje],
    );
    const r = (await req('GET', path(), A)).json();
    expect(r.totais).toMatchObject({
      total: 32,
      recebimentos: 27,
      recebido_centavos: '26999999999973',
    });
    expect(r.data).toHaveLength(25);
    const next = (await req('GET', path() + '?pagina=999', A)).json();
    expect(next.filtro.pagina).toBe(2);
    expect(next.data).toHaveLength(7);
    expect(
      next.data.some((i: { id: string }) => r.data.some((j: { id: string }) => i.id === j.id)),
    ).toBe(false);
    const f = (await req('GET', path() + '?tipo=recebimento&status=realizado', A)).json();
    expect(f.filtro.total).toBe(27);
    expect(f.totais).toEqual(r.totais);
  });
  it('preserva registros de execução após a oportunidade ser removida', async () => {
    expect((await req('DELETE', '/opportunities/' + oa, A)).statusCode).toBe(204);
    expect((await req('GET', path(), A)).json().totais.total).toBe(32);
    expect(
      (await setup.query('SELECT oportunidade_id FROM instrumentos_contratuais WHERE id=$1', [ia]))
        .rows[0].oportunidade_id,
    ).toBeNull();
  });
});
