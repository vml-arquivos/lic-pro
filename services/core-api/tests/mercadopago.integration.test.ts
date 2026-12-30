import { createHmac, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, expect, it, describe } from 'vitest';
import type { AsaasPayment } from '../src/asaas.js';
import { loadConfig } from '../src/config.js';
import type { MercadoPagoClient } from '../src/mercadopago.js';
import { hashPassword } from '../src/password.js';
import { buildApp } from '../src/server.js';

const connectionString = process.env.TEST_DATABASE_URL;
const setupConnectionString = process.env.TEST_ADMIN_DATABASE_URL;
const suite = describe.skipIf(!connectionString || !setupConnectionString);

const SECRET = 'segredo-do-webhook-mp-integracao';
const CNPJ = '11.222.333/0001-81';

function fakeMercadoPago() {
  const payments = new Map<string, AsaasPayment>();
  const preapprovals = new Map<string, { status: string; ref: string }>();
  const authorized = new Map<string, { preapproval_id: string; payment: { id: string } }>();
  let n = 0;
  const client: MercadoPagoClient = {
    async createCustomer(input) {
      return { id: `mp:${input.externalReference}` };
    },
    async createPayment(input) {
      n += 1;
      return {
        id: `pref:${n}`,
        status: 'PENDING',
        value: input.valueCents / 100,
        invoiceUrl: `https://mp.test/pref/${n}`,
      };
    },
    async createSubscription(input) {
      n += 1;
      const id = `pre${n}${randomUUID().slice(0, 8).replace(/-/g, '')}`;
      preapprovals.set(id, { status: 'pending', ref: input.externalReference });
      return { id };
    },
    async listSubscriptionPayments(id) {
      return [
        {
          id: `preapproval:${id}`,
          status: 'PENDING',
          value: 0,
          invoiceUrl: `https://mp.test/sub/${id}`,
          subscription: id,
        },
      ];
    },
    async getPayment(id) {
      const p = payments.get(id);
      if (!p) return { id, status: 'PENDING', value: 0 };
      return p;
    },
    async cancelSubscription(id) {
      const p = preapprovals.get(id);
      if (p) p.status = 'cancelled';
    },
    async getPreapproval(id) {
      const p = preapprovals.get(id);
      return { id, status: p?.status ?? 'pending', external_reference: p?.ref ?? null };
    },
    async getAuthorizedPayment(id) {
      const a = authorized.get(id);
      return { id, preapproval_id: a?.preapproval_id ?? null, payment: a?.payment ?? null };
    },
  };
  return { client, payments, preapprovals, authorized };
}

const RUN = String(Date.now()).slice(-7);
const pid = (n: number) => `${n}${RUN}`;

