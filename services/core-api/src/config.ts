import type { Area } from '@licitecomigo/shared';
export type RuntimeConfig = {
  port: number;
  jwtSecret: string;
  jwtIssuer?: string;
  jwtAudience?: string;
  jwtTtlSeconds: number;
  /** MCP opt-in, chave separada das sessões normais. */
  mcpTokenSecret?: string;
  databaseUrl?: string;
  redisUrl?: string;
  appUrl?: string;
  /** Endereço de cada painel (PANEL_URL_*). Vazio = um endereço só (APP_URL). */
  panelUrls: Partial<Record<Area, string>>;
  apiUrl?: string;
  siteUrl?: string;
  allowedOrigins: string[];
  nodeEnv: string;
  signupEnabled: boolean;
  emailProvider: 'fake' | 'smtp' | 'disabled';
  smtpHost?: string;
  smtpPort: number;
  smtpUser?: string;
  smtpPassword?: string;
  emailFrom?: string;
  termsVersion: string;
  privacyVersion: string;
  /** Motor de alertas dentro do core-api (ligado por padrão; `ALERT_ENGINE_ENABLED=false` desliga). */
  alertEngineEnabled: boolean;
  alertEngineIntervalSeconds: number;
  logRetentionDays: number;
  historyRetentionDays: number;
  /** Coleta do PNCP dentro do core-api (ligada por padrão; `PNCP_SYNC_ENABLED=false` desliga). */
  pncpSyncEnabled: boolean;
  pncpSyncIntervalMinutes: number;
  /** Rodada rápida (só o dia de hoje), em minutos. 0 desliga e deixa só a rodada completa. */
  pncpSyncFastMinutes: number;
  /** Quantas consultas ao PNCP rodam ao mesmo tempo (modalidades em paralelo). */
  pncpSyncConcurrency: number;
  /** Quantos dias para trás cada rodada agendada olha (1 a 30). */
  pncpSyncDays: number;
  /** Códigos de modalidade do PNCP (6 pregão eletrônico, 8 dispensa, 4 concorrência eletrônica, 5 concorrência presencial, 7 pregão presencial, 9 inexigibilidade). */
  pncpSyncModalidades: number[];
  /** Teto de páginas por modalidade e por rodada (cada página traz até 50 editais). */
  pncpSyncMaxPages: number;
  /** Enriquecimento dos editais com campos extras do PNCP (fonte orçamentária, emenda…). */
  pncpEnrichEnabled: boolean;
  pncpEnrichMinutes: number;
  pncpEnrichPages: number;
  pncpBaseUrl: string;
  /** API de detalhes do PNCP (itens e documentos de uma contratação). */
  pncpApiBaseUrl: string;
  /** Conta da plataforma que recebe o catálogo; sem isso vale a primeira conta da plataforma. */
  pncpSyncTenantId?: string;
  /** Compras.gov.br Dados Abertos (pesquisa de preços de referência). */
  comprasBaseUrl: string;
  /** E-mails do superadmin (`SUPERADMIN_EMAILS`, separados por vírgula): acesso total e quem libera ou bloqueia a equipe. */
  superadminEmails: string[];
  /** Cobrança (Asaas). Sem chave e sem token do webhook, a venda fica desligada. */
  asaasApiKey?: string;
  asaasWebhookToken?: string;
  asaasEnv: 'sandbox' | 'production';
  asaasBaseUrl: string;
  /** Verdadeiro quando a cobrança está pronta: chave da API e token do webhook definidos. */
  billingEnabled: boolean;
  /** Qual meio de pagamento está ligado (`PAYMENT_PROVIDER`): `mercadopago` ou `asaas`. */
  paymentProvider: 'asaas' | 'mercadopago';
  /** Mercado Pago: token de acesso e chave secreta dos avisos (webhook). */
  mercadoPagoAccessToken?: string;
  mercadoPagoWebhookSecret?: string;
  mercadoPagoBaseUrl: string;
  /** Versão do contrato de assinatura aceita na contratação (`CONTRACT_VERSION`). */
  contractVersion: string;
};

