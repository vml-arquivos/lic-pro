import { createHmac, timingSafeEqual } from 'node:crypto';
import { AsaasError, createAsaasClient, type AsaasClient, type AsaasPayment } from './asaas.js';
import type { RuntimeConfig } from './config.js';

/**
 * Cliente do Mercado Pago com o mesmo contrato do cliente do Asaas (`AsaasClient`), para que as
 * rotas de cobrança, o banco e as telas continuem iguais.
 *
 * - Compra única (curso): Checkout Pro (`/checkout/preferences`) → Pix, boleto ou cartão.
 * - Assinatura de empresa: assinatura recorrente (`/preapproval`) → cartão.
 * - Os status do Mercado Pago são traduzidos para os do Asaas que o resto do código já entende
 *   (RECEIVED = pago, PENDING, OVERDUE, REFUNDED, CANCELLED).
 *
 * Os erros usam `AsaasError` de propósito: a rota já sabe responder a esse tipo.
 */

type Fetch = typeof fetch;

export const MP_BASE_URL = 'https://api.mercadopago.com';

export type MercadoPagoPayment = {
  id: number | string;
  status?: string;
  status_detail?: string;
  transaction_amount?: number;
  date_approved?: string | null;
  date_of_expiration?: string | null;
  external_reference?: string | null;
  metadata?: Record<string, unknown> | null;
  point_of_interaction?: {
    transaction_data?: { subscription_id?: string | null } | null;
  } | null;
};

/** approved → RECEIVED; reembolso/estorno → REFUNDED; recusado/cancelado → CANCELLED; resto → PENDING. */
export function mapMercadoPagoStatus(status: string | undefined): string {
  switch (status) {
    case 'approved':
      return 'RECEIVED';
    case 'refunded':
    case 'charged_back':
      return 'REFUNDED';
    case 'rejected':
    case 'cancelled':
      return 'CANCELLED';
    default:
      return 'PENDING';
  }
}

function subscriptionOf(payment: MercadoPagoPayment): string | null {
  const fromMeta = payment.metadata?.preapproval_id;
  if (typeof fromMeta === 'string' && fromMeta) return fromMeta;
  const fromPoi = payment.point_of_interaction?.transaction_data?.subscription_id;
  return fromPoi || null;
}

export function toAsaasPayment(payment: MercadoPagoPayment): AsaasPayment {
  const result: AsaasPayment = {
    id: String(payment.id),
    status: mapMercadoPagoStatus(payment.status),
    value: Number(payment.transaction_amount ?? 0),
    paymentDate: payment.date_approved ?? null,
    subscription: subscriptionOf(payment),
    externalReference: payment.external_reference ?? null,
  };
  if (payment.date_of_expiration) result.dueDate = payment.date_of_expiration.slice(0, 10);
  return result;
}

export type MercadoPagoClient = AsaasClient & {
  getPreapproval(id: string): Promise<{
    id: string;
    status?: string;
    external_reference?: string | null;
    init_point?: string | null;
  }>;
  getAuthorizedPayment(id: string): Promise<{
    id: string | number;
    preapproval_id?: string | null;
    external_reference?: string | null;
    payment?: { id?: number | string | null; status?: string | null } | null;
  }>;
};

