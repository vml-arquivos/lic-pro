import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';
import { emailLayout } from '../src/email-templates.js';
import {
  createMercadoPagoClient,
  mapMercadoPagoStatus,
  toAsaasPayment,
  verifyMercadoPagoSignature,
} from '../src/mercadopago.js';

const SECRET = 'segredo-do-webhook-mp-123';

function sign(dataId: string, requestId: string, ts: string, secret = SECRET) {
  const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
  return `ts=${ts},v1=${createHmac('sha256', secret).update(manifest).digest('hex')}`;
}

describe('Mercado Pago: assinatura do aviso', () => {
  it('aceita a assinatura correta e recusa a errada, a velha e a ausente', () => {
    const now = Date.now();
    const ts = String(now);
    const ok = sign('123456', 'req-1', ts);
    expect(
      verifyMercadoPagoSignature({
        secret: SECRET,
        signature: ok,
        requestId: 'req-1',
        dataId: '123456',
        maxAgeSeconds: 900,
        now,
      }),
    ).toBe(true);
    expect(
      verifyMercadoPagoSignature({
        secret: SECRET,
        signature: ok,
        requestId: 'req-2',
        dataId: '123456',
      }),
    ).toBe(false);
    expect(
      verifyMercadoPagoSignature({
        secret: SECRET,
        signature: sign('123456', 'req-1', ts, 'outra-chave-qualquer'),
        requestId: 'req-1',
        dataId: '123456',
      }),
    ).toBe(false);
    expect(
      verifyMercadoPagoSignature({
        secret: SECRET,
        signature: ok,
        requestId: 'req-1',
        dataId: '123456',
        maxAgeSeconds: 900,
        now: now + 3_600_000,
      }),
    ).toBe(false);
    expect(
      verifyMercadoPagoSignature({
        secret: SECRET,
        signature: undefined,
        requestId: 'r',
        dataId: '1',
      }),
    ).toBe(false);
    expect(
      verifyMercadoPagoSignature({
        secret: SECRET,
        signature: 'ts=1,v1=zz',
        requestId: 'r',
        dataId: '1',
      }),
    ).toBe(false);
  });

  it('id alfanumérico entra em minúsculas no cálculo', () => {
    const ts = String(Date.now());
    expect(
      verifyMercadoPagoSignature({
        secret: SECRET,
        signature: sign('abc123', 'r', ts),
        requestId: 'r',
        dataId: 'ABC123',
      }),
    ).toBe(true);
  });
});

describe('Mercado Pago: tradução de status', () => {
  it('traduz para o vocabulário que a cobrança já usa', () => {
    expect(mapMercadoPagoStatus('approved')).toBe('RECEIVED');
    expect(mapMercadoPagoStatus('refunded')).toBe('REFUNDED');
    expect(mapMercadoPagoStatus('charged_back')).toBe('REFUNDED');
    expect(mapMercadoPagoStatus('rejected')).toBe('CANCELLED');
    expect(mapMercadoPagoStatus('in_process')).toBe('PENDING');
    expect(mapMercadoPagoStatus(undefined)).toBe('PENDING');
    expect(
      toAsaasPayment({
        id: 99,
        status: 'approved',
        transaction_amount: 149,
        date_approved: '2026-12-18T10:00:00.000-03:00',
        external_reference: 'ref',
        metadata: { preapproval_id: 'pre-1' },
      }),
    ).toMatchObject({
      id: '99',
      status: 'RECEIVED',
      value: 149,
      subscription: 'pre-1',
      externalReference: 'ref',
    });
  });
});

