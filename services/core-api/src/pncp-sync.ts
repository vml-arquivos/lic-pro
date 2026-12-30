import { createHash } from 'node:crypto';
import { portalDaLicitacao } from '@licitecomigo/shared';
import type { Pool } from 'pg';
import type { RuntimeConfig } from './config.js';
import { withTenant } from './db.js';
import { esperaPedida } from './fonte-http.js';
import {
  advanceCoverage,
  coverageDays,
  finishCoverage,
  headMatches,
  newCoverage,
  pageInfo,
  PREFIXO_COBERTURA,
  readCoverage,
  sha,
  type CoverageState,
} from './pncp-cobertura.js';

/**
 * Coleta do PNCP (Portal Nacional de Contratações Públicas) dentro do core-api.
 *
 * Lê só as rotas públicas documentadas de consulta (`/v1/contratacoes/publicacao` e
 * `/v1/contratacoes/atualizacao`), página por página, e grava no catálogo da plataforma pela
 * função `coleta_gravar_editais` (migration 0022). Campo ausente na fonte fica nulo: nunca se
 * inventa valor, status ou data. Falha de rede ou da fonte não derruba o servidor: a rodada
 * termina como "parcial" ou "erro", fica registrada e a próxima tenta de novo.
 */

export const MODALIDADES_PNCP: Readonly<Record<number, string>> = {
  1: 'Leilão eletrônico',
  2: 'Diálogo competitivo',
  3: 'Concurso',
  4: 'Concorrência eletrônica',
  5: 'Concorrência presencial',
  6: 'Pregão eletrônico',
  7: 'Pregão presencial',
  8: 'Dispensa',
  9: 'Inexigibilidade',
  10: 'Manifestação de interesse',
  11: 'Pré-qualificação',
  12: 'Credenciamento',
  13: 'Leilão presencial',
};

const PAGE_SIZE = 50;
const LOCK_KEY = 'licite-comigo:pncp-sync';
const NIL_UUID = '00000000-0000-0000-0000-000000000000';

export type PncpEdital = {
  id_externo: string;
  titulo: string;
  orgao: string | null;
  uf: string | null;
  uasg: string | null;
  modalidade: string | null;
  valor_estimado: string | null;
  data_publicacao: string | null;
  url_origem: string | null;
  hash_conteudo: string;
  conteudo_texto: string;
  sistema_origem: string | null;
  portal_slug: string | null;
  codigo_modalidade: number | null;
  codigo_modo_disputa: number | null;
  codigo_instrumento: string | null;
  instrumento: string | null;
  modo_disputa: string | null;
  situacao: string | null;
  esfera: string | null;
  poder: string | null;
  municipio_ibge: string | null;
  municipio_nome: string | null;
  srp: boolean | null;
  data_atualizacao: string | null;
  data_abertura_proposta: string | null;
  data_encerramento_proposta: string | null;
  valor_homologado: string | null;
  estado_completude: string | null;
  orgao_cnpj: string | null;
  numero_compra: string | null;
  processo: string | null;
  amparo_legal: string | null;
  informacao_complementar: string | null;
};

type Json = Record<string, unknown>;

const ESFERAS: Record<string, string> = {
  F: 'Federal',
  E: 'Estadual',
  M: 'Municipal',
  D: 'Distrital',
};
const PODERES: Record<string, string> = { E: 'Executivo', L: 'Legislativo', J: 'Judiciário' };

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function text(value: unknown): string | null {
  if (value === null || value === undefined || typeof value === 'object') return null;
  const result = String(value).trim();
  return result || null;
}

