import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/server.js';

const db = process.env.TEST_DATABASE_URL;
const adminDb = process.env.TEST_ADMIN_DATABASE_URL;
describe.skipIf(!db || !adminDb)('Prontidão prévia da oportunidade (PostgreSQL real)', () => {
  let pool: Pool, setup: Pool, app: ReturnType<typeof buildApp>;
  const ta = randomUUID(),
    tb = randomUUID(),
    plataforma = randomUUID();
  const ca = randomUUID(),
    ca2 = randomUUID(),
    cb = randomUUID();
  const ua = randomUUID(),
    ua2 = randomUUID(),
    ub = randomUUID(),
    aluno = randomUUID();
  const A = { sub: ua, tenantId: ta, empresaId: ca, role: 'admin' };
  const A2 = { sub: ua2, tenantId: ta, empresaId: ca2, role: 'operador' };
  const B = { sub: ub, tenantId: tb, empresaId: cb, role: 'admin' };
  let edital = '',
    opA = '',
    opA2 = '',
    opB = '';

  const get = (
    id: string,
    who: { sub: string; tenantId: string; empresaId?: string; role: string } | null = A,
  ) =>
    app.inject({
      method: 'GET',
      url: `/opportunities/${id}/prontidao`,
      ...(who ? { headers: { authorization: `Bearer ${app.jwt.sign(who)}` } } : {}),
    });

  async function doc(who: typeof A, tipo: string, nome: string, dias: number | null) {
    await setup.query(
      `INSERT INTO empresa_documentos(tenant_id,empresa_id,tipo,nome,valido_ate)
       VALUES($1,$2,$3,$4,timezone('America/Sao_Paulo',now())::date+$5::int)`,
      [who.tenantId, who.empresaId, tipo, nome, dias],
    );
  }
  async function oportunidade(who: typeof A) {
    const id = randomUUID();
    await setup.query(
      'INSERT INTO oportunidades_salvas(id,tenant_id,empresa_id,usuario_id,edital_id) VALUES($1,$2,$3,$4,$5)',
      [id, who.tenantId, who.empresaId, who.sub, edital],
    );
    return id;
  }
  beforeAll(async () => {
    setup = new Pool({ connectionString: adminDb! });
    pool = new Pool({ connectionString: db! });
    app = buildApp({ logger: false, pool, jwtSecret: 'test-secret' });
    await app.ready();
    for (const t of [ta, tb, plataforma])
      await setup.query('INSERT INTO tenants(id,nome,slug) VALUES($1,$2,$3)', [
        t,
        t,
        'prontidao-' + t,
      ]);
    await setup.query('INSERT INTO plataforma_tenants(id) VALUES($1)', [plataforma]);
    for (const [u, t, r] of [
      [ua, ta, 'admin'],
      [ua2, ta, 'operador'],
      [ub, tb, 'admin'],
      [aluno, ta, 'aluno'],
    ])
      await setup.query(
        'INSERT INTO usuarios(id,tenant_id,email,nome,papel,onboarding_concluido) VALUES($1,$2,$3,$4,$5,true)',
        [u, t, u + '@example.test', u, r],
      );
    for (const [i, c, t, segmento] of [
      [1, ca, ta, 'Equipamentos A'],
      [2, ca2, ta, 'SEGREDO A2'],
      [3, cb, tb, 'SEGREDO B'],
    ] as const)
      await setup.query(
        "INSERT INTO empresas(id,tenant_id,cnpj,razao_social,segmento,uf,porte) VALUES($1,$2,$3,$4,$5,'DF','micro')",
        [c, t, String(i).padStart(14, '0'), c, segmento],
      );
    for (const [t, c, u] of [
      [ta, ca, ua],
      [ta, ca2, ua],
      [ta, ca2, ua2],
      [tb, cb, ub],
    ])
      await setup.query(
        "INSERT INTO empresa_usuarios(tenant_id,empresa_id,usuario_id,papel) VALUES($1,$2,$3,'membro')",
        [t, c, u],
      );
    edital = randomUUID();
    await setup.query(
      `INSERT INTO editais(id,tenant_id,fonte,id_externo,titulo,hash_conteudo,modalidade,uf,data_encerramento_proposta,data_encerramento_propostas)
       VALUES($1,$2,'fixture',$3,'Edital de prontidão',$3,'Pregão','SP',now()+interval '60 days',now()+interval '60 days')`,
      [edital, plataforma, edital],
    );
    opA = await oportunidade(A);
    opA2 = await oportunidade(A2);
    opB = await oportunidade(B);
    await doc(A, 'certidao_fgts', 'FGTS sem data', null);
    await doc(A, 'certidao_fgts', 'FGTS com data', 61);
    await doc(A, 'certidao_federal', 'Federal vencida', -1);
    await doc(A, 'certidao_estadual', 'Estadual vence antes', 59);
    await doc(A, 'certidao_municipal', 'Municipal vence no dia', 60);
    await doc(A, 'atestado_capacidade', 'Atestado de outro objeto', 365);
    await doc(A2, 'certidao_fgts', 'SEGREDO documento A2', 365);
    await doc(B, 'certidao_fgts', 'SEGREDO documento B', 365);
  });
  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await setup?.end();
  });

  it('apresenta a prévia sem criar checklist ou alterar etapa, com datas da própria empresa', async () => {
    const r = await get(opA);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.headers['cache-control']).toContain('no-store');
    const result = r.json();
    expect(result).toMatchObject({
      estado: 'pronto',
      fonte: 'modelo_sugerido',
      modelo: 'Pregão eletrônico',
      prazo: { estado: 'futuro' },
      perfil: { segmento: 'Equipamentos A', uf_empresa: 'DF', uf_edital: 'SP', porte: 'micro' },
    });
    expect(result.total).toBeGreaterThan(0);
    expect(result.linhas.every((l: { concluido: unknown }) => l.concluido === null)).toBe(true);
    const linha = (t: string) =>
      result.linhas.find((l: { titulo: string }) => l.titulo.includes(t));
    expect(linha('FGTS')).toMatchObject({
      situacao: 'cobre_data_informada',
      documento: { nome: 'FGTS com data' },
      candidatos: 2,
    });
    expect(linha('federais').situacao).toBe('vencido');
    expect(linha('estadual').situacao).toBe('vence_antes');
    expect(linha('municipal').situacao).toBe('vence_no_dia');
    expect(linha('Atestado').situacao).toBe('conferencia_manual');
    expect(r.body).not.toContain('SEGREDO');
    const persisted = await setup.query(
      `SELECT o.status,(SELECT count(*)::int FROM checklists c WHERE c.oportunidade_id=o.id) AS listas,
      (SELECT count(*)::int FROM tarefas t WHERE t.oportunidade_id=o.id) AS tarefas
      FROM oportunidades_salvas o WHERE o.id=$1`,
      [opA],
    );
    expect(persisted.rows[0]).toMatchObject({ status: 'salva', listas: 0, tarefas: 0 });
  });

  it('usa checklist registrado, mantém marcações e não compara datas divergentes ou fontes inativas', async () => {
    const lista = randomUUID();
    await setup.query(
      "INSERT INTO checklists(id,tenant_id,empresa_id,oportunidade_id,titulo,tipo) VALUES($1,$2,$3,$4,'Checklist real','habilitacao')",
      [lista, ta, ca, opA],
    );
    const ids = [randomUUID(), randomUUID()];
    await setup.query(
      `INSERT INTO checklist_itens(id,tenant_id,empresa_id,checklist_id,titulo,obrigatorio,concluido)
        VALUES($1,$3,$4,$5,'Certidão federal',true,true),($2,$3,$4,$5,'FGTS',true,false)`,
      [...ids, ta, ca, lista],
    );
    await setup.query(
      "UPDATE editais SET data_encerramento_propostas=data_encerramento_proposta+interval '1 day' WHERE id=$1",
      [edital],
    );
    const r = await get(opA);
    expect(r.statusCode, r.body).toBe(200);
    const result = r.json();
    expect(result).toMatchObject({
      fonte: 'checklist_registrado',
      modelo: null,
      prazo: { estado: 'divergente', dia: null },
      total: 2,
      marcados: 1,
      obrigatorios_datas_cobrem: 0,
      obrigatorios_a_conferir: 2,
    });
    expect(result.linhas).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: ids[0], situacao: 'vencido', concluido: true }),
        expect.objectContaining({ id: ids[1], situacao: 'sem_referencia', concluido: false }),
      ]),
    );
    await setup.query('UPDATE editais SET data_encerramento_proposta=NULL WHERE id=$1', [edital]);
    expect((await get(opA)).json().prazo.estado).toBe('futuro');
    await setup.query("UPDATE editais SET situacao='Suspenso' WHERE id=$1", [edital]);
    expect((await get(opA)).json().prazo.estado).toBe('conferir_fonte');
    await setup.query("UPDATE oportunidades_salvas SET status='proposta' WHERE id=$1", [opA]);
    expect((await get(opA)).json()).toEqual({ estado: 'nao_aplicavel' });
    const flags = await setup.query(
      'SELECT id,concluido FROM checklist_itens WHERE checklist_id=$1',
      [lista],
    );
    expect(flags.rows).toEqual(
      expect.arrayContaining([
        { id: ids[0], concluido: true },
        { id: ids[1], concluido: false },
      ]),
    );
  });

  it('isola empresa ativa, tenant, vínculo revogado e papéis; não aceita empresa do parâmetro', async () => {
    expect((await get(opA2, A)).statusCode).toBe(404); // ua tem vínculo nas duas, mas sessão é da A.
    const query = await app.inject({
      method: 'GET',
      url: `/opportunities/${opA2}/prontidao?empresa_id=${ca2}`,
      headers: { authorization: `Bearer ${app.jwt.sign(A)}` },
    });
    expect(query.statusCode).toBe(400);
    expect((await get(opB, A)).statusCode).toBe(404);
    expect((await get(opA, B)).statusCode).toBe(404);
    const a2 = await get(opA2, A2);
    expect(a2.statusCode, a2.body).toBe(200);
    expect(a2.body).toContain('SEGREDO documento A2');
    expect(a2.body).not.toContain('FGTS com data');
    expect((await get(opA, { ...A2, empresaId: ca })).statusCode).toBe(404);
    expect((await get(opA, { sub: ua, tenantId: ta, role: 'admin' })).json()).toEqual({
      estado: 'sem_empresa',
    });
    expect((await get(opA, { ...A, sub: aluno, role: 'aluno' })).statusCode).toBe(403);
    expect((await get(opA, null)).statusCode).toBe(401);
    await setup.query(
      'UPDATE empresa_usuarios SET ativo=false WHERE empresa_id=$1 AND usuario_id=$2',
      [ca2, ua2],
    );
    expect((await get(opA2, A2)).statusCode).toBe(404);
  });
});
