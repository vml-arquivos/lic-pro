import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/server.js';
import { withTenant } from '../src/db.js';

const cs = process.env.TEST_DATABASE_URL,
  adminCs = process.env.TEST_ADMIN_DATABASE_URL;
const suite = describe.skipIf(!cs || !adminCs);
suite('Instrumentos contratuais (PostgreSQL real)', () => {
  let pool!: Pool, setup!: Pool, app!: ReturnType<typeof buildApp>;
  const a = randomUUID(),
    b = randomUUID(),
    ea = randomUUID(),
    ea2 = randomUUID(),
    eb = randomUUID(),
    ua = randomUUID(),
    ub = randomUUID(),
    aluno = randomUUID();
  const oa = randomUUID(),
    opendente = randomUUID(),
    oa2 = randomUUID(),
    ob = randomUUID();
  const A = { sub: ua, tenantId: a, empresaId: ea, role: 'admin' };
  const A2 = { ...A, empresaId: ea2 };
  const B = { sub: ub, tenantId: b, empresaId: eb, role: 'admin' };
  const ALUNO = { ...A, sub: aluno, role: 'aluno' };
  type Who = { sub: string; tenantId: string; empresaId?: string; role: string };
  const path = '/opportunities/contratos';
  const create = (id: string) => `/opportunities/${id}/contratos`;
  const input = {
    tipo: 'contrato',
    numero: '01/2026',
    objeto: 'Objeto registrado',
    status: 'vigente',
    inicio: null,
    fim: null,
    valor_centavos: 123456,
    observacoes: 'Registro privado',
  };
  const req = (
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    who?: Who,
    payload?: object,
  ) =>
    app.inject({
      method,
      url,
      ...(who ? { headers: { authorization: `Bearer ${app.jwt.sign(who)}` } } : {}),
      ...(payload ? { payload } : {}),
    });
  let id: string, hoje: string;
  beforeAll(async () => {
    pool = new Pool({ connectionString: cs! });
    setup = new Pool({ connectionString: adminCs! });
    app = buildApp({ jwtSecret: 'test-secret', logger: false, pool });
    await app.ready();
    for (const t of [a, b])
      await setup.query('INSERT INTO tenants (id,nome,slug) VALUES ($1,$2,$3)', [
        t,
        'Instrumentos',
        'inst-' + t,
      ]);
    for (const [u, t, role] of [
      [ua, a, 'admin'],
      [ub, b, 'admin'],
      [aluno, a, 'aluno'],
    ])
      await setup.query(
        `INSERT INTO usuarios (id,tenant_id,email,nome,papel,email_verificado_em,onboarding_concluido) VALUES ($1,$2,$3,'Teste',$4,now(),true)`,
        [u, t, u + '@example.test', role],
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
    for (const [o, t, e, u, status, titulo] of [
      [oa, a, ea, ua, 'ganha', 'Edital A'],
      [opendente, a, ea, ua, 'proposta', 'Edital sem vitória'],
      [oa2, a, ea2, ua, 'ganha', 'Segredo A2'],
      [ob, b, eb, ub, 'ganha', 'Segredo B'],
    ]) {
      const edital = (
        await setup.query(
          `INSERT INTO editais (tenant_id,fonte,id_externo,titulo,hash_conteudo,orgao) VALUES ($1,'fixture',$2,$3,$2,'Órgão teste') RETURNING id`,
          [t, o, titulo],
        )
      ).rows[0].id;
      await setup.query(
        `INSERT INTO oportunidades_salvas (id,tenant_id,empresa_id,usuario_id,edital_id,status) VALUES ($1,$2,$3,$4,$5,$6)`,
        [o, t, e, u, edital, status],
      );
    }
    hoje = (await setup.query("SELECT timezone('America/Sao_Paulo',now())::date::text AS hoje"))
      .rows[0].hoje;
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
    await setup.end();
  });

  it('não cria contratos automaticamente e exige autenticação, perfil e empresa', async () => {
    expect((await req('GET', path)).statusCode).toBe(401);
    expect((await req('GET', path, ALUNO)).statusCode).toBe(403);
    expect((await req('GET', path, { sub: ua, tenantId: a, role: 'admin' })).statusCode).toBe(403);
    const empty = await req('GET', path, A);
    expect(empty.statusCode, empty.body).toBe(200);
    expect(empty.headers['cache-control']).toBe('private, no-store');
    expect(empty.json().totais.total).toBe(0);
    expect(empty.json().data).toEqual([]);
    expect((await req('POST', create(opendente), A, input)).statusCode).toBe(409);
    expect((await req('POST', create(oa2), A, input)).statusCode).toBe(404);
    expect((await req('POST', create(ob), A, input)).statusCode).toBe(404);
  });

  it('registra explicitamente, mantém a oportunidade e rejeita duplicatas/valores inválidos', async () => {
    const r = await req('POST', create(oa), A, input);
    expect(r.statusCode, r.body).toBe(201);
    id = r.json().id;
    expect(r.json()).toMatchObject({
      oportunidade_id: oa,
      edital_titulo: 'Edital A',
      orgao: 'Órgão teste',
      valor_centavos: 123456,
      versao: 1,
    });
    expect((await req('POST', create(oa), A, { ...input, numero: ' 01/2026 ' })).statusCode).toBe(
      409,
    );
    expect(
      (
        await req('POST', create(oa), A, {
          ...input,
          numero: '2',
          inicio: '2026-02-01',
          fim: '2026-01-01',
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (await req('POST', create(oa), A, { ...input, numero: '2', valor_centavos: 1.5 })).statusCode,
    ).toBe(400);
    expect(
      (await req('POST', create(oa), A, { ...input, numero: '2', empresa_id: ea2 })).statusCode,
    ).toBe(400);
    const o = await req('GET', `/opportunities/${oa}`, A);
    expect(o.json().oportunidade.status).toBe('ganha');
    expect(
      (
        await setup.query(
          "SELECT count(*)::int AS n FROM auditoria WHERE recurso_id=$1 AND acao='instrumento.created'",
          [id],
        )
      ).rows[0].n,
    ).toBe(1);
  });

  it('usa versão otimista, permite atualização registrada e não permite edição cruzada', async () => {
    const edited = { ...input, status: 'vigente', fim: hoje, versao: 1 };
    const r = await req('PATCH', path + '/' + id, A, edited);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toMatchObject({ versao: 2, fim: hoje });
    expect((await req('PATCH', path + '/' + id, A, edited)).statusCode).toBe(409);
    expect((await req('PATCH', path + '/' + id, A2, { ...edited, versao: 2 })).statusCode).toBe(
      404,
    );
    expect((await req('PATCH', path + '/' + id, B, { ...edited, versao: 2 })).statusCode).toBe(404);
    expect(
      (await req('PATCH', path + '/' + id, A, { ...edited, versao: 2, oportunidade_id: oa2 }))
        .statusCode,
    ).toBe(400);
    expect((await req('DELETE', path + '/' + id, A)).statusCode).toBe(404);
  });

  it('isola empresas inclusive no mesmo tenant no Core e no banco', async () => {
    expect(
      (await req('POST', create(oa2), A2, { ...input, numero: 'Segredo A2' })).statusCode,
    ).toBe(201);
    expect((await req('POST', create(ob), B, { ...input, numero: 'Segredo B' })).statusCode).toBe(
      201,
    );
    const r = await req('GET', path, A);
    expect(r.json().totais).toMatchObject({
      total: 1,
      vigente: 1,
      vencendo: 1,
      sem_fim: 0,
      vencidos: 0,
    });
    expect(r.body).not.toContain('Segredo');
    expect((await req('GET', path + '?oportunidade_id=' + oa2, A)).json().data).toEqual([]);
    expect((await req('GET', path + '?empresa_id=' + eb, A)).statusCode).toBe(400);
    const context = { tenantId: a, userId: ua, empresaId: ea, role: 'admin' };
    const direct = await withTenant(pool, context, (c) =>
      c.query('SELECT id,empresa_id FROM instrumentos_contratuais'),
    );
    expect(direct.rows).toEqual([{ id, empresa_id: ea }]);
    await expect(
      withTenant(pool, context, (c) =>
        c.query(
          "INSERT INTO instrumentos_contratuais (tenant_id,empresa_id,oportunidade_id,edital_titulo,tipo,numero,objeto) VALUES ($1,$2,$3,'Invasão','contrato','X','X')",
          [a, ea, oa2],
        ),
      ),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      withTenant(pool, context, (c) =>
        c.query('UPDATE instrumentos_contratuais SET empresa_id=$1 WHERE id=$2', [ea2, id]),
      ),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      withTenant(pool, context, (c) =>
        c.query('DELETE FROM instrumentos_contratuais WHERE id=$1', [id]),
      ),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('pagina e filtra sem distorcer indicadores, trata datas civis e falta de data', async () => {
    await setup.query(
      `INSERT INTO instrumentos_contratuais (tenant_id,empresa_id,oportunidade_id,edital_titulo,tipo,numero,objeto,status,fim)
      SELECT $1,$2,$3,'Edital A','ata','ATA-'||g,'Objeto',
        CASE WHEN g=1 OR g=2 THEN 'vigente' ELSE 'formalizacao' END,
        CASE WHEN g=1 THEN timezone('America/Sao_Paulo',now())::date-1 ELSE NULL END
      FROM generate_series(1,26) g`,
      [a, ea, oa],
    );
    const r = (await req('GET', path, A)).json();
    expect(r.totais).toMatchObject({
      total: 27,
      formalizacao: 24,
      vigente: 3,
      vencidos: 1,
      vencendo: 1,
      sem_fim: 1,
    });
    expect(r.data).toHaveLength(25);
    const next = (await req('GET', path + '?pagina=2', A)).json();
    expect(next.data).toHaveLength(2);
    expect(
      next.data.some((i: { id: string }) => r.data.some((j: { id: string }) => i.id === j.id)),
    ).toBe(false);
    const f = (await req('GET', path + '?tipo=ata&status=formalizacao', A)).json();
    expect(f.filtro.total).toBe(24);
    expect(f.totais.total).toBe(27);
    expect((await req('GET', path + '?pagina=999', A)).json().filtro.pagina).toBe(2);
  });

  it('preserva o registro mesmo após remover a oportunidade pelo fluxo legado', async () => {
    const removed = await req('DELETE', `/opportunities/${oa}`, A);
    expect(removed.statusCode, removed.body).toBe(204);
    expect((await req('GET', `/opportunities/${oa}`, A)).statusCode).toBe(404);
    const rows = await setup.query(
      'SELECT oportunidade_id,edital_titulo,empresa_id FROM instrumentos_contratuais WHERE id=$1',
      [id],
    );
    expect(rows.rows[0]).toEqual({
      oportunidade_id: null,
      edital_titulo: 'Edital A',
      empresa_id: ea,
    });
    const updated = await req('PATCH', path + '/' + id, A, {
      ...input,
      versao: 2,
      status: 'encerrado',
    });
    expect(updated.statusCode, updated.body).toBe(200);
    expect(updated.json()).toMatchObject({ oportunidade_id: null, status: 'encerrado', versao: 3 });
  });

  it('aceita só uma de duas edições concorrentes com a mesma versão', async () => {
    const b = (await req('GET', path, B)).json().data[0];
    const [r1, r2] = await Promise.all([
      req('PATCH', path + '/' + b.id, B, {
        ...input,
        numero: b.numero,
        versao: b.versao,
        status: 'encerrado',
      }),
      req('PATCH', path + '/' + b.id, B, {
        ...input,
        numero: b.numero,
        versao: b.versao,
        status: 'cancelado',
      }),
    ]);
    expect([r1.statusCode, r2.statusCode].sort()).toEqual([200, 409]);
    const final = (await req('GET', path, B)).json().data[0];
    expect(final.versao).toBe(b.versao + 1);
    expect(['encerrado', 'cancelado']).toContain(final.status);
    expect(
      (
        await setup.query(
          "SELECT count(*)::int AS n FROM auditoria WHERE recurso_id=$1 AND acao='instrumento.updated'",
          [b.id],
        )
      ).rows[0].n,
    ).toBe(1);
  });
});