suite('Mercado Pago: assinatura, aviso e contrato (PostgreSQL real, MP simulado)', () => {
  let pool!: Pool;
  let setup!: Pool;
  let app!: ReturnType<typeof buildApp>;
  const mp = fakeMercadoPago();
  const config = loadConfig({
    NODE_ENV: 'test',
    APP_URL: 'http://app.example.test',
    SITE_URL: 'https://site.example.test',
    PAYMENT_PROVIDER: 'mercadopago',
    MERCADOPAGO_ACCESS_TOKEN: 'TEST-token',
    MERCADOPAGO_WEBHOOK_SECRET: SECRET,
  });
  const platformTenant = randomUUID();
  const clientTenant = randomUUID();
  const platformUser = randomUUID();
  const clientAdmin = randomUUID();
  const suffix = randomUUID().slice(0, 8);
  const slug = `empresa-mp-${suffix}`;
  const token = (sub: string, tenantId: string, role: string) =>
    app.jwt.sign({ sub, tenantId, role });
  const team = () => ({
    authorization: `Bearer ${token(platformUser, platformTenant, 'plataforma')}`,
  });
  const company = () => ({ authorization: `Bearer ${token(clientAdmin, clientTenant, 'admin')}` });

  const notify = (
    type: string,
    dataId: string,
    opts: { secret?: string; requestId?: string } = {},
  ) => {
    const ts = String(Date.now());
    const requestId = opts.requestId ?? randomUUID();
    const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
    const v1 = createHmac('sha256', opts.secret ?? SECRET)
      .update(manifest)
      .digest('hex');
    return app.inject({
      method: 'POST',
      url: `/webhooks/mercadopago?data.id=${dataId}&type=${type}`,
      headers: { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': requestId },
      payload: { type, action: `${type}.updated`, data: { id: dataId } },
    });
  };

  beforeAll(async () => {
    pool = new Pool({ connectionString: connectionString! });
    setup = new Pool({ connectionString: setupConnectionString! });
    app = buildApp({
      jwtSecret: 'test-secret',
      logger: false,
      pool,
      config,
      mercadopago: mp.client,
    });
    await app.ready();
    for (const [id, nome] of [
      [platformTenant, 'Plataforma MP'],
      [clientTenant, 'Empresa MP'],
    ] as const) {
      await setup.query('INSERT INTO tenants (id, nome, slug) VALUES ($1, $2, $3)', [
        id,
        nome,
        `m-${id.slice(0, 8)}`,
      ]);
    }
    await setup.query('INSERT INTO plataforma_tenants (id) VALUES ($1)', [platformTenant]);
    for (const [id, tenant, papel, nome] of [
      [platformUser, platformTenant, 'plataforma', 'Equipe MP'],
      [clientAdmin, clientTenant, 'admin', 'Dona MP'],
    ] as const) {
      await setup.query(
        `INSERT INTO usuarios (id, tenant_id, email, nome, papel, password_hash, email_verificado_em,
                               nicho_preferencias, onboarding_concluido)
         VALUES ($1, $2, $3, $4, $5, $6, now(), '["limpeza-conservacao"]'::jsonb, true)`,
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
    const saved = await app.inject({
      method: 'PUT',
      url: '/admin/planos',
      headers: team(),
      payload: {
        slug,
        nome: 'Profissional MP',
        descricao: 'Plano de teste do Mercado Pago.',
        tipo: 'assinatura',
        preco_centavos: 14900,
        ciclo: 'mensal',
        beneficios: ['Tudo'],
        limites: { buscas_salvas: 40 },
        ordem: 99,
        ativo: true,
      },
    });
    expect(saved.statusCode).toBe(200);
  });

  afterAll(async () => {
    const mine = `SELECT id FROM cobrancas WHERE empresa_tenant_id = '${clientTenant}'`;
    await setup.query(`DELETE FROM contrato_aceites WHERE tenant_id = $1`, [clientTenant]);
    await setup.query(`DELETE FROM cobranca_pagamentos WHERE cobranca_id IN (${mine})`);
    await setup.query(`DELETE FROM cobrancas WHERE id IN (${mine})`);
    await setup.query(`DELETE FROM assinaturas WHERE tenant_id = $1`, [clientTenant]);
    await setup.query(`DELETE FROM planos WHERE slug = $1`, [slug]);
    await app.close();
    await pool.end();
    await setup.end();
  });

  let cobrancaId = '';
  let preapprovalId = '';

  it('contratar: cria a assinatura no MP, devolve o link e registra o aceite do contrato', async () => {
    const minha = await app.inject({
      method: 'GET',
      url: '/billing/minha-assinatura',
      headers: company(),
    });
    expect(minha.statusCode).toBe(200);
    expect(minha.json()).toMatchObject({
      vendas_ativas: true,
      provedor: 'mercadopago',
      contrato_url: 'https://site.example.test/contrato',
    });
    const created = await app.inject({
      method: 'POST',
      url: '/billing/assinar',
      headers: company(),
      payload: { plano: slug, documento: CNPJ, aceite_contrato: true },
    });
    expect(created.statusCode).toBe(201);
    expect(created.json().link_pagamento).toMatch(/^https:\/\/mp\.test\/sub\//);
    const row = (
      await setup.query(
        'SELECT id, status, asaas_subscription_id FROM cobrancas WHERE empresa_tenant_id = $1',
        [clientTenant],
      )
    ).rows[0];
    expect(row.status).toBe('pendente');
    cobrancaId = row.id;
    preapprovalId = row.asaas_subscription_id;
    const aceite = await setup.query(
      'SELECT versao, usuario_id FROM contrato_aceites WHERE cobranca_id = $1',
      [cobrancaId],
    );
    expect(aceite.rows).toEqual([{ versao: config.contractVersion, usuario_id: clientAdmin }]);
  });

  it('aviso com assinatura inválida é recusado e não muda nada', async () => {
    mp.payments.set(pid(5001), {
      id: pid(5001),
      status: 'RECEIVED',
      value: 149,
      externalReference: cobrancaId,
    });
    const forged = await notify('payment', pid(5001), { secret: 'outra-chave-de-alguem' });
    expect(forged.statusCode).toBe(401);
    const noSig = await app.inject({
      method: 'POST',
      url: '/webhooks/mercadopago?data.id=5001&type=payment',
      payload: { type: 'payment', data: { id: pid(5001) } },
    });
    expect(noSig.statusCode).toBe(401);
    const state = await setup.query('SELECT status FROM cobrancas WHERE id = $1', [cobrancaId]);
    expect(state.rows[0].status).toBe('pendente');
  });

  it('pagamento pendente no MP não libera', async () => {
    mp.payments.set(pid(5000), {
      id: pid(5000),
      status: 'PENDING',
      value: 149,
      externalReference: cobrancaId,
    });
    const pending = await notify('payment', pid(5000));
    expect(pending.json().resultado).toBe('ignorado');
    expect(
      (await setup.query('SELECT status FROM cobrancas WHERE id = $1', [cobrancaId])).rows[0]
        .status,
    ).toBe('pendente');
  });

  it('recusa valor abaixo do contratado e não perde autorização quando payment chega primeiro', async () => {
    mp.payments.set(pid(5003), {
      id: pid(5003),
      status: 'RECEIVED',
      value: 1,
      externalReference: cobrancaId,
    });
    expect((await notify('payment', pid(5003))).json().resultado).toBe('valor_invalido');
    expect(
      (await setup.query('SELECT status FROM cobrancas WHERE id = $1', [cobrancaId])).rows[0]
        .status,
    ).toBe('pendente');
    // Pagamento sem referência chega antes do evento de autorização.
    mp.payments.set(pid(5002), { id: pid(5002), status: 'RECEIVED', value: 149 });
    expect((await notify('payment', pid(5002))).json().resultado).toBe('ignorado');
    expect(
      (
        await setup.query(
          'SELECT count(*)::int AS n FROM cobranca_pagamentos WHERE cobranca_id = $1',
          [cobrancaId],
        )
      ).rows[0].n,
    ).toBe(0);
  });

  it('pagamento aprovado (via autorização da assinatura) ativa o plano uma vez só', async () => {
    mp.payments.set(pid(5002), {
      id: pid(5002),
      status: 'RECEIVED',
      value: 149,
      paymentDate: new Date().toISOString(),
      subscription: null,
      externalReference: null,
    });
    mp.authorized.set(pid(7001), { preapproval_id: preapprovalId, payment: { id: pid(5002) } });
    const paid = await notify('subscription_authorized_payment', pid(7001));
    expect(paid.statusCode).toBe(200);
    expect(paid.json().resultado).toBe('pago');
    // O MP também manda o aviso de "payment" do mesmo pagamento: não duplica.
    const again = await notify('payment', pid(5002));
    expect(['pago', 'duplicado', 'ignorado']).toContain(again.json().resultado);
    const sub = await setup.query('SELECT status FROM assinaturas WHERE tenant_id = $1', [
      clientTenant,
    ]);
    expect(sub.rows[0].status).toBe('ativa');
    const pays = await setup.query(
      'SELECT count(*)::int AS n FROM cobranca_pagamentos WHERE cobranca_id = $1',
      [cobrancaId],
    );
    expect(pays.rows[0].n).toBe(1);
    expect(
      (await setup.query('SELECT status FROM cobrancas WHERE id = $1', [cobrancaId])).rows[0]
        .status,
    ).toBe('paga');
  });

  it('assinatura cancelada no MP cancela o plano', async () => {
    mp.preapprovals.get(preapprovalId)!.status = 'cancelled';
    const cancelled = await notify('subscription_preapproval', preapprovalId);
    expect(cancelled.json().resultado).toBe('cancelada');
    const sub = await setup.query('SELECT status FROM assinaturas WHERE tenant_id = $1', [
      clientTenant,
    ]);
    expect(sub.rows[0].status).toBe('cancelada');
  });

  it('aviso de tipo desconhecido ou sem id é ignorado sem erro', async () => {
    expect((await notify('merchant_order', '1')).json().resultado).toBe('ignorado');
  });
});