describe('Mercado Pago: cliente', () => {
  const config = loadConfig({
    NODE_ENV: 'test',
    API_URL: 'https://api.example.test',
    PANEL_URL_EMPRESA: 'https://empresa.example.test',
    PAYMENT_PROVIDER: 'mercadopago',
    MERCADOPAGO_ACCESS_TOKEN: 'TEST-token',
    MERCADOPAGO_WEBHOOK_SECRET: SECRET,
  });

  it('cria a assinatura recorrente com o e-mail de quem paga e o aviso certo', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      if (String(url).endsWith('/preapproval') && init.method === 'POST') {
        return new Response(JSON.stringify({ id: 'pre-1', init_point: 'https://mp.test/pay' }), {
          status: 201,
        });
      }
      return new Response(
        JSON.stringify({
          id: 'pre-1',
          init_point: 'https://mp.test/pay',
          auto_recurring: { transaction_amount: 149 },
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    const client = createMercadoPagoClient(config, fake);
    const customer = await client.createCustomer({
      name: 'A',
      email: 'dona@example.test',
      cpfCnpj: '1',
      externalReference: 'cob-1',
    });
    const sub = await client.createSubscription({
      customer: customer.id,
      valueCents: 14900,
      nextDueDate: '2026-12-19',
      cycle: 'MONTHLY',
      description: 'LicitAI Pro — Profissional',
      externalReference: 'cob-1',
    });
    expect(sub.id).toBe('pre-1');
    const body = JSON.parse(String(calls[0]!.init.body));
    expect(body).toMatchObject({
      payer_email: 'dona@example.test',
      external_reference: 'cob-1',
      notification_url: 'https://api.example.test/webhooks/mercadopago',
      back_url: 'https://empresa.example.test/assinatura',
      auto_recurring: {
        frequency: 1,
        frequency_type: 'months',
        transaction_amount: 149,
        currency_id: 'BRL',
      },
    });
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe(
      'Bearer TEST-token',
    );
    const first = await client.listSubscriptionPayments('pre-1');
    expect(first[0]).toMatchObject({ invoiceUrl: 'https://mp.test/pay', status: 'PENDING' });
  });

  it('pagamento sem número (preferência) nunca aparece como pago', async () => {
    const client = createMercadoPagoClient(config, (async () => {
      throw new Error('não deveria chamar');
    }) as unknown as typeof fetch);
    expect((await client.getPayment('pref:abc')).status).toBe('PENDING');
  });

  it('erro do Mercado Pago vira erro tratável', async () => {
    const client = createMercadoPagoClient(
      config,
      (async () =>
        new Response(JSON.stringify({ message: 'invalid', error: 'bad_request' }), {
          status: 400,
        })) as unknown as typeof fetch,
    );
    await expect(client.getPayment('123')).rejects.toMatchObject({
      status: 400,
      code: 'bad_request',
    });
  });
});

describe('configuração do meio de pagamento', () => {
  it('sem PAYMENT_PROVIDER, continua no Asaas quando só ele tem chave', () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      ASAAS_API_KEY: 'k',
      ASAAS_WEBHOOK_TOKEN: 'token-bem-comprido-123',
    });
    expect(config.paymentProvider).toBe('asaas');
    expect(config.billingEnabled).toBe(true);
  });

  it('Mercado Pago liga com token e chave secreta', () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      MERCADOPAGO_ACCESS_TOKEN: 'APP_USR-x',
      MERCADOPAGO_WEBHOOK_SECRET: SECRET,
    });
    expect(config.paymentProvider).toBe('mercadopago');
    expect(config.billingEnabled).toBe(true);
    expect(loadConfig({ NODE_ENV: 'test', PAYMENT_PROVIDER: 'mercadopago' }).billingEnabled).toBe(
      false,
    );
  });

  it('em produção, token sem chave secreta derruba a inicialização', () => {
    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        JWT_SECRET: 'x'.repeat(40),
        DATABASE_URL: 'postgres://x',
        EMAIL_PROVIDER: 'disabled',
        PAYMENT_PROVIDER: 'mercadopago',
        MERCADOPAGO_ACCESS_TOKEN: 'APP_USR-x',
      }),
    ).toThrow(/MERCADOPAGO_WEBHOOK_SECRET/);
  });
});

describe('modelo de e-mail', () => {
  it('escapa HTML, mantém texto simples e recusa link que não é http', () => {
    const mail = emailLayout({
      titulo: 'Oi <b>',
      paragrafos: ['Olá, <script>x</script>.'],
      botao: { texto: 'Abrir', link: 'javascript:alert(1)' },
    });
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).toContain('&lt;script&gt;');
    expect(mail.html).not.toContain('javascript:');
    expect(mail.text).toContain('Olá, <script>x</script>.');
    const ok = emailLayout({
      titulo: 't',
      paragrafos: ['p'],
      botao: { texto: 'Abrir', link: 'https://a.test/x?token=1' },
    });
    expect(ok.text).toContain('Abrir: https://a.test/x?token=1');
    expect(ok.html).toContain('href="https://a.test/x?token=1"');
  });
});
