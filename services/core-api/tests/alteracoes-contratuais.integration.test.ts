import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/server.js';
import { withTenant } from '../src/db.js';
const cs = process.env.TEST_DATABASE_URL,
  adminCs = process.env.TEST_ADMIN_DATABASE_URL;
describe.skipIf(!cs || !adminCs)('Alterações contratuais (PostgreSQL real)', () => {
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
  const ctxt = { tenantId: a, empresaId: ea, userId: ua, role: 'admin' };
  let hoje: string, ontem: string, amanha: string, id: string, formalizado: string;
  const path = (inst = ia) => '/opportunities/contratos/' + inst + '/alteracoes';
  const input = {
    tipo: 'aditivo',
    referencia: 'AD-1',
    descricao: 'Alteração informada',
    status: 'em_analise',
    data_prevista: null,
    data_formalizacao: null,
    fim_anterior: null,
    fim_novo: null,
    valor_anterior_centavos: 100000,
    valor_novo_centavos: 120000,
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
  beforeAll(async () => {
    pool = new Pool({ connectionString: cs! });
    setup = new Pool({ connectionString: adminCs! });
    app = buildApp({ jwtSecret: 'test-secret', logger: false, pool });
    await app.ready();
    for (const t of [a, b])
      await setup.query('INSERT INTO tenants (id,nome,slug) VALUES ($1,$2,$3)', [
        t,
        'Alterações',
        'alt-' + t,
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
        "INSERT INTO instrumentos_contratuais (id,tenant_id,empresa_id,oportunidade_id,edital_titulo,tipo,numero,objeto,status,valor_centavos,fim) VALUES ($1,$2,$3,$4,'Edital','contrato',$1::uuid::text,'Objeto','vigente',100000,'2027-12-31')",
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
  it('exige sessão e empresa, retorna vazio sem inferir alterações', async () => {
    expect((await req('GET', path())).statusCode).toBe(401);
    expect((await req('GET', path(), ALUNO)).statusCode).toBe(403);
    expect((await req('GET', path(), { sub: ua, tenantId: a, role: 'admin' })).statusCode).toBe(
      403,
    );
    expect((await req('GET', path(ia2), A)).statusCode).toBe(404);
    expect((await req('GET', path(ib), A)).statusCode).toBe(404);
    expect((await req('POST', path(ia2), A, input)).statusCode).toBe(404);
    const r = await req('GET', path(), A);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.headers['cache-control']).toBe('private, no-store');
    expect(r.json()).toMatchObject({
      instrumento: { id: ia, valor_centavos: 100000 },
      totais: { total: 0 },
      data: [],
    });
  });
  it('valida pares de termos, datas, valores, referência e não converte o instrumento', async () => {
    for (const bad of [
      { ...input, fim_novo: hoje },
      { ...input, valor_novo_centavos: null },
      { ...input, valor_novo_centavos: 1.2 },
      { ...input, tipo: 'prorrogacao' },
      { ...input, tipo: 'prorrogacao', fim_anterior: hoje, fim_novo: ontem },
      { ...input, status: 'formalizado' },
      { ...input, status: 'formalizado', data_formalizacao: amanha },
      { ...input, data_formalizacao: hoje },
      { ...input, status: 'cancelado' },
      { ...input, empresa_id: ea2 },
      { ...input, referencia: ' ' },
      { ...input, fim_anterior: '2026-02-30', fim_novo: hoje },
    ])
      expect((await req('POST', path(), A, bad)).statusCode).toBe(400);
    const r = await req('POST', path(), A, { ...input, data_prevista: ontem });
    expect(r.statusCode, r.body).toBe(201);
    id = r.json().id;
    expect(r.json()).toMatchObject({
      referencia: 'AD-1',
      status: 'em_analise',
      versao: 1,
      valor_novo_centavos: 120000,
    });
    expect((await req('POST', path(), A, { ...input, referencia: ' ad-1 ' })).statusCode).toBe(409);
    const x = await req('POST', path(), A, {
      ...input,
      tipo: 'prorrogacao',
      referencia: 'PRO-1',
      status: 'formalizado',
      data_formalizacao: hoje,
      fim_anterior: ontem,
      fim_novo: amanha,
    });
    expect(x.statusCode, x.body).toBe(201);
    formalizado = x.json().id;
    expect((await req('GET', path(), A)).json().totais).toMatchObject({
      total: 2,
      em_analise: 1,
      formalizados: 1,
      atrasados: 1,
    });
    expect(
      (
        await setup.query(
          'SELECT status,versao,valor_centavos::float8 AS valor,fim::text AS fim FROM instrumentos_contratuais WHERE id=$1',
          [ia],
        )
      ).rows[0],
    ).toEqual({ status: 'vigente', versao: 1, valor: 100000, fim: '2027-12-31' });
    expect(
      (
        await setup.query(
          'SELECT count(*)::int AS n FROM registros_execucao_contratual WHERE instrumento_id=$1',
          [ia],
        )
      ).rows[0].n,
    ).toBe(0);
  });
  it('isola dois tenants e empresas do mesmo tenant, inclusive pelo banco e parent ID', async () => {
    for (const [inst, who] of [
      [ia2, A2],
      [ib, B],
    ] as const)
      expect(
        (await req('POST', path(inst), who, { ...input, descricao: 'Segredo ' + inst })).statusCode,
      ).toBe(201);
    expect((await req('GET', path(), A)).body).not.toContain('Segredo');
    for (const who of [A2, B]) {
      expect((await req('PATCH', path() + '/' + id, who, { ...input, versao: 1 })).statusCode).toBe(
        404,
      );
      expect(
        (await req('POST', path() + '/' + id + '/cancelar', who, { versao: 1, motivo: 'X' }))
          .statusCode,
      ).toBe(404);
    }
    expect((await req('PATCH', path(iaB) + '/' + id, A, { ...input, versao: 1 })).statusCode).toBe(
      404,
    );
    expect(
      (
        await withTenant(pool, { tenantId: a, userId: ua, role: 'admin' }, (c) =>
          c.query('SELECT id FROM alteracoes_contratuais'),
        )
      ).rows,
    ).toEqual([]);
    expect(
      (
        await withTenant(pool, ctxt, (c) =>
          c.query('SELECT DISTINCT instrumento_id,empresa_id FROM alteracoes_contratuais'),
        )
      ).rows,
    ).toEqual([{ instrumento_id: ia, empresa_id: ea }]);
    for (const inst of [ia2, ib])
      await expect(
        withTenant(pool, ctxt, (c) =>
          c.query(
            "INSERT INTO alteracoes_contratuais (tenant_id,empresa_id,instrumento_id,tipo,referencia,descricao) VALUES ($1,$2,$3,'aditivo','X','X')",
            [a, ea, inst],
          ),
        ),
      ).rejects.toMatchObject({ code: '42501' });
    await expect(
      withTenant(pool, ctxt, (c) =>
        c.query('UPDATE alteracoes_contratuais SET instrumento_id=$1 WHERE id=$2', [iaB, id]),
      ),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      withTenant(pool, ctxt, (c) =>
        c.query('DELETE FROM alteracoes_contratuais WHERE id=$1', [id]),
      ),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      withTenant(pool, ctxt, (c) =>
        c.query(
          "INSERT INTO alteracoes_contratuais (tenant_id,empresa_id,instrumento_id,tipo,referencia,descricao,versao) VALUES ($1,$2,$3,'aditivo','FORJADO','X',8)",
          [a, ea, ia],
        ),
      ),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      withTenant(pool, ctxt, (c) =>
        c.query(
          "INSERT INTO alteracoes_contratuais (tenant_id,empresa_id,instrumento_id,tipo,referencia,descricao,status,data_formalizacao) VALUES ($1,$2,$3,'aditivo','FUTURO','X','formalizado',$4)",
          [a, ea, ia, amanha],
        ),
      ),
    ).rejects.toMatchObject({ code: '23514' });
    expect((await req('DELETE', path() + '/' + id, A)).statusCode).toBe(404);
  });
  it('protege a formalização com versão concorrente e impede edição de documento formalizado', async () => {
    const payload = { ...input, status: 'formalizado', data_formalizacao: hoje, versao: 1 };
    const edits = await Promise.all([
      req('PATCH', path() + '/' + id, A, payload),
      req('PATCH', path() + '/' + id, A, { ...payload, descricao: 'Outra formalização' }),
    ]);
    expect(edits.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    const locked = await req('PATCH', path() + '/' + id, A, { ...payload, versao: 2 });
    expect(locked.statusCode).toBe(409);
    expect(locked.json().error).toBe('alteracao_encerrada');
    await expect(
      withTenant(pool, ctxt, (c) =>
        c.query(
          "UPDATE alteracoes_contratuais SET descricao='Invasão',versao=versao+1,updated_at=now() WHERE id=$1",
          [formalizado],
        ),
      ),
    ).rejects.toMatchObject({ code: '23514' });
    expect(
      (
        await setup.query(
          "SELECT count(*)::int AS n FROM auditoria WHERE recurso_id=$1 AND acao='alteracao_contratual.updated'",
          [id],
        )
      ).rows[0].n,
    ).toBe(1);
  });
  it('cancela preservando valores, termos e data histórica; exige motivo e não permite reabertura', async () => {
    expect(
      (await req('POST', path() + '/' + formalizado + '/cancelar', A, { versao: 1, motivo: ' ' }))
        .statusCode,
    ).toBe(400);
    await expect(
      withTenant(pool, ctxt, (c) =>
        c.query(
          "UPDATE alteracoes_contratuais SET status='cancelado',motivo_cancelamento='Correcao',cancelado_em=now(),valor_novo_centavos=1,versao=versao+1,updated_at=now() WHERE id=$1",
          [formalizado],
        ),
      ),
    ).rejects.toMatchObject({ code: '23514' });
    const r = await req('POST', path() + '/' + formalizado + '/cancelar', A, {
      versao: 1,
      motivo: 'Correção documental',
    });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toMatchObject({
      status: 'cancelado',
      versao: 2,
      data_formalizacao: hoje,
      fim_anterior: ontem,
      fim_novo: amanha,
      valor_novo_centavos: 120000,
      motivo_cancelamento: 'Correção documental',
    });
    expect(
      (
        await req('POST', path() + '/' + formalizado + '/cancelar', A, {
          versao: 2,
          motivo: 'Outro',
        })
      ).statusCode,
    ).toBe(409);
    expect((await req('POST', path(), A, { ...input, referencia: 'PRO-1' })).statusCode).toBe(409);
    expect(
      (await req('PATCH', path() + '/' + formalizado, A, { ...input, versao: 2 })).statusCode,
    ).toBe(409);
    expect(
      (
        await setup.query(
          "SELECT count(*)::int AS n FROM auditoria WHERE recurso_id=$1 AND acao='alteracao_contratual.cancelled'",
          [formalizado],
        )
      ).rows[0].n,
    ).toBe(1);
  });
  it('paginação, filtros, alertas e preservação quando oportunidade removida', async () => {
    await setup.query(
      `INSERT INTO alteracoes_contratuais (tenant_id,empresa_id,instrumento_id,tipo,referencia,descricao,status,data_prevista)
      SELECT $1,$2,$3,'renovacao','REN-'||g,'Renovação registrada','em_analise',CASE WHEN g=1 THEN $4::date ELSE NULL END FROM generate_series(1,26) g`,
      [a, ea, ia, hoje],
    );
    const r = (await req('GET', path(), A)).json();
    expect(r.totais).toMatchObject({
      total: 28,
      em_analise: 26,
      formalizados: 1,
      cancelados: 1,
      proximos: 1,
      sem_data: 25,
    });
    expect(r.data).toHaveLength(25);
    const next = (await req('GET', path() + '?pagina=999', A)).json();
    expect(next.filtro.pagina).toBe(2);
    expect(next.data).toHaveLength(3);
    expect(
      next.data.some((i: { id: string }) => r.data.some((j: { id: string }) => i.id === j.id)),
    ).toBe(false);
    const f = (await req('GET', path() + '?tipo=renovacao&status=em_analise', A)).json();
    expect(f.filtro.total).toBe(26);
    expect(f.totais).toEqual(r.totais);
    expect((await req('GET', path() + '?empresa_id=' + ea2, A)).statusCode).toBe(400);
    expect((await req('DELETE', '/opportunities/' + oa, A)).statusCode).toBe(204);
    expect((await req('GET', path(), A)).json().totais.total).toBe(28);
    expect(
      (await setup.query('SELECT oportunidade_id FROM instrumentos_contratuais WHERE id=$1', [ia]))
        .rows[0].oportunidade_id,
    ).toBeNull();
  });
});