export function createMercadoPagoClient(
  config: RuntimeConfig,
  fetchImpl: Fetch = fetch,
): MercadoPagoClient {
  if (!config.mercadoPagoAccessToken)
    throw new AsaasError(503, 'billing_not_configured', 'Cobrança não configurada.');
  const token = config.mercadoPagoAccessToken;
  const base = config.mercadoPagoBaseUrl;
  const apiUrl = (config.apiUrl ?? '').replace(/\/+$/, '');
  const notificationUrl = apiUrl ? `${apiUrl}/webhooks/mercadopago` : undefined;
  const backUrl = (config.panelUrls.empresa ?? config.appUrl ?? config.siteUrl ?? '').replace(
    /\/+$/,
    '',
  );

  async function call<T>(
    method: string,
    path: string,
    body?: unknown,
    idempotencyKey?: string,
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    let response: Response;
    try {
      const headers: Record<string, string> = {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'user-agent': 'LicitAIPro/1.0',
      };
      if (idempotencyKey) headers['x-idempotency-key'] = idempotencyKey;
      const init: RequestInit = { method, headers, signal: controller.signal };
      if (body !== undefined) init.body = JSON.stringify(body);
      response = await fetchImpl(`${base}${path}`, init);
    } catch {
      throw new AsaasError(502, 'mercadopago_unreachable', 'O serviço de pagamento não respondeu.');
    } finally {
      clearTimeout(timer);
    }
    const text = await response.text();
    let payload: unknown = {};
    try {
      payload = text ? JSON.parse(text) : {};
    } catch {
      payload = {};
    }
    if (!response.ok) {
      const info = payload as { message?: string; error?: string };
      throw new AsaasError(
        response.status >= 500 ? 502 : 400,
        info.error ?? 'mercadopago_error',
        info.message ?? 'O serviço de pagamento recusou a operação.',
      );
    }
    return payload as T;
  }

  const reais = (cents: number) => Math.round(cents) / 100;
  // O e-mail de quem paga fica guardado só durante a criação da cobrança (não vai para o banco).
  const emails = new Map<string, string>();

  return {
    // O Mercado Pago não exige cadastro prévio do cliente: guardamos o e-mail para a cobrança.
    createCustomer: async (input) => {
      const id = `mp:${input.externalReference ?? input.email}`;
      emails.set(id, input.email);
      return { id };
    },
    createPayment: async (input) => {
      const email = emails.get(input.customer);
      emails.delete(input.customer);
      const preference = await call<{ id: string; init_point?: string }>(
        'POST',
        '/checkout/preferences',
        {
          items: [
            {
              id: input.externalReference,
              title: input.description.slice(0, 250),
              quantity: 1,
              currency_id: 'BRL',
              unit_price: reais(input.valueCents),
            },
          ],
          ...(email ? { payer: { email } } : {}),
          external_reference: input.externalReference,
          statement_descriptor: 'LICITAIPRO',
          ...(notificationUrl ? { notification_url: notificationUrl } : {}),
          ...(backUrl
            ? {
                back_urls: {
                  success: `${backUrl}/assinatura`,
                  pending: `${backUrl}/assinatura`,
                  failure: `${backUrl}/assinatura`,
                },
              }
            : {}),
          date_of_expiration: new Date(`${input.dueDate}T23:59:59-03:00`).toISOString(),
        },
        `pref-${input.externalReference}`,
      );
      return {
        id: `pref:${preference.id}`,
        status: 'PENDING',
        value: reais(input.valueCents),
        dueDate: input.dueDate,
        invoiceUrl: preference.init_point ?? '',
        externalReference: input.externalReference,
      };
    },
    createSubscription: async (input) => {
      const email = emails.get(input.customer);
      emails.delete(input.customer);
      if (!email) {
        throw new AsaasError(400, 'payer_email_required', 'Informe o e-mail de quem paga.');
      }
      const created = await call<{ id: string; init_point?: string }>(
        'POST',
        '/preapproval',
        {
          reason: input.description.slice(0, 250),
          external_reference: input.externalReference,
          payer_email: email,
          ...(backUrl ? { back_url: `${backUrl}/assinatura` } : {}),
          ...(notificationUrl ? { notification_url: notificationUrl } : {}),
          auto_recurring: {
            frequency: input.cycle === 'YEARLY' ? 12 : 1,
            frequency_type: 'months',
            transaction_amount: reais(input.valueCents),
            currency_id: 'BRL',
          },
          status: 'pending',
        },
        `sub-${input.externalReference}`,
      );
      return { id: created.id };
    },
    // Antes do primeiro pagamento, o "pagamento" é o link para o cliente autorizar o cartão.
    listSubscriptionPayments: async (subscriptionId) => {
      const sub = await call<{
        id: string;
        init_point?: string;
        auto_recurring?: { transaction_amount?: number };
      }>('GET', `/preapproval/${encodeURIComponent(subscriptionId)}`);
      if (!sub.init_point) return [];
      return [
        {
          id: `preapproval:${sub.id}`,
          status: 'PENDING',
          value: Number(sub.auto_recurring?.transaction_amount ?? 0),
          invoiceUrl: sub.init_point,
          subscription: sub.id,
        },
      ];
    },
    getPayment: async (paymentId) => {
      const id = paymentId.replace(/^mp:/, '');
      if (!/^\d+$/.test(id)) {
        // Preferência ou autorização ainda sem pagamento: não está paga.
        return { id: paymentId, status: 'PENDING', value: 0 };
      }
      return toAsaasPayment(
        await call<MercadoPagoPayment>('GET', `/v1/payments/${encodeURIComponent(id)}`),
      );
    },
    ping: async () => {
      await call('GET', '/users/me');
    },
    cancelSubscription: async (subscriptionId) => {
      await call('PUT', `/preapproval/${encodeURIComponent(subscriptionId)}`, {
        status: 'cancelled',
      });
    },
    getPreapproval: (id) => call('GET', `/preapproval/${encodeURIComponent(id)}`),
    getAuthorizedPayment: (id) => call('GET', `/authorized_payments/${encodeURIComponent(id)}`),
  };
}

/**
 * Confere a assinatura do aviso (`x-signature: ts=...,v1=...`), como manda a documentação do
 * Mercado Pago: HMAC-SHA256 de `id:<data.id>;request-id:<x-request-id>;ts:<ts>;` com a chave secreta.
 */
export function verifyMercadoPagoSignature(input: {
  secret: string;
  signature: string | undefined;
  requestId: string | undefined;
  dataId: string | undefined;
  /** Tolerância de tempo, em segundos (0 desliga a conferência de horário). */
  maxAgeSeconds?: number;
  now?: number;
}): boolean {
  if (!input.signature) return false;
  const parts = Object.fromEntries(
    input.signature.split(',').map((part) => {
      const [key, ...rest] = part.split('=');
      return [key?.trim() ?? '', rest.join('=').trim()];
    }),
  );
  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1 || !/^[0-9a-f]+$/i.test(v1)) return false;
  let manifest = '';
  if (input.dataId) {
    const id = /^[a-z0-9]+$/i.test(input.dataId) ? input.dataId.toLowerCase() : input.dataId;
    manifest += `id:${id};`;
  }
  if (input.requestId) manifest += `request-id:${input.requestId};`;
  manifest += `ts:${ts};`;
  const expected = createHmac('sha256', input.secret).update(manifest).digest('hex');
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(v1, 'hex');
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  const maxAge = input.maxAgeSeconds ?? 0;
  if (maxAge > 0) {
    // O ts vem em milissegundos.
    const age = Math.abs((input.now ?? Date.now()) - Number(ts)) / 1000;
    if (!Number.isFinite(age) || age > maxAge) return false;
  }
  return true;
}

/** Cliente do meio de pagamento ligado (`PAYMENT_PROVIDER`), com o contrato comum. */
export function createPaymentClient(config: RuntimeConfig): AsaasClient {
  if (config.paymentProvider === 'mercadopago') return createMercadoPagoClient(config);
  return createAsaasClient(config);
}
