import type { Instrumento } from './contratos-lib';
export const TIPOS_ALTERACAO = {
  aditivo: 'Aditivo',
  prorrogacao: 'Prorrogação',
  renovacao: 'Renovação',
} as const;
export const STATUS_ALTERACAO = {
  em_analise: 'Em análise',
  formalizado: 'Formalizado (registro)',
  cancelado: 'Cancelado',
} as const;
export type TipoAlteracao = keyof typeof TIPOS_ALTERACAO;
export type StatusAlteracao = keyof typeof STATUS_ALTERACAO;
export type Alteracao = {
  id: string;
  tipo: TipoAlteracao;
  referencia: string;
  descricao: string;
  status: StatusAlteracao;
  data_prevista: string | null;
  data_formalizacao: string | null;
  fim_anterior: string | null;
  fim_novo: string | null;
  valor_anterior_centavos: number | null;
  valor_novo_centavos: number | null;
  motivo_cancelamento: string | null;
  cancelado_em: string | null;
  versao: number;
};
export type FiltroAlteracao = {
  tipo: TipoAlteracao | '';
  status: StatusAlteracao | '';
  pagina: number;
};
export type ResumoAlteracoes = {
  instrumento: Pick<
    Instrumento,
    'id' | 'tipo' | 'numero' | 'objeto' | 'status' | 'fim' | 'valor_centavos'
  >;
  hoje: string;
  totais: {
    total: number;
    em_analise: number;
    formalizados: number;
    cancelados: number;
    atrasados: number;
    proximos: number;
    sem_data: number;
  };
  filtro: { total: number; pagina: number; paginas: number; limite: 25 };
  data: Alteracao[];
};
export function caminhoAlteracoes(id: string, f?: FiltroAlteracao) {
  const base = '/opportunities/contratos/' + encodeURIComponent(id) + '/alteracoes';
  if (!f) return base;
  const p = new URLSearchParams({ pagina: String(f.pagina) });
  if (f.tipo) p.set('tipo', f.tipo);
  if (f.status) p.set('status', f.status);
  return base + '?' + p.toString();
}
export function prazoAlteracao(r: Pick<Alteracao, 'status' | 'data_prevista'>, hoje: string) {
  if (r.status !== 'em_analise') return null;
  if (!r.data_prevista) return 'Sem data prevista';
  if (r.data_prevista < hoje) return 'Data prevista ultrapassada';
  const dias = (Date.parse(r.data_prevista) - Date.parse(hoje)) / 86400000;
  return dias === 0 ? 'Previsto para hoje' : dias <= 30 ? `Previsto em ${dias} dia(s)` : null;
}
export function diferencaValor(
  r: Pick<Alteracao, 'valor_anterior_centavos' | 'valor_novo_centavos'>,
) {
  return r.valor_anterior_centavos === null || r.valor_novo_centavos === null
    ? null
    : r.valor_novo_centavos - r.valor_anterior_centavos;
}
export function dataHoraCancelamento(v: string | null) {
  if (!v) return '—';
  const d = new Date(v);
  if (!Number.isFinite(d.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(d);
}
export function editavel(r: Pick<Alteracao, 'status'>) {
  return r.status === 'em_analise';
}
export function cancelavel(r: Pick<Alteracao, 'status'>) {
  return r.status !== 'cancelado';
}
const n = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const money = (v: unknown) => v === null || (n(v) && Number(v) <= 999999999999);
const civil = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
export function resumoAlteracoesValido(r: ResumoAlteracoes, id: string) {
  if (
    !r?.instrumento ||
    r.instrumento.id !== id ||
    !r.totais ||
    !r.filtro ||
    !Array.isArray(r.data) ||
    !civil(r.hoje)
  )
    return false;
  const t = r.totais,
    f = r.filtro;
  return (
    [
      t.total,
      t.em_analise,
      t.formalizados,
      t.cancelados,
      t.atrasados,
      t.proximos,
      t.sem_data,
      f.total,
      f.pagina,
      f.paginas,
    ].every(n) &&
    t.em_analise + t.formalizados + t.cancelados === t.total &&
    t.atrasados + t.proximos + t.sem_data <= t.em_analise &&
    f.limite === 25 &&
    f.pagina >= 1 &&
    f.pagina <= f.paginas &&
    f.total <= t.total &&
    f.paginas === Math.max(1, Math.ceil(f.total / 25)) &&
    r.data.length === Math.min(25, Math.max(0, f.total - (f.pagina - 1) * 25)) &&
    r.data.every(
      (i) =>
        i &&
        typeof i.id === 'string' &&
        typeof i.referencia === 'string' &&
        typeof i.descricao === 'string' &&
        Object.hasOwn(TIPOS_ALTERACAO, i.tipo) &&
        Object.hasOwn(STATUS_ALTERACAO, i.status) &&
        n(i.versao) &&
        i.versao > 0 &&
        (i.data_prevista === null || civil(i.data_prevista)) &&
        (i.data_formalizacao === null || civil(i.data_formalizacao)) &&
        (i.status !== 'formalizado' || civil(i.data_formalizacao)) &&
        (i.status !== 'em_analise' || i.data_formalizacao === null) &&
        ((i.fim_anterior === null && i.fim_novo === null) ||
          (civil(i.fim_anterior) && civil(i.fim_novo))) &&
        money(i.valor_anterior_centavos) &&
        money(i.valor_novo_centavos) &&
        (i.valor_anterior_centavos === null) === (i.valor_novo_centavos === null) &&
        (i.status === 'cancelado'
          ? typeof i.motivo_cancelamento === 'string' && typeof i.cancelado_em === 'string'
          : i.motivo_cancelamento === null && i.cancelado_em === null),
    )
  );
}
