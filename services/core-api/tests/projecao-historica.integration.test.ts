import { randomUUID } from 'node:crypto';
import { NICHE_CATALOG } from '@licitecomigo/shared';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';
import { hashPassword } from '../src/password.js';
import { buildApp } from '../src/server.js';

const connectionString = process.env.TEST_DATABASE_URL;
const setupConnectionString = process.env.TEST_ADMIN_DATABASE_URL;
const suite = describe.skipIf(!connectionString || !setupConnectionString);
const DAY = 86_400_000;
const niche = NICHE_CATALOG[0]!;

suite('projeção histórica PNCP (PostgreSQL real, catálogo simulado)', () => {
  let pool: Pool;
  let setup: Pool;
  let app: ReturnType<typeof buildApp>;
  const publicA = randomUUID(),
    publicB = randomUUID(),
    tenantA = randomUUID(),
    tenantB = randomUUID();
  const adminA = randomUUID(),
    alunoA = randomUUID(),
    mentorA = randomUUID();
  const suffix = randomUUID().slice(0, 8);
  const cnpj = String(Date.now()).padStart(14, '0');
  const ids: Record<string, string> = {};
  const now = Date.now();
  const as = (sub: string, tenantId: string, role: string) => ({
    authorization: `Bearer ${app.jwt.sign({ sub, tenantId, role })}`,
  });
  async function edital(key: string, override: Record<string, unknown> = {}) {
    const fields: Record<string, unknown> = {
      tenant_id: publicA,
      fonte: 'pncp',
      id_externo: `${key}-${suffix}`,
      titulo: `Compra de ${niche.terms[0]} ${suffix} ${key}`,
      hash_conteudo: `h-${key}-${suffix}`,
      orgao: 'Órgão teste',
      orgao_cnpj: cnpj,
      codigo_modalidade: 6,
      modalidade: 'Pregão Eletrônico',
      situacao: 'Homologada',
      valor_estimado: 100_000,
      valor_homologado: 80_000,
      data_publicacao: new Date(now - 60 * DAY),
      data_encerramento_proposta: new Date(now - 50 * DAY),
      ...override,
    };
    const names = Object.keys(fields);
    const r = await setup.query<{ id: string }>(
      `INSERT INTO editais (${names.join(',')}) VALUES (${names.map((_, i) => '$' + (i + 1)).join(',')}) RETURNING id`,
      Object.values(fields),
    );
    ids[key] = r.rows[0]!.id;
  }
  const futuro = {
    valor_homologado: null,
    situacao: 'Divulgada',
    data_encerramento_proposta: new Date(now + DAY * 5),
  };

  beforeAll(async () => {
    setup = new Pool({ connectionString: setupConnectionString! });
    pool = new Pool({ connectionString: connectionString! });
    app = buildApp({
      jwtSecret: 'test-secret',
      logger: false,
      pool,
      config: loadConfig({
        NODE_ENV: 'test',
        JWT_SECRET: 'test-secret',
        DATABASE_URL: connectionString!,
      }),
    });
    await app.ready();
    for (const tenant of [publicA, publicB, tenantA, tenantB]) {
      await setup.query('INSERT INTO tenants (id,nome,slug) VALUES ($1,$2,$3)', [
        tenant,
        'Projeção ' + tenant.slice(0, 8),
        'pj-' + tenant.slice(0, 8),
      ]);
    }
    await setup.query('INSERT INTO plataforma_tenants (id) VALUES ($1),($2)', [publicA, publicB]);
    for (const [id, papel] of [
      [adminA, 'admin'],
      [alunoA, 'aluno'],
      [mentorA, 'mentor'],
    ] as const) {
      await setup.query(
        `INSERT INTO usuarios
        (id,tenant_id,email,nome,papel,password_hash,email_verificado_em,nicho_preferencias,onboarding_concluido)
        VALUES ($1,$2,$3,$4,$5,$6,now(),$7::jsonb,true)`,
        [
          id,
          tenantA,
          `${id}@example.test`,
          papel,
          papel,
          hashPassword('Senha-Forte-2026!'),
          JSON.stringify([niche.code]),
        ],
      );
    }

    for (let i = 0; i < 12; i++) {
      const valor = i < 4 ? 60_000 : i < 8 ? 80_000 : 110_000;
      await edital('hist' + i, { valor_homologado: valor, data_atualizacao: new Date(now - DAY) });
    }
    await edital('duplicado', {
      tenant_id: publicB,
      id_externo: `hist0-${suffix}`,
      valor_homologado: 99_000,
      data_atualizacao: new Date(now - 2 * DAY),
    });
    // Uma versão pública mais recente cancelada impede o uso da versão antiga.
    await edital('cancelado-antigo', { data_atualizacao: new Date(now - 3 * DAY) });
    await edital('cancelado-atual', {
      tenant_id: publicB,
      id_externo: `cancelado-antigo-${suffix}`,
      situacao: 'Cancelada',
      data_atualizacao: new Date(now - DAY),
    });
    for (const [k, campos] of [
      ['privadoA', { tenant_id: tenantA, valor_homologado: 1000 }],
      ['privadoB', { tenant_id: tenantB, valor_homologado: 1000 }],
      ['outra-mod', { codigo_modalidade: 8 }],
      ['outra-fonte', { fonte: 'fixture' }],
      ['velho', { data_encerramento_proposta: new Date(now - 400 * DAY) }],
      ['futuro', { data_encerramento_proposta: new Date(now + DAY) }],
      ['ausente', { valor_homologado: null }],
      ['zero', { valor_homologado: 0 }],
      ['suspenso', { situacao: 'Suspensa' }],
    ] as const)
      await edital(k, campos);
    await edital('alvo', futuro);
    await edital('alvo-insuficiente', { ...futuro, codigo_modalidade: 8 });
    await edital('alvo-sem-valor', { ...futuro, valor_estimado: null });
    await edital('alvo-suspenso', { ...futuro, situacao: 'Suspensa' });
    await edital('alvo-privado', { ...futuro, tenant_id: tenantB });
    await edital('alvo-fora-nicho', {
      ...futuro,
      titulo: 'ZZZ amostra fora dos termos QXZ',
      orgao: 'ZZZ',
    });
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
    await setup.end();
  });

  const consultar = async (keys: string[], headers = as(adminA, tenantA, 'admin')) => {
    const r = await app.inject({
      method: 'GET',
      url: '/analise/projecoes?ids=' + keys.map((key) => ids[key]).join(','),
      headers,
    });
    expect(r.statusCode, r.body).toBe(200);
    return r.json();
  };
  it('compara somente 12 amostras públicas válidas do mesmo órgão e modalidade e desduplica versões', async () => {
    const r = await consultar(['alvo']);
    expect(r).toMatchObject({
      dias: 365,
      minimo_amostras: 12,
      data: [
        {
          edital_id: ids.alvo,
          projecao: {
            estado: 'disponivel',
            amostras: 12,
            valores: { q25: 60_000, mediana: 80_000, q75: 110_000 },
          },
        },
      ],
    });
  });
  it('não inventa valores com amostra insuficiente, valor ausente ou situação impeditiva', async () => {
    const r = await consultar(['alvo-insuficiente', 'alvo-sem-valor', 'alvo-suspenso']);
    const map = Object.fromEntries(
      r.data.map((row: { edital_id: string; projecao: object }) => [row.edital_id, row.projecao]),
    );
    expect(map[ids['alvo-insuficiente']!]).toEqual({ estado: 'amostra_insuficiente', amostras: 1 });
    expect(map[ids['alvo-sem-valor']!]).toEqual({ estado: 'sem_dados_edital', amostras: 0 });
    expect(map[ids['alvo-suspenso']!]).toEqual({ estado: 'sem_dados_edital', amostras: 0 });
  });
  it('não revela editais privados de outra conta nem editais já encerrados', async () => {
    const r = await consultar(['alvo', 'alvo-privado', 'hist0']);
    expect(r.data.map((row: { edital_id: string }) => row.edital_id)).toEqual([ids.alvo]);
  });
  it('valida autenticação, escopo e limite de dez IDs', async () => {
    const url = '/analise/projecoes?ids=' + ids.alvo;
    expect((await app.inject({ method: 'GET', url })).statusCode).toBe(401);
    expect((await consultar(['alvo'], as(mentorA, tenantA, 'mentor'))).data).toHaveLength(1);
    expect((await consultar(['alvo-fora-nicho'], as(alunoA, tenantA, 'aluno'))).data).toHaveLength(
      0,
    );
    expect(
      (
        await app.inject({
          method: 'GET',
          url: '/analise/projecoes?ids=' + Array(11).fill(ids.alvo).join(','),
          headers: as(adminA, tenantA, 'admin'),
        })
      ).statusCode,
    ).toBe(400);
    expect((await consultar(['alvo'], as(alunoA, tenantA, 'aluno'))).data).toHaveLength(1);
  });
});