/** Variável de ambiente sem espaços nas pontas e em minúsculas (erro comum ao colar valores). */
function clean(value: string | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

function boundedInt(value: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number.parseInt((value ?? '').trim(), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function modalidades(value: string | undefined): number[] {
  const list = (value ?? '')
    .split(',')
    .map((item) => Number.parseInt(item.trim(), 10))
    .filter((code) => Number.isInteger(code) && code >= 1 && code <= 20);
  return list.length ? [...new Set(list)] : [6, 8, 4, 5, 7, 9];
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): RuntimeConfig {
  const nodeEnv = env.NODE_ENV ?? 'development';
  const jwtSecret = env.JWT_SECRET;
  const missing: string[] = [];
  if (!jwtSecret && nodeEnv !== 'test') missing.push('JWT_SECRET');
  if (nodeEnv === 'production' && !env.DATABASE_URL) missing.push('DATABASE_URL');
  if (missing.length) {
    throw new Error(`Variáveis obrigatórias ausentes no core-api: ${missing.join(', ')}`);
  }

  const signupEnabled = clean(env.SIGNUP_ENABLED) === 'true';
  const emailProvider =
    clean(env.EMAIL_PROVIDER) === 'smtp'
      ? 'smtp'
      : clean(env.EMAIL_PROVIDER) === 'disabled'
        ? 'disabled'
        : 'fake';
  if (nodeEnv === 'production' && emailProvider === 'fake') {
    throw new Error('EMAIL_PROVIDER=fake é proibido em produção');
  }
  if (nodeEnv === 'production' && emailProvider === 'disabled' && signupEnabled) {
    throw new Error(
      'Configuração inválida em produção: EMAIL_PROVIDER=disabled não pode ser usado com SIGNUP_ENABLED=true. Configure SMTP antes de habilitar o cadastro aberto ou defina SIGNUP_ENABLED=false.',
    );
  }
  if (nodeEnv === 'production' && emailProvider === 'smtp') {
    const smtpMissing = ['SMTP_HOST', 'SMTP_FROM'].filter((variable) => !env[variable]);
    if (smtpMissing.length) {
      throw new Error(`Variáveis obrigatórias ausentes no core-api: ${smtpMissing.join(', ')}`);
    }
  }

  const asaasEnv = clean(env.ASAAS_ENV) === 'production' ? 'production' : 'sandbox';
  const asaasApiKey = (env.ASAAS_API_KEY ?? '').trim();
  const asaasWebhookToken = (env.ASAAS_WEBHOOK_TOKEN ?? '').trim();
  if (nodeEnv === 'production' && asaasApiKey && asaasWebhookToken.length < 16) {
    throw new Error(
      'ASAAS_WEBHOOK_TOKEN é obrigatório (mínimo de 16 caracteres) quando ASAAS_API_KEY está definida.',
    );
  }

  // Mercado Pago: escolhido por PAYMENT_PROVIDER=mercadopago, ou sozinho quando só ele tem chave.
  const mercadoPagoAccessToken = (env.MERCADOPAGO_ACCESS_TOKEN ?? '').trim();
  const mercadoPagoWebhookSecret = (env.MERCADOPAGO_WEBHOOK_SECRET ?? '').trim();
  const providerEnv = clean(env.PAYMENT_PROVIDER);
  const paymentProvider: 'asaas' | 'mercadopago' =
    providerEnv === 'mercadopago' ||
    (providerEnv !== 'asaas' && mercadoPagoAccessToken && !asaasApiKey)
      ? 'mercadopago'
      : 'asaas';
  if (
    nodeEnv === 'production' &&
    paymentProvider === 'mercadopago' &&
    mercadoPagoAccessToken &&
    mercadoPagoWebhookSecret.length < 16
  ) {
    throw new Error(
      'MERCADOPAGO_WEBHOOK_SECRET é obrigatório (mínimo de 16 caracteres) quando MERCADOPAGO_ACCESS_TOKEN está definido.',
    );
  }
  const billingEnabled =
    paymentProvider === 'mercadopago'
      ? Boolean(mercadoPagoAccessToken && mercadoPagoWebhookSecret.length >= 16)
      : Boolean(asaasApiKey && asaasWebhookToken.length >= 16);

  const config: RuntimeConfig = {
    port: Number(env.CORE_API_PORT ?? 3001),
    jwtSecret: jwtSecret ?? 'test-only-secret',
    jwtTtlSeconds: Number(env.JWT_TTL_SECONDS ?? 3600),
    panelUrls: readPanelUrls(env),
    allowedOrigins: (env.ALLOWED_ORIGINS ?? env.APP_URL ?? '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    nodeEnv,
    signupEnabled,
    emailProvider,
    smtpPort: Number(env.SMTP_PORT ?? 587),
    alertEngineEnabled: clean(env.ALERT_ENGINE_ENABLED) !== 'false',
    alertEngineIntervalSeconds: Math.max(
      30,
      Number(env.ALERT_ENGINE_INTERVAL_SECONDS ?? 120) || 120,
    ),
    logRetentionDays: boundedInt(env.LOG_RETENTION_DAYS, 7, 1, 90),
    historyRetentionDays: boundedInt(env.HISTORY_RETENTION_DAYS, 90, 7, 730),
    pncpSyncEnabled: clean(env.PNCP_SYNC_ENABLED) !== 'false',
    pncpSyncIntervalMinutes: boundedInt(env.PNCP_SYNC_INTERVAL_MINUTES, 15, 5, 1440),
    pncpSyncFastMinutes: boundedInt(env.PNCP_SYNC_FAST_MINUTES, 5, 0, 60),
    pncpSyncConcurrency: boundedInt(env.PNCP_SYNC_CONCURRENCY, 3, 1, 6),
    pncpSyncDays: boundedInt(env.PNCP_SYNC_DAYS, 2, 1, 30),
    pncpSyncModalidades: modalidades(env.PNCP_SYNC_MODALIDADES),
    pncpSyncMaxPages: boundedInt(env.PNCP_SYNC_MAX_PAGES, 40, 1, 200),
    pncpEnrichEnabled: clean(env.PNCP_ENRICH_ENABLED) !== 'false',
    pncpEnrichMinutes: boundedInt(env.PNCP_ENRICH_MINUTES, 30, 5, 1440),
    pncpEnrichPages: boundedInt(env.PNCP_ENRICH_PAGES, 6, 1, 40),
    pncpBaseUrl: (env.PNCP_BASE_URL?.trim() || 'https://www.pncp.gov.br/api/consulta').replace(
      /\/$/,
      '',
    ),
    pncpApiBaseUrl: (
      env.PNCP_API_BASE_URL?.trim() || 'https://www.pncp.gov.br/pncp-api/v1'
    ).replace(/\/$/, ''),
    comprasBaseUrl: (
      env.COMPRAS_GOV_BASE_URL?.trim() || 'https://dadosabertos.compras.gov.br'
    ).replace(/\/$/, ''),
    superadminEmails: (env.SUPERADMIN_EMAILS ?? '')
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
    asaasEnv,
    asaasBaseUrl: (
      env.ASAAS_BASE_URL?.trim() ||
      (asaasEnv === 'production' ? 'https://api.asaas.com/v3' : 'https://api-sandbox.asaas.com/v3')
    ).replace(/\/$/, ''),
    billingEnabled,
    paymentProvider,
    mercadoPagoBaseUrl: (env.MERCADOPAGO_BASE_URL?.trim() || 'https://api.mercadopago.com').replace(
      /\/$/,
      '',
    ),
    contractVersion: env.CONTRACT_VERSION?.trim() || '2026-12-19',
    termsVersion: env.TERMS_VERSION ?? '2026-12-19',
    privacyVersion: env.PRIVACY_VERSION ?? '2026-12-19',
  };
  if (
    clean(env.MCP_ENABLED) === 'true' &&
    (env.MCP_TOKEN_SECRET?.trim().length ?? 0) >= 32 &&
    env.MCP_TOKEN_SECRET?.trim() !== config.jwtSecret
  ) {
    config.mcpTokenSecret = env.MCP_TOKEN_SECRET!.trim();
  }
  if (asaasApiKey) config.asaasApiKey = asaasApiKey;
  if (asaasWebhookToken) config.asaasWebhookToken = asaasWebhookToken;
  if (mercadoPagoAccessToken) config.mercadoPagoAccessToken = mercadoPagoAccessToken;
  if (mercadoPagoWebhookSecret) config.mercadoPagoWebhookSecret = mercadoPagoWebhookSecret;
  if (env.PNCP_SYNC_TENANT_ID?.trim()) config.pncpSyncTenantId = env.PNCP_SYNC_TENANT_ID.trim();
  if (env.JWT_ISSUER) config.jwtIssuer = env.JWT_ISSUER;
  if (env.JWT_AUDIENCE) config.jwtAudience = env.JWT_AUDIENCE;
  if (env.DATABASE_URL) config.databaseUrl = env.DATABASE_URL;
  if (env.REDIS_URL) config.redisUrl = env.REDIS_URL;
  if (env.APP_URL) config.appUrl = env.APP_URL;
  if (env.API_URL) config.apiUrl = env.API_URL;
  if (env.SITE_URL) config.siteUrl = env.SITE_URL;
  if (env.SMTP_HOST) config.smtpHost = env.SMTP_HOST;
  if (env.SMTP_USER) config.smtpUser = env.SMTP_USER;
  if (env.SMTP_PASSWORD) config.smtpPassword = env.SMTP_PASSWORD;
  if (env.SMTP_FROM) config.emailFrom = env.SMTP_FROM;
  return config;
}

const PANEL_ENV: Record<Area, string> = {
  administracao: 'PANEL_URL_ADMIN',
  curso: 'PANEL_URL_CURSO',
  empresa: 'PANEL_URL_EMPRESA',
  aluno: 'PANEL_URL_ALUNO',
  mentor: 'PANEL_URL_MENTOR',
  colaborador: 'PANEL_URL_COLABORADOR',
};

function readPanelUrls(env: NodeJS.ProcessEnv): Partial<Record<Area, string>> {
  const urls: Partial<Record<Area, string>> = {};
  for (const [area, key] of Object.entries(PANEL_ENV) as [Area, string][]) {
    const raw = env[key]?.trim();
    if (!raw) continue;
    try {
      const url = new URL(raw);
      if (url.protocol === 'https:' || url.protocol === 'http:') urls[area] = url.origin;
    } catch {
      // endereço inválido: ignora
    }
  }
  return urls;
}

/**
 * Endereço base para links enviados a uma pessoa. Cada área tem o seu painel; sem endereços por
 * painel, vale o APP_URL de sempre. `requested` é o painel de onde veio o pedido (repassado pelo
 * app web) e só vale se for um dos endereços configurados.
 */
export function panelBaseUrl(config: RuntimeConfig, area: Area, requested?: string | null): string {
  const hint = requested?.trim().replace(/\/+$/, '');
  if (hint && Object.values(config.panelUrls).includes(hint)) return hint;
  const own =
    config.panelUrls[area] ??
    (area === 'mentor' || area === 'curso'
      ? config.panelUrls.aluno
      : area === 'colaborador'
        ? config.panelUrls.administracao
        : undefined);
  return (own ?? config.appUrl ?? config.siteUrl ?? '').replace(/\/+$/, '');
}