function first(source: Json, ...keys: string[]): unknown {
  for (const key of keys) {
    const value = source[key];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}

function integer(value: unknown): number | null {
  if (value === undefined || value === null || value === '' || typeof value === 'boolean') {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : null;
}

function decimal(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? String(parsed) : null;
}

/** Data/hora ISO. O PNCP envia sem fuso; fica como horário de Brasília (UTC-3). */
function timestamp(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/.test(raw);
  const date = new Date(hasZone ? raw : `${raw}-03:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function bool(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['true', 't', '1', 'sim'].includes(normalized)) return true;
    if (['false', 'f', '0', 'nao', 'não'].includes(normalized)) return false;
  }
  return null;
}

function digits(value: unknown): string | null {
  const raw = text(value);
  const only = raw ? raw.replace(/\D/g, '') : '';
  return only || null;
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (isObject(value)) {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sortKeys(value[key])]),
    );
  }
  return value;
}

/** Converte um registro do PNCP para o formato do catálogo. `null` quando faltam id ou objeto. */
export function normalizePncp(raw: unknown): PncpEdital | null {
  if (!isObject(raw)) return null;
  const orgaoEntidade = isObject(raw.orgaoEntidade) ? raw.orgaoEntidade : {};
  const unidade = isObject(raw.unidadeOrgao) ? raw.unidadeOrgao : {};
  const idExterno = text(raw.numeroControlePNCP);
  const titulo = text(raw.objetoCompra);
  if (!idExterno || !titulo) return null;

  const amparo = raw.amparoLegal;
  const amparoLegal = isObject(amparo) ? text(first(amparo, 'nome', 'descricao')) : text(amparo);
  const orgao = text(orgaoEntidade.razaoSocial);
  const modalidade = text(raw.modalidadeNome);
  const instrumento = text(
    first(
      raw,
      'tipoInstrumentoConvocatorioNome',
      'instrumentoConvocatorioNome',
      'tipoInstrumentoNome',
    ),
  );
  const situacao = text(first(raw, 'situacaoCompraNome', 'situacaoNome', 'situacao'));
  const informacao = text(raw.informacaoComplementar);
  const conteudo = [
    titulo,
    informacao,
    modalidade,
    instrumento,
    situacao,
    orgao,
    text(unidade.nomeUnidade),
    text(unidade.municipioNome),
  ]
    .filter(Boolean)
    .join('\n');

  // O PNCP informa o portal em `usuarioNome` (e o endereço em `linkSistemaOrigem`).
  const portal = portalDaLicitacao({
    usuario: text(first(raw, 'usuarioNome', 'sistemaOrigemNome', 'sistemaOrigem')),
    link: text(raw.linkSistemaOrigem),
    objeto: titulo,
  });

  const esferaId = text(first(raw, 'esferaId') ?? orgaoEntidade.esferaId)?.toUpperCase();
  const poderId = text(first(raw, 'poderId') ?? orgaoEntidade.poderId)?.toUpperCase();

  return {
    id_externo: idExterno,
    titulo,
    orgao,
    uf: text(unidade.ufSigla),
    uasg: text(unidade.codigoUnidade),
    modalidade,
    valor_estimado: decimal(raw.valorTotalEstimado),
    data_publicacao: timestamp(raw.dataPublicacaoPncp),
    url_origem: text(raw.linkSistemaOrigem),
    hash_conteudo: createHash('sha256')
      .update(JSON.stringify(sortKeys(raw)))
      .digest('hex'),
    conteudo_texto: conteudo,
    sistema_origem: portal?.nome ?? null,
    portal_slug: portal?.slug ?? null,
    codigo_modalidade: integer(first(raw, 'modalidadeId', 'codigoModalidadeContratacao')),
    codigo_modo_disputa: integer(first(raw, 'modoDisputaId', 'codigoModoDisputa')),
    codigo_instrumento: text(
      first(
        raw,
        'tipoInstrumentoConvocatorioCodigo',
        'tipoInstrumentoConvocatorioId',
        'codigoInstrumento',
      ),
    ),
    instrumento,
    modo_disputa: text(first(raw, 'modoDisputaNome', 'modoDisputa')),
    situacao,
    esfera:
      text(first(raw, 'esferaNome', 'esfera') ?? first(orgaoEntidade, 'esferaNome', 'esfera')) ??
      (esferaId ? (ESFERAS[esferaId] ?? null) : null),
    poder:
      text(first(raw, 'poderNome', 'poder') ?? first(orgaoEntidade, 'poderNome', 'poder')) ??
      (poderId ? (PODERES[poderId] ?? null) : null),
    municipio_ibge: text(
      first(unidade, 'codigoIbge', 'codigoMunicipioIbge', 'municipioIbge') ??
        first(raw, 'codigoMunicipioIbge', 'municipioIbge'),
    ),
    municipio_nome: text(first(unidade, 'municipioNome') ?? first(raw, 'municipioNome')),
    srp: bool(first(raw, 'srp', 'registroPreco', 'registroPrecos')),
    data_atualizacao: timestamp(
      first(raw, 'dataAtualizacao', 'dataAtualizacaoPncp', 'dataAtualizacaoGlobal'),
    ),
    data_abertura_proposta: timestamp(
      first(raw, 'dataAberturaProposta', 'dataAberturaPropostas', 'dataInicioProposta'),
    ),
    data_encerramento_proposta: timestamp(
      first(raw, 'dataEncerramentoProposta', 'dataEncerramentoPropostas', 'dataFimProposta'),
    ),
    valor_homologado: decimal(first(raw, 'valorTotalHomologado', 'valorHomologado')),
    estado_completude: text(first(raw, 'estadoCompletude', 'statusCompletude', 'completude')),
    orgao_cnpj: digits(orgaoEntidade.cnpj),
    numero_compra: text(raw.numeroCompra),
    processo: text(raw.processo),
    amparo_legal: amparoLegal,
    informacao_complementar: informacao,
  };
}

export type SyncStatus = 'ok' | 'parcial' | 'erro';

export type PncpSyncResult = {
  skipped: boolean;
  status: SyncStatus | 'sem_catalogo';
  janela_inicio: string;
  janela_fim: string;
  modalidades: number[];
  paginas: number;
  lidos: number;
  inseridos: number;
  atualizados: number;
  ignorados: number;
  erros: number;
  ultimo_erro: string | null;
  tentar_apos_ms?: number;
};

export type PncpSyncDeps = {
  pool: Pool;
  config: RuntimeConfig;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
  /** Pausa entre chamadas à fonte (padrão 300 ms) para não sobrecarregar o PNCP. */
  pauseMs?: number;
  /** Conta da plataforma que recebe o catálogo (padrão: a configurada ou a primeira). */
  tenantId?: string;
  /** Consultas simultâneas ao PNCP (padrão: a configurada). */
  concurrency?: number;
  /** Chamado ao fim de uma rodada que trouxe novidades (usado para acionar os alertas na hora). */
  onRound?: (result: PncpSyncResult) => void;
};

export type PncpSyncOptions = {
  origem: 'agendada' | 'manual' | 'acesso';
  dias?: number;
  modalidades?: number[];
  maxPaginas?: number;
  /** A rodada completa também atende dias anteriores à janela corrente. */
  reconciliarPendencias?: boolean;
};

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** AAAAMMDD no fuso de Brasília. */
export function pncpDate(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
  return parts.replace(/-/g, '');
}

const isoDay = (compact: string) =>
  `${compact.slice(0, 4)}-${compact.slice(4, 6)}-${compact.slice(6, 8)}`;

class SourceError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly retryAfterMs: number | null = null,
  ) {
    super(message);
  }
}

export async function getJson(
  fetchImpl: typeof fetch,
  url: string,
  sleep: (ms: number) => Promise<void>,
  controle?: { aguardar: () => Promise<void>; limitar: (ms: number) => void },
): Promise<Json> {
  const retries = 3;
  for (let attempt = 0; ; attempt += 1) {
    await controle?.aguardar();
    try {
      const response = await fetchImpl(url, {
        headers: { accept: 'application/json', 'user-agent': 'LicitAIPro/1.0 (coleta PNCP)' },
        signal: AbortSignal.timeout(30_000),
      });
      if (response.status === 204) return { data: [], totalPaginas: 0, paginasRestantes: 0 };
      if (!response.ok) {
        const retryAfter = esperaPedida(response.headers.get('retry-after'));
        await response.body?.cancel().catch(() => undefined);
        throw new SourceError(
          `PNCP respondeu HTTP ${response.status}`,
          response.status,
          retryAfter,
        );
      }
      const body: unknown = await response.json();
      if (!isObject(body) || !Array.isArray(body.data))
        throw new SourceError('PNCP devolveu uma resposta sem lista de registros válida', null);
      return body;
    } catch (error) {
      const sourceError =
        error instanceof SourceError
          ? error
          : new SourceError(
              `falha ao falar com o PNCP (${error instanceof Error ? error.message : 'erro'})`,
              null,
            );
      const retryable =
        sourceError.status === null || [429, 500, 502, 503, 504].includes(sourceError.status);
      const espera =
        sourceError.status === 429
          ? Math.max(sourceError.retryAfterMs ?? 0, 10_000 * 2 ** attempt)
          : Math.max(sourceError.retryAfterMs ?? 0, 1000 * 2 ** attempt);
      if (sourceError.status === 429) controle?.limitar(espera);
      // Esperas excessivas ficam para a próxima rodada; não prender indefinidamente o coletor.
      if (!retryable || attempt >= retries || espera > 120_000) throw sourceError;
      await sleep(espera);
    }
  }
}

/**
 * Uma rodada de coleta. Segura contra duas execuções ao mesmo tempo (trava no banco) e contra
 * ausência da conta da plataforma (sem ela não há onde gravar o catálogo).
 */
export async function runPncpSync(
  deps: PncpSyncDeps,
  options: PncpSyncOptions,
): Promise<PncpSyncResult> {
  const { pool, config } = deps;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const sleep = deps.sleep ?? defaultSleep;
  const pause = deps.pauseMs ?? 300;
  const now = (deps.now ?? (() => new Date()))();
  const dias = Math.min(30, Math.max(1, options.dias ?? config.pncpSyncDays));
  const modalidades = options.modalidades?.length
    ? options.modalidades
    : config.pncpSyncModalidades;
  const maxPaginas = Math.min(200, Math.max(1, options.maxPaginas ?? config.pncpSyncMaxPages));
  const persistirCobertura =
    options.origem === 'agendada' ||
    options.origem === 'acesso' ||
    options.reconciliarPendencias === true;
  const fim = pncpDate(now);
  const inicio = pncpDate(new Date(now.getTime() - (dias - 1) * 86_400_000));

  const result: PncpSyncResult = {
    skipped: false,
    status: 'ok',
    janela_inicio: isoDay(inicio),
    janela_fim: isoDay(fim),
    modalidades,
    paginas: 0,
    lidos: 0,
    inseridos: 0,
    atualizados: 0,
    ignorados: 0,
    erros: 0,
    ultimo_erro: null,
  };

  const lock = await pool.connect();
  let runId: string | null = null;
  try {
    const locked = await lock.query<{ ok: boolean }>(
      'SELECT pg_try_advisory_lock(hashtextextended($1, 0)) AS ok',
      [LOCK_KEY],
    );
    if (!locked.rows[0]?.ok) return { ...result, skipped: true };

    const wanted = deps.tenantId ?? config.pncpSyncTenantId ?? null;
    const catalogo = await pool.query<{ id: string }>(
      `SELECT id FROM plataforma_tenants WHERE ($1::uuid IS NULL OR id = $1::uuid)
        ORDER BY created_at, id LIMIT 1`,
      [wanted],
    );
    const tenantId = catalogo.rows[0]?.id;
    if (!tenantId) {
      return {
        ...result,
        status: 'sem_catalogo',
        ultimo_erro:
          'Nenhuma conta da plataforma cadastrada: crie a conta de Administração primeiro.',
      };
    }

    // Com a trava exclusiva obtida, nenhuma outra rodada do coletor está ativa. Apenas
    // finalize registros órfãos de crash/redeploy, preservando o progresso já gravado.
    await pool.query(`UPDATE coleta_pncp_execucoes
       SET finalizado_em = now(), status = CASE WHEN lidos > 0 THEN 'parcial' ELSE 'erro' END,
           erros = erros + 1, ultimo_erro = 'Rodada interrompida antes de concluir; retomar/reprocessar a cobertura.'
       WHERE status = 'rodando'`);
    const started = await pool.query<{ id: string }>(
      `INSERT INTO coleta_pncp_execucoes (origem, janela_inicio, janela_fim, modalidades)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [options.origem, result.janela_inicio, result.janela_fim, modalidades],
    );
    runId = started.rows[0]?.id ?? null;
    if (persistirCobertura) {
      // Registre todas as janelas antes de consultar a fonte: um 429 pode interromper
      // a rodada antes das outras tarefas começarem, inclusive na virada do dia.
      const chaves = ['publicacao', 'atualizacao'].flatMap((feed) =>
        modalidades.flatMap((modalidade) =>
          coverageDays(inicio, fim).map(
            (day) => `${PREFIXO_COBERTURA}${tenantId}:${feed}:${modalidade}:${day}`,
          ),
        ),
      );
      await pool.query(
        `INSERT INTO cache_fontes (chave, valor, expira_em)
         SELECT chave, $2, 'infinity'::timestamptz FROM unnest($1::text[]) AS chave
         ON CONFLICT (chave) DO NOTHING`,
        [chaves, JSON.stringify(newCoverage())],
      );
      // A v1 não tinha evidência que permitisse confiar na próxima página. Reabra
      // as janelas ainda registradas, desde a página 1, inclusive após o upgrade.
      const legacy = await pool.query<{ chave: string }>(
        'SELECT chave FROM cache_fontes WHERE chave LIKE $1',
        [`pncp:cursor:v1:${tenantId}:%`],
      );
      for (const { chave } of legacy.rows) {
        const match = /:(\d{8}):(\d{8}):(publicacao|atualizacao):(\d+)$/.exec(chave);
        if (!match) continue;
        const [, de, ate, feed, mod] = match;
        const days = coverageDays(de!, ate!);
        if (days.length === 0 || days.length > 30) continue;
        await pool.query(
          `WITH reabertas AS (
            INSERT INTO cache_fontes (chave, valor, expira_em)
            SELECT chave, $2, 'infinity'::timestamptz FROM unnest($1::text[]) AS chave
            ON CONFLICT (chave) DO NOTHING
          )
          DELETE FROM cache_fontes WHERE chave = $3`,
          [
            days.map((day) => `${PREFIXO_COBERTURA}${tenantId}:${feed}:${mod}:${day}`),
            JSON.stringify(newCoverage()),
            chave,
          ],
        );
      }
    }

    const fail = (error: unknown, scope: string) => {
      result.erros += 1;
      result.ultimo_erro =
        `${scope}: ${error instanceof Error ? error.message : 'erro desconhecido'}`.slice(0, 500);
    };

    // A limitação é compartilhada pelas tarefas da mesma rodada, para que os outros
    // feeds não insistam enquanto uma requisição recebeu HTTP 429.
    let limitarAte = 0;
    let suspender = false;
    const controle = {
      aguardar: async () => {
        if (suspender) throw new SourceError('PNCP temporariamente limitado (HTTP 429)', 429);
        const restante = limitarAte - Date.now();
        if (restante > 0) await sleep(restante);
        if (suspender) throw new SourceError('PNCP temporariamente limitado (HTTP 429)', 429);
      },
      limitar: (ms: number) => {
        limitarAte = Math.max(limitarAte, Date.now() + ms);
        if (ms > 120_000) suspender = true;
      },
    };
    /** Lê e grava uma página idempotente antes de qualquer avanço do checkpoint. */
    const lerPagina = async (
      feed: 'publicacao' | 'atualizacao',
      modalidade: number,
      de: string,
      ate: string,
      pagina: number,
    ) => {
      const query = new URLSearchParams({
        dataInicial: de,
        dataFinal: ate,
        codigoModalidadeContratacao: String(modalidade),
        pagina: String(pagina),
        tamanhoPagina: String(PAGE_SIZE),
      });
      const body = await getJson(
        fetchImpl,
        `${config.pncpBaseUrl}/v1/contratacoes/${feed}?${query}`,
        sleep,
        controle,
      );
      result.paginas += 1;
      const rows = Array.isArray(body.data) ? body.data : [];
      const normalized = new Map<string, PncpEdital>();
      for (const row of rows) {
        const item = normalizePncp(row);
        if (item) normalized.set(item.id_externo, item);
        else result.ignorados += 1;
      }
      result.lidos += rows.length;
      if (normalized.size) {
        const saved = await withTenant(pool, { tenantId, userId: NIL_UUID }, async (client) => {
          // Serializa a escrita das páginas concorrentes para que uma versão mais
          // antiga, lida durante a reconciliação, não sobrescreva outra mais recente.
          await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
            `pncp:gravar:${tenantId}`,
          ]);
          const written = await client.query<{ inseridos: number; atualizados: number }>(
            `SELECT inseridos, atualizados FROM coleta_gravar_editais(
              COALESCE(
                (SELECT jsonb_agg(registro)
                   FROM jsonb_array_elements($1::jsonb) AS registro
                  WHERE NOT EXISTS (
                    SELECT 1 FROM editais e
                     WHERE e.tenant_id = $2::uuid AND e.fonte = 'pncp'
                       AND e.id_externo = registro->>'id_externo'
                       AND e.data_atualizacao > (registro->>'data_atualizacao')::timestamptz
                  )), '[]'::jsonb
              )
            )`,
            [JSON.stringify([...normalized.values()]), tenantId],
          );
          return written.rows[0] ?? { inseridos: 0, atualizados: 0 };
        });
        result.inseridos += saved.inseridos;
        result.atualizados += saved.atualizados;
      }
      if (runId) {
        await pool
          .query(
            `UPDATE coleta_pncp_execucoes
                SET paginas = $2, lidos = $3, inseridos = $4, atualizados = $5
              WHERE id = $1 AND status = 'rodando'`,
            [runId, result.paginas, result.lidos, result.inseridos, result.atualizados],
          )
          .catch(() => undefined);
      }
      return {
        info: pageInfo(body, pagina, rows.length),
        fingerprint: sha(JSON.stringify(sortKeys(rows))),
        length: rows.length,
      };
    };

    const coletarJanela = async (
      feed: 'publicacao' | 'atualizacao',
      modalidade: number,
      de: string,
      ate: string,
      quota: number,
      chave?: string,
    ): Promise<number> => {
      const scope = `${feed} modalidade ${modalidade} ${isoDay(de)}${de === ate ? '' : ' a ' + isoDay(ate)}`;
      let state = newCoverage();
      const gravarCursor = async (value: CoverageState | null) => {
        if (!chave) return;
        if (value === null) {
          await pool.query('DELETE FROM cache_fontes WHERE chave = $1', [chave]);
        } else {
          // Pendência operacional pública não expira silenciosamente pela limpeza do cache.
          // A chave é removida depois de uma cobertura observada coerente.
          await pool.query(
            `INSERT INTO cache_fontes (chave, valor, expira_em)
               VALUES ($1, $2, 'infinity'::timestamptz)
               ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor, expira_em = EXCLUDED.expira_em`,
            [chave, JSON.stringify(value)],
          );
        }
      };
      try {
        if (chave) {
          const anterior = await pool.query<{ valor: string }>(
            'SELECT valor FROM cache_fontes WHERE chave = $1',
            [chave],
          );
          state = readCoverage(anterior.rows[0]?.valor);
          // Registre inclusive uma janela que falhar logo na primeira requisição.
          await gravarCursor(state);
        }
      } catch (error) {
        fail(error, 'checkpoint ' + scope);
        return 0;
      }
      const resumed = state.next > 1;
      let used = 0;
      try {
        // Atualiza a frente enquanto continua a cauda. A sondagem conta no orçamento;
        // com quota 1, prioriza o progresso e exige duas leituras segmentadas convergentes.
        if (resumed && quota > 1 && !suspender) {
          // Debite a tentativa mesmo se a fonte ou a gravação falhar.
          used++;
          const head = await lerPagina(feed, modalidade, de, ate, 1);
          if (!headMatches(state, head.info, head.fingerprint)) {
            state = { ...state, consistent: false };
            await gravarCursor(state);
          }
          await sleep(pause);
        }
        while (used < quota && !suspender) {
          const pagina = state.next;
          used++;
          const page = await lerPagina(feed, modalidade, de, ate, pagina);
          state = advanceCoverage(state, pagina, page.info, page.fingerprint, page.length);
          if (page.info.done) {
            const finished = finishCoverage(state, resumed);
            await gravarCursor(finished.settled ? null : finished.next);
            if (!finished.settled) fail(new Error(finished.reason!), scope);
            return used;
          }
          await gravarCursor(state);
          if (used < quota) await sleep(pause);
        }
        if (!suspender) {
          fail(
            new Error(
              chave
                ? 'orçamento de páginas atingido; progresso preservado para reconciliação diária'
                : 'limite de páginas atingido; há registros restantes',
            ),
            scope,
          );
        }
      } catch (error) {
        if (error instanceof SourceError && error.status === 429) suspender = true;
        fail(error, scope + ' página ' + state.next);
      }
      return used;
    };

    /** Em rodadas agendadas, o dia é a menor janela pública disponível neste endpoint.
     * Rápida e completa compartilham o mesmo progresso diário. Nenhuma janela antiga
     * desaparece à meia-noite: a completa atende também a pendência mais antiga por feed/modalidade.
     * Reservamos a quota de todos os dias planejados; a sobra real passa às janelas seguintes.
     * Outras pendências antigas só avançam com saldo, e o teto continua igual ao anterior.
     */
    const coletar = async (feed: 'publicacao' | 'atualizacao', modalidade: number) => {
      if (!persistirCobertura) {
        await coletarJanela(feed, modalidade, inicio, fim, maxPaginas);
        return;
      }
      const prefix = `${PREFIXO_COBERTURA}${tenantId}:${feed}:${modalidade}:`;
      const diasPlano = coverageDays(inicio, fim);
      let historicos: string[] = [];
      if (options.reconciliarPendencias ?? dias > 1) {
        try {
          const older = await pool.query<{ chave: string }>(
            `SELECT chave FROM cache_fontes
              WHERE chave LIKE $1 AND chave < $2 AND length(chave) = length($2)
                AND right(chave, 8) ~ '^[0-9]{8}$'
              ORDER BY chave LIMIT $3`,
            [prefix + '%', prefix + inicio, 31 - diasPlano.length],
          );
          historicos = older.rows.map((row) => row.chave.slice(-8));
          const day = historicos.shift();
          if (day) diasPlano.push(day);
        } catch (error) {
          fail(error, 'seleção de pendências históricas ' + feed + ' modalidade ' + modalidade);
        }
      }
      const budget = Math.max(maxPaginas, diasPlano.length);
      const each = Math.floor(budget / diasPlano.length);
      const extra = budget % diasPlano.length;
      let saldo = 0;
      for (const [i, day] of diasPlano.entries()) {
        if (suspender) return;
        const quota = each + (i < extra ? 1 : 0) + saldo;
        const usado = await coletarJanela(feed, modalidade, day, day, quota, prefix + day);
        saldo = quota - usado;
        await sleep(pause);
      }
      // Não reabrir dias concluídos nem gastar o orçamento reservado aos dias correntes.
      // No máximo 31 dias ao todo e nunca mais que o orçamento efetivo original.
      for (const day of historicos) {
        if (suspender || saldo <= 0) return;
        saldo -= await coletarJanela(feed, modalidade, day, day, saldo, prefix + day);
        await sleep(pause);
      }
    };

    // As consultas (feed × modalidade) correm em paralelo, em número limitado, para a rodada
    // terminar logo sem sobrecarregar o PNCP. Cada uma continua lendo suas páginas em ordem.
    const tarefas: Array<() => Promise<void>> = [];
    for (const feed of ['publicacao', 'atualizacao'] as const) {
      for (const modalidade of modalidades) {
        tarefas.push(async () => {
          await coletar(feed, modalidade);
          await sleep(pause);
        });
      }
    }
    const trabalhadores = Math.max(1, Math.min(deps.concurrency ?? config.pncpSyncConcurrency, 6));
    let proxima = 0;
    await Promise.all(
      Array.from({ length: Math.min(trabalhadores, tarefas.length) }, async () => {
        while (!suspender && proxima < tarefas.length) {
          const tarefa = tarefas[proxima];
          proxima += 1;
          await tarefa?.();
        }
      }),
    );

    if (persistirCobertura && result.erros === 0) {
      const pending = await pool.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM cache_fontes WHERE chave LIKE $1 AND split_part(chave, ':', 6) = ANY($2::text[])`,
        [`${PREFIXO_COBERTURA}${tenantId}:%`, modalidades.map(String)],
      );
      if ((pending.rows[0]?.total ?? 0) > 0)
        fail(new Error('há janelas diárias pendentes de reconciliação; a coleta continua'), 'PNCP');
    }
    if (suspender && result.erros === 0)
      fail(new Error('rodada interrompida por limitação da fonte'), 'PNCP');
    if (suspender) result.tentar_apos_ms = Math.max(60_000, limitarAte - Date.now());
    result.status =
      result.erros === 0 ? 'ok' : result.paginas > 0 && result.lidos > 0 ? 'parcial' : 'erro';
    return result;
  } catch (error) {
    result.erros += 1;
    result.status = 'erro';
    result.ultimo_erro = (error instanceof Error ? error.message : 'erro desconhecido').slice(
      0,
      500,
    );
    return result;
  } finally {
    try {
      if (runId) {
        await pool.query(
          `UPDATE coleta_pncp_execucoes
              SET finalizado_em = now(), status = $2, paginas = $3, lidos = $4, inseridos = $5,
                  atualizados = $6, ignorados = $7, erros = $8, ultimo_erro = $9
            WHERE id = $1`,
          [
            runId,
            result.status === 'sem_catalogo' ? 'erro' : result.status,
            result.paginas,
            result.lidos,
            result.inseridos,
            result.atualizados,
            result.ignorados,
            result.erros,
            result.ultimo_erro,
          ],
        );
      }
      await lock.query('SELECT pg_advisory_unlock(hashtextextended($1, 0))', [LOCK_KEY]);
    } finally {
      lock.release();
    }
  }
}

/**
 * Agenda a coleta em dois ritmos: uma rodada rápida (só hoje, poucas páginas, a cada
 * `PNCP_SYNC_FAST_MINUTES`) para o sistema acompanhar o PNCP de perto, e uma rodada completa
 * (janela de vários dias) a cada `PNCP_SYNC_INTERVAL_MINUTES` para fechar qualquer lacuna.
 * Nunca rodam ao mesmo tempo. A primeira rodada, completa, sai 1 minuto depois do início.
 */
export function startPncpSync(deps: PncpSyncDeps, log: (message: string) => void): () => void {
  const { config } = deps;
  const rapidaMs = config.pncpSyncFastMinutes * 60_000;
  const completaMs = config.pncpSyncIntervalMinutes * 60_000;
  let running = false;
  let ultimaCompleta = 0;
  let tentarApos = 0;
  const tick = (): void => {
    if (running || Date.now() < tentarApos) return;
    const completa = rapidaMs === 0 || Date.now() - ultimaCompleta >= completaMs;
    running = true;
    if (completa) ultimaCompleta = Date.now();
    runPncpSync(
      deps,
      completa
        ? { origem: 'agendada', reconciliarPendencias: true }
        : { origem: 'agendada', dias: 1, maxPaginas: 20, reconciliarPendencias: false },
    )
      .then((result) => {
        if (result.tentar_apos_ms) tentarApos = Date.now() + result.tentar_apos_ms;
        if (!result.skipped) {
          if (result.inseridos > 0 || result.atualizados > 0) deps.onRound?.(result);
          // Rodada rápida sem novidade não gera linha de log: só aparece quando há algo a contar.
          if (completa || result.inseridos > 0 || result.atualizados > 0 || result.erros > 0)
            log(
              `coleta pncp (${completa ? 'completa' : 'rápida'}): ${result.status} — ${result.lidos} lidos, ${result.inseridos} novos, ${result.atualizados} atualizados, ${result.erros} erro(s)${result.ultimo_erro ? ` (${result.ultimo_erro})` : ''}`,
            );
        }
      })
      .catch((error: unknown) =>
        log(`coleta pncp: falha na rodada (${error instanceof Error ? error.message : 'erro'})`),
      )
      .finally(() => {
        running = false;
      });
  };
  const first = setTimeout(tick, 60_000);
  const timer = setInterval(tick, rapidaMs > 0 ? Math.min(rapidaMs, completaMs) : completaMs);
  first.unref();
  timer.unref();
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}
