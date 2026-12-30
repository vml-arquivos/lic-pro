import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/server.js';

const connectionString = process.env.TEST_DATABASE_URL;
const setupConnectionString = process.env.TEST_ADMIN_DATABASE_URL;
const suite = describe.skipIf(!connectionString || !setupConnectionString);

suite('Central de prioridades da agenda (PostgreSQL real)', () => {
  let pool!: Pool;
  let setup!: Pool;
  let app!: ReturnType<typeof buildApp>;
  const tenantA = randomUUID();
  const tenantB = randomUUID();
  const companyA = randomUUID();
  const companyA2 = randomUUID();
  const companyB = randomUUID();
  const userA = randomUUID();
  const userB = randomUUID();
  const aluno = randomUUID();
  const oppA = randomUUID();
  const oppA2 = randomUUID();
  const titleA = 'Edital da empresa A';
  const titleA2 = 'Edital da segunda empresa';
  const A = { sub: userA, tenantId: tenantA, empresaId: companyA, role: 'admin' };
  const A2 = { sub: userA, tenantId: tenantA, empresaId: companyA2, role: 'admin' };
  const B = { sub: userB, tenantId: tenantB, empresaId: companyB, role: 'admin' };
  const ALUNO = { sub: aluno, tenantId: tenantA, empresaId: companyA, role: 'aluno' };

  const get = (url: string, who?: typeof A) =>
    app.inject({
      method: 'GET',
      url,
      ...(who ? { headers: { authorization: `Bearer ${app.jwt.sign(who)}` } } : {}),
    });
  const date = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

  async function prazo(
    tenant: string,
    company: string,
    titulo: string,
    dia: number,
    status = 'aberto',
    opp: string | null = null,
  ) {
    await setup.query(
      `INSERT INTO prazos_agenda (tenant_id, empresa_id, titulo, vence_em, status, oportunidade_id)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [tenant, company, titulo, date(dia), status, opp],
    );
  }

  async function tarefa(titulo: string, dia: number | null, prioridade: string, status = 'aberta') {
    await setup.query(
      `INSERT INTO tarefas (tenant_id, empresa_id, titulo, vence_em, prioridade, status)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [tenantA, companyA, titulo, dia === null ? null : date(dia), prioridade, status],
    );
  }

  beforeAll(async () => {
    pool = new Pool({ connectionString: connectionString! });
    setup = new Pool({ connectionString: setupConnectionString! });
    app = buildApp({ jwtSecret: 'test-secret', logger: false, pool });
    await app.ready();
    for (const [tenant, nome] of [
      [tenantA, 'A'],
      [tenantB, 'B'],
    ]) {
      await setup.query('INSERT INTO tenants (id, nome, slug) VALUES ($1, $2, $3)', [
        tenant,
        nome,
        `agenda-${tenant}`,
      ]);
    }
    for (const [id, tenant, papel] of [
      [userA, tenantA, 'admin'],
      [userB, tenantB, 'admin'],
      [aluno, tenantA, 'aluno'],
    ]) {
      await setup.query(
        `INSERT INTO usuarios (id, tenant_id, email, nome, papel, email_verificado_em, onboarding_concluido)
                         VALUES ($1, $2, $3, 'Teste agenda', $4, now(), true)`,
        [id, tenant, `${id}@example.test`, papel],
      );
    }
    for (const [company, tenant, nome] of [
      [companyA, tenantA, 'A'],
      [companyA2, tenantA, 'A2'],
      [companyB, tenantB, 'B'],
    ]) {
      await setup.query(
        'INSERT INTO empresas (id, tenant_id, cnpj, razao_social) VALUES ($1, $2, $3, $4)',
        [company, tenant, String(Math.floor(Math.random() * 1e14)).padStart(14, '0'), nome],
      );
    }
    for (const [opp, company, titulo] of [
      [oppA, companyA, titleA],
      [oppA2, companyA2, titleA2],
    ]) {
      const result = await setup.query<{ id: string }>(
        `INSERT INTO editais (tenant_id, fonte, id_externo, titulo, hash_conteudo)
         VALUES ($1, 'fixture', $2, $3, $2) RETURNING id`,
        [tenantA, opp, titulo],
      );
      await setup.query(
        `INSERT INTO oportunidades_salvas (id, tenant_id, empresa_id, usuario_id, edital_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [opp, tenantA, company, userA, result.rows[0]!.id],
      );
    }
    // Todas as 12 pendências antigas contam, inclusive estado histórico "atrasado".
    for (let i = 0; i < 12; i++) {
      await prazo(
        tenantA,
        companyA,
        `Prazo vencido ${i}`,
        -50 + i,
        i === 1 ? 'atrasado' : 'aberto',
        i === 0 ? oppA : i === 2 ? oppA2 : null,
      );
    }
    await prazo(tenantA, companyA, 'Prazo já concluído', -60, 'concluido');
    await prazo(tenantA, companyA, 'Prazo cancelado', -60, 'cancelado');
    await prazo(tenantA, companyA, 'Prazo próximo', 2);
    await prazo(tenantA, companyA, 'Prazo futuro', 20);
    await prazo(tenantA, companyA2, 'Outra empresa A2', -10);
    await prazo(tenantB, companyB, 'Segredo de B', -10);

    await tarefa('Tarefa vencida', -2, 'normal');
    await tarefa('Em andamento vencida', -1, 'alta', 'em_andamento');
    await tarefa('Tarefa próxima', 1, 'urgente');
    await tarefa('Urgente sem data', null, 'urgente');
    await tarefa('Alta distante', 30, 'alta');
    await tarefa('Normal sem data', null, 'normal');
    await tarefa('Normal distante', 20, 'normal');
    await tarefa('Tarefa concluída', -1, 'urgente', 'concluida');
    await tarefa('Tarefa cancelada', -1, 'urgente', 'cancelada');
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
    await setup.end();
  });

  it('conta todos os registros abertos, limita cada grupo e preserva vínculos legítimos', async () => {
    const r = await get('/agenda/prioridades', A);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.headers['cache-control']).toBe('private, no-store');
    const data = r.json();
    expect(data.totais).toEqual({
      prazos_abertos: 14,
      tarefas_abertas: 7,
      vencidos: 14,
      proximos: 2,
      prioritarias: 2,
      tarefas_sem_data: 2,
    });
    expect(data.limite_por_grupo).toBe(10);
    const vencidos = data.destaques.filter((d: { grupo: string }) => d.grupo === 'vencidos');
    expect(vencidos).toHaveLength(10);
    expect(vencidos[0]).toMatchObject({
      titulo: 'Prazo vencido 0',
      oportunidade_id: oppA,
      edital_titulo: titleA,
    });
    expect(vencidos[2]).toMatchObject({
      titulo: 'Prazo vencido 2',
      oportunidade_id: null,
      edital_titulo: null,
    });
    const prior = data.destaques.filter((d: { grupo: string }) => d.grupo === 'prioritarias');
    expect(prior.map((d: { titulo: string }) => d.titulo)).toEqual([
      'Urgente sem data',
      'Alta distante',
    ]);
    expect(data.destaques.filter((d: { grupo: string }) => d.grupo === 'proximos')).toHaveLength(2);
    expect(r.body).not.toContain('Segredo de B');
    expect(r.body).not.toContain(titleA2);
    expect(r.body).not.toContain('Outra empresa A2');
  });

  it('nega aluno e sessão ausente e separa tenants e empresas da sessão', async () => {
    expect((await get('/agenda/prioridades')).statusCode).toBe(401);
    expect((await get('/agenda/prioridades', ALUNO)).statusCode).toBe(403);
    const b = (await get('/agenda/prioridades', B)).json();
    expect(b.totais.vencidos).toBe(1);
    expect(b.destaques[0].titulo).toBe('Segredo de B');
    const a2 = (await get('/agenda/prioridades', A2)).json();
    expect(a2.totais.vencidos).toBe(1);
    expect(a2.destaques[0].titulo).toBe('Outra empresa A2');
  });

  it('mantém a agenda padrão e a opção de concluídos; expõe atrasos antigos só no filtro novo', async () => {
    const padrao = await get('/agenda?dias=30', A);
    expect(padrao.statusCode, padrao.body).toBe(200);
    expect(padrao.json()).not.toHaveProperty('somente_atrasados');
    expect(padrao.json().prazos.map((p: { titulo: string }) => p.titulo)).not.toContain(
      'Prazo vencido 0',
    );
    const historico = (await get('/agenda?incluir_concluidos=true', A)).json();
    expect(historico.prazos.map((p: { titulo: string }) => p.titulo)).toContain(
      'Prazo já concluído',
    );
    const r = await get('/agenda?somente_atrasados=true&incluir_concluidos=true', A);
    expect(r.statusCode, r.body).toBe(200);
    const data = r.json();
    expect(data.somente_atrasados).toBe(true);
    expect(data.prazos).toHaveLength(12);
    expect(data.tarefas).toHaveLength(2);
    expect(data.prazos[0]).toMatchObject({ titulo: 'Prazo vencido 0', oportunidade_id: oppA });
    expect(data.prazos[2]).toMatchObject({
      titulo: 'Prazo vencido 2',
      oportunidade_id: null,
      edital_titulo: null,
    });
    expect(r.body).not.toContain('Prazo já concluído');
    expect(r.body).not.toContain('Prazo próximo');
    expect(r.body).not.toContain('Outra empresa A2');
    expect(r.body).not.toContain('Segredo de B');
  });

  it('reflete conclusão explícita na agenda e mantém a contagem das demais empresas', async () => {
    const before = (await get('/agenda/prioridades', A2)).json();
    expect(before.totais.vencidos).toBe(1);
    const id = before.destaques[0].id;
    const concluido = await app.inject({
      method: 'PATCH',
      url: `/agenda/prazos/${id}`,
      headers: { authorization: `Bearer ${app.jwt.sign(A2)}` },
      payload: { status: 'concluido' },
    });
    expect(concluido.statusCode, concluido.body).toBe(200);
    const after = (await get('/agenda/prioridades', A2)).json();
    expect(after.totais).toEqual({
      prazos_abertos: 0,
      tarefas_abertas: 0,
      vencidos: 0,
      proximos: 0,
      prioritarias: 0,
      tarefas_sem_data: 0,
    });
    expect(after.destaques).toEqual([]);
    expect((await get('/agenda?somente_atrasados=true', A2)).json().prazos).toEqual([]);
    expect((await get('/agenda/prioridades', A)).json().totais.vencidos).toBe(14);
    expect((await get('/agenda/prioridades', B)).json().totais.vencidos).toBe(1);
  });

  it('suporta lista superior ao limite legado sem truncar totais', async () => {
    await setup.query(
      `INSERT INTO prazos_agenda (tenant_id, empresa_id, titulo, vence_em)
       SELECT $1, $2, 'Lote vencido ' || g, now() - interval '100 days' - g * interval '1 second'
         FROM generate_series(1, 501) g`,
      [tenantA, companyA],
    );
    const summary = (await get('/agenda/prioridades', A)).json();
    expect(summary.totais.vencidos).toBe(515);
    expect(summary.destaques.filter((d: { grupo: string }) => d.grupo === 'vencidos')).toHaveLength(
      10,
    );
    const filtered = (await get('/agenda?somente_atrasados=true', A)).json();
    expect(filtered.prazos).toHaveLength(500);
    expect(filtered.prazos[0].titulo).toBe('Lote vencido 501');
  });
});
