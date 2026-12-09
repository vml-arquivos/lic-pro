import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/password.js';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../src/server.js';

const connectionString = process.env.TEST_DATABASE_URL;
const setupConnectionString = process.env.TEST_ADMIN_DATABASE_URL;
const suite = describe.skipIf(!connectionString || !setupConnectionString);

suite('Esteira guiada: passo a passo, preparar documentação e planilha (PostgreSQL real)', () => {
  let pool!: Pool;
  let setup!: Pool;
  let app!: ReturnType<typeof buildApp>;
  const suffix = randomUUID().slice(0, 8);
  const platformTenant = randomUUID();
  const tenantA = randomUUID();
  const tenantB = randomUUID();
  const ownerA = randomUUID();
  const operatorA = randomUUID();
  const ownerB = randomUUID();
  const student = randomUUID();
  let empresaA = '';
  let editalId = '';
  let editalSemDatas = '';
  const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

  const call = (
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    who: { sub: string; tenantId: string; role: string },
    payload?: unknown,
  ) =>
    app.inject({
      method,
      url,
      headers: { authorization: `Bearer ${app.jwt.sign(who)}` },
      ...(payload === undefined ? {} : { payload: payload as object }),
    });
  const A = { sub: ownerA, tenantId: tenantA, role: 'admin' };
  const OP = { sub: operatorA, tenantId: tenantA, role: 'operador' };
  const B = { sub: ownerB, tenantId: tenantB, role: 'admin' };
  const ALUNO = { sub: student, tenantId: tenantA, role: 'aluno' };

  async function user(id: string, tenant: string, papel: string, nome: string) {
    await setup.query(
      `INSERT INTO usuarios (id, tenant_id, email, nome, papel, password_hash, email_verificado_em, onboarding_concluido)
       VALUES ($1, $2, $3, $4, $5, $6, now(), true)`,
      [
        id,
        tenant,
        `${nome.toLowerCase().replace(/\s+/g, '.')}.${suffix}@example.test`,
        nome,
        papel,
        hashPassword('Senha-Forte-2026!'),
      ],
    );
  }

  beforeAll(async () => {
    pool = new Pool({ connectionString: connectionString! });
    setup = new Pool({ connectionString: setupConnectionString! });
    app = buildApp({ jwtSecret: 'test-secret', logger: false, pool });
    await app.ready();
    for (const [id, nome] of [
      [platformTenant, 'Plataforma'],
      [tenantA, 'Empresa A'],
      [tenantB, 'Empresa B'],
    ] as const) {
      await setup.query('INSERT INTO tenants (id, nome, slug) VALUES ($1, $2, $3)', [
        id,
        nome,
        `e-${id.slice(0, 8)}`,
      ]);
    }
    await setup.query('INSERT INTO plataforma_tenants (id) VALUES ($1)', [platformTenant]);
    await user(ownerA, tenantA, 'admin', 'Dona A');
    await user(operatorA, tenantA, 'operador', 'Operador A');
    await user(student, tenantA, 'aluno', 'Aluno A');
    await user(ownerB, tenantB, 'admin', 'Dona B');
    const company = await setup.query<{ id: string }>(
      `INSERT INTO empresas (tenant_id, cnpj, razao_social) VALUES ($1, $2, $3) RETURNING id`,
      [tenantA, String(Math.floor(Math.random() * 1e14)).padStart(14, '0'), `Empresa A ${suffix}`],
    );
    empresaA = company.rows[0]!.id;
    await setup.query(
      `INSERT INTO empresa_usuarios (tenant_id, empresa_id, usuario_id, papel) VALUES ($1, $2, $3, 'proprietario')`,
      [tenantA, empresaA, ownerA],
    );
    const edital = await setup.query<{ id: string }>(
      `INSERT INTO editais (tenant_id, fonte, id_externo, titulo, hash_conteudo, uf, orgao, modalidade,
                            data_abertura_proposta, data_encerramento_proposta)
       VALUES ($1, 'fixture', $2, 'Pregão eletrônico de teste', $3, 'DF', 'Órgão Teste', 'Pregão', $4, $5) RETURNING id`,
      [platformTenant, `emp-${suffix}`, `h-emp-${suffix}`, inDays(1), inDays(2)],
    );
    editalId = edital.rows[0]!.id;
    const semDatas = await setup.query<{ id: string }>(
      `INSERT INTO editais (tenant_id, fonte, id_externo, titulo, hash_conteudo, uf)
       VALUES ($1, 'fixture', $2, 'Edital sem datas', $3, 'SP') RETURNING id`,
      [platformTenant, `emp2-${suffix}`, `h-emp2-${suffix}`],
    );
    editalSemDatas = semDatas.rows[0]!.id;
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
    await setup.end();
  });

  let oppId = '';

  async function doc(tipo: string, nome: string, dias: number | null) {
    await setup.query(
      `INSERT INTO empresa_documentos (tenant_id, empresa_id, tipo, nome, valido_ate)
         VALUES ($1, $2, $3, $4, ${dias === null ? 'NULL' : `current_date + ${dias}`})`,
      [tenantA, empresaA, tipo, nome],
    );
  }

  it('antes de qualquer coisa: o passo atual é ler o edital', async () => {
    const saved = await call('POST', '/opportunities', A, { edital_id: editalId });
    oppId = saved.json().id;
    const r = await call('GET', `/opportunities/${oppId}/esteira`, A);
    expect(r.statusCode, r.body).toBe(200);
    const e = r.json();
    expect(e.passos.find((p: { estado: string }) => p.estado === 'atual').codigo).toBe(
      'ler_edital',
    );
    expect(e.proximo.codigo).toBe('abrir_edital');
    expect(e.tem_checklist).toBe(false);
    expect(e.modelo_sugerido).toBe('pregao');
  });

  it('preparar cria o checklist, marca o que está em dia e cria tarefas do que falta', async () => {
    await doc('certidao_fgts', 'CRF em dia', 90);
    await doc('certidao_federal', 'Federal vencida', -4);
    await doc('certidao_estadual', 'Estadual vencendo', 8);
    await call('PATCH', `/opportunities/${oppId}`, A, { status: 'em_analise' });
    await call('PATCH', `/opportunities/${oppId}`, A, {
      status: 'decidida',
      decisao: 'participar',
      motivo_decisao: 'Dentro do nosso ramo',
    });
    const r = await call('POST', `/opportunities/${oppId}/esteira/preparar`, A, {});
    expect(r.statusCode, r.body).toBe(200);
    const { feito, esteira } = r.json();
    expect(feito.checklist).toBe(true);
    expect(feito.marcados).toBeGreaterThanOrEqual(1);
    expect(feito.tarefas).toBeGreaterThanOrEqual(2);
    expect(feito.prazo).toBe(true);
    expect(feito.etapa).toBe(true);
    const sit = (t: string) =>
      esteira.documentos.find((d: { titulo: string }) => d.titulo.includes(t)).situacao;
    expect(sit('FGTS')).toBe('ok');
    expect(sit('débitos federais')).toBe('vencido');
    expect(sit('estadual')).toBe('vencendo');
    expect(sit('municipal')).toBe('faltando');
    expect(esteira.proximo.codigo).toBe('preparar');
    expect(esteira.alertas.join(' ')).toContain('vencido');

    const detail = (await call('GET', `/opportunities/${oppId}`, A)).json();
    expect(detail.oportunidade.status).toBe('em_habilitacao');
    expect(detail.checklists).toHaveLength(1);
    const fgts = detail.checklists[0].itens.find((i: { titulo: string }) =>
      i.titulo.includes('FGTS'),
    );
    expect(fgts.concluido).toBe(true);
    const titulos = detail.tarefas.map((t: { titulo: string }) => t.titulo);
    expect(titulos.some((t: string) => t.startsWith('Renovar:'))).toBe(true);
    expect(titulos.some((t: string) => t.startsWith('Emitir:'))).toBe(true);
    expect(detail.prazos.some((p: { tipo: string }) => p.tipo === 'entrega_documentos')).toBe(true);
    expect(
      detail.historico.filter((h: { tipo: string }) => h.tipo === 'etapa').length,
    ).toBeGreaterThan(0);
  });

  it('preparar de novo não duplica nada', async () => {
    const before = (await call('GET', `/opportunities/${oppId}`, A)).json();
    const r = await call('POST', `/opportunities/${oppId}/esteira/preparar`, A, {});
    expect(r.statusCode).toBe(200);
    expect(r.json().feito).toMatchObject({
      checklist: false,
      marcados: 0,
      tarefas: 0,
      prazo: false,
      etapa: false,
    });
    const after = (await call('GET', `/opportunities/${oppId}`, A)).json();
    expect(after.checklists).toHaveLength(1);
    expect(after.tarefas).toHaveLength(before.tarefas.length);
    expect(after.prazos).toHaveLength(before.prazos.length);
  });

  it('com os documentos em dia e o checklist conferido, avança para a proposta', async () => {
    await setup.query(
      `UPDATE empresa_documentos SET valido_ate = current_date + 120 WHERE empresa_id = $1`,
      [empresaA],
    );
    for (const [tipo, nome] of [
      ['certidao_trabalhista', 'CNDT'],
      ['certidao_municipal', 'Municipal'],
      ['certidao_falencia', 'Falência'],
      ['contrato_social', 'Contrato'],
    ] as const)
      await doc(tipo, nome, 120);
    await call('POST', `/opportunities/${oppId}/esteira/preparar`, A, {});
    const detail = (await call('GET', `/opportunities/${oppId}`, A)).json();
    for (const item of detail.checklists[0].itens) {
      if (item.obrigatorio && !item.concluido)
        await call('PATCH', `/checklist-items/${item.id}`, A, { concluido: true });
    }
    const e = (await call('GET', `/opportunities/${oppId}/esteira`, A)).json();
    expect(e.proximo.codigo).toBe('proposta');
    const obrigatorios = e.documentos.filter((d: { obrigatorio: boolean }) => d.obrigatorio);
    expect(obrigatorios.some((d: { situacao: string }) => d.situacao === 'faltando')).toBe(false);
    expect(e.resumo.vencidos).toBe(0);
  });

  it('baixa a planilha da documentação com várias abas', async () => {
    const r = await app.inject({
      method: 'GET',
      url: `/opportunities/${oppId}/documentacao.xlsx`,
      headers: { authorization: `Bearer ${app.jwt.sign(A)}` },
    });
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toContain('spreadsheetml');
    expect(String(r.headers['content-disposition'])).toContain('documentacao-');
    const buffer = r.rawPayload;
    expect(buffer.subarray(0, 2).toString()).toBe('PK');
    const file = join(mkdtempSync(join(tmpdir(), 'esteira-')), 'doc.xlsx');
    writeFileSync(file, buffer);
    try {
      const out = execFileSync(
        'python3',
        [
          '-I',
          '-c',
          'import openpyxl,sys\nwb=openpyxl.load_workbook(sys.argv[1])\nprint("|".join(wb.sheetnames))\nws=wb["Documentos"]\nprint(ws.max_row)\nprint(wb["Precificação"]["I2"].value)',
          file,
        ],
        { encoding: 'utf8' },
      ).split('\n');
      expect(out[0]).toBe('Licitação|Documentos|Prazos|Tarefas|Precificação');
      expect(Number(out[1])).toBeGreaterThan(5);
      expect(out[2]).toBe('=SUM(C2:H2)');
    } catch (error) {
      if (!String((error as Error).message).includes('openpyxl')) throw error;
    }
  });

  it('sem checklist a planilha sai com o modelo sugerido e não grava nada', async () => {
    const outro = await call('POST', '/opportunities', A, { edital_id: editalSemDatas });
    const id = outro.json().id as string;
    const r = await app.inject({
      method: 'GET',
      url: `/opportunities/${id}/documentacao.xlsx`,
      headers: { authorization: `Bearer ${app.jwt.sign(A)}` },
    });
    expect(r.statusCode).toBe(200);
    const detail = (await call('GET', `/opportunities/${id}`, A)).json();
    expect(detail.checklists).toHaveLength(0);
  });

  it('respeita acesso: aluno e outra empresa não entram; id inexistente dá 404', async () => {
    expect((await call('GET', `/opportunities/${oppId}/esteira`, ALUNO)).statusCode).toBe(403);
    expect((await call('GET', `/opportunities/${oppId}/esteira`, B)).statusCode).toBe(404);
    expect((await call('POST', `/opportunities/${oppId}/esteira/preparar`, B, {})).statusCode).toBe(
      404,
    );
    expect((await call('GET', `/opportunities/${randomUUID()}/esteira`, A)).statusCode).toBe(404);
    expect((await call('GET', `/opportunities/${oppId}/esteira`, OP)).statusCode).toBe(200);
  });
});
