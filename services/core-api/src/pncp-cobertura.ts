import { createHash } from 'node:crypto';
import { z } from 'zod';

/** Estado público operacional: só hashes de páginas, contagens e progresso por dia/feed/modalidade. */
export const PREFIXO_COBERTURA = 'pncp:cursor:v2:';
const hashSchema = z.string().regex(/^[a-f0-9]{64}$/);
const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const stateSchema = z.object({
  next: z.number().int().min(1).max(1_000_000),
  hash: hashSchema,
  head: hashSchema.nullable(),
  last: hashSchema.nullable(),
  pages: count.nullable(),
  records: count.nullable(),
  read: count,
  consistent: z.boolean(),
  candidate: hashSchema.nullable(),
});
export type CoverageState = z.infer<typeof stateSchema>;
export type PageInfo = {
  done: boolean;
  pages: number | null;
  records: number | null;
};

export const sha = (value: string) => createHash('sha256').update(value).digest('hex');

export function newCoverage(candidate: string | null = null): CoverageState {
  return {
    next: 1,
    hash: sha(''),
    head: null,
    last: null,
    pages: null,
    records: null,
    read: 0,
    consistent: true,
    candidate,
  };
}

export function readCoverage(raw: string | undefined): CoverageState {
  if (!raw) return newCoverage();
  try {
    const parsed = stateSchema.parse(JSON.parse(raw));
    if (parsed.next > 1 && (!parsed.head || !parsed.last || parsed.pages === null))
      return newCoverage();
    if (parsed.next === 1 && (parsed.head || parsed.last || parsed.read !== 0))
      return newCoverage(parsed.candidate);
    return parsed;
  } catch {
    return newCoverage();
  }
}

function natural(value: unknown, field: string): number | null {
  if (value === null || value === undefined) return null;
  if (
    (typeof value !== 'number' && !(typeof value === 'string' && /^\d+$/.test(value))) ||
    !Number.isSafeInteger(Number(value)) ||
    Number(value) < 0
  )
    throw new Error('metadado de paginação inválido: ' + field);
  return Number(value);
}

/** Nunca inferir cobertura a partir de metadados ausentes, nem aceitar página trocada. */
export function pageInfo(body: Record<string, unknown>, page: number, length: number): PageInfo {
  const total = natural(body.totalPaginas, 'totalPaginas');
  const remaining = natural(body.paginasRestantes, 'paginasRestantes');
  const number = natural(body.numeroPagina, 'numeroPagina');
  const records = natural(body.totalRegistros, 'totalRegistros');
  if (number !== null && number !== page)
    throw new Error('PNCP devolveu número de página diferente');
  if (total === null && remaining === null) throw new Error('PNCP não informou a paginação');
  if (total !== null && remaining !== null && Math.max(total - page, 0) !== remaining)
    throw new Error('PNCP devolveu paginação contraditória');
  const pages = total ?? page + remaining!;
  if (!Number.isSafeInteger(pages) || pages > 1_000_000)
    throw new Error('PNCP devolveu total de páginas inválido');
  if (length === 0 && page < pages)
    throw new Error('PNCP devolveu página vazia antes do final informado');
  if (length > 0 && (pages === 0 || page > pages))
    throw new Error('PNCP devolveu registros além do final informado');
  return { done: page >= pages, pages, records };
}

export function headMatches(state: CoverageState, info: PageInfo, fingerprint: string): boolean {
  return state.head === fingerprint && state.pages === info.pages && state.records === info.records;
}

export function advanceCoverage(
  state: CoverageState,
  page: number,
  info: PageInfo,
  fingerprint: string,
  length: number,
): CoverageState {
  const consistent =
    state.consistent &&
    (page === 1 || (state.pages === info.pages && state.records === info.records)) &&
    !(page > 1 && length > 0 && state.last === fingerprint) &&
    !(page > 1 && page > (info.pages ?? 0));
  return {
    ...state,
    next: page + 1,
    hash: sha(state.hash + ':' + fingerprint),
    head: page === 1 ? fingerprint : state.head,
    last: fingerprint,
    pages: page === 1 ? info.pages : state.pages,
    records: page === 1 ? info.records : state.records,
    read: state.read + length,
    consistent,
  };
}

/** Uma varredura sem pausa pode fechar; uma retomada exige duas observações convergentes. */
export function finishCoverage(
  state: CoverageState,
  resumed: boolean,
): { settled: boolean; next: CoverageState; reason: string | null } {
  const coherent = state.consistent && (state.records === null || state.records === state.read);
  const fingerprint = coherent ? sha(state.hash + ':' + state.pages + ':' + state.read) : null;
  const settled = coherent && (!resumed || fingerprint === state.candidate);
  return {
    settled,
    next: newCoverage(settled ? null : fingerprint),
    reason: settled
      ? null
      : coherent
        ? 'varredura retomada; aguardando segunda leitura convergente da janela diária'
        : 'paginação mudou ou apresentou inconsistência; janela diária será reprocessada',
  };
}

/** Datas civis em UTC só para aritmética; os parâmetros continuam dias de Brasília. */
export function coverageDays(inicio: string, fim: string): string[] {
  const day = (compact: string) =>
    new Date(
      compact.slice(0, 4) + '-' + compact.slice(4, 6) + '-' + compact.slice(6, 8) + 'T00:00:00Z',
    );
  const first = day(inicio);
  const last = day(fim);
  const result: string[] = [];
  for (let t = last.getTime(); t >= first.getTime() && result.length <= 30; t -= 86_400_000) {
    result.push(new Date(t).toISOString().slice(0, 10).replace(/-/g, ''));
  }
  return result;
}
