import type { Instrumento } from './contratos-lib';
export const TIPOS_EXECUCAO = {
  entrega: 'Entrega',
  medicao: 'Medição',
  recebimento: 'Recebimento',
} as const;
export const STATUS_EXECUCAO = {
  previsto: 'Previsto',
  realizado: 'Realizado',
  cancelado: 'Cancelado',
} as const;
export type TipoExecucao = keyof typeof TIPOS_EXECUCAO;
export type StatusExecucao = keyof typeof STATUS_EXECUCAO;
export type Registro = {
  id: string;
  tipo: TipoExecucao;
  status: StatusExecucao;
  descricao: string;
  referencia: string | null;
  data_prevista: string | null;
  data_realizada: string | null;
  valor_centavos: number | null;
  versao: number;
  updated_at: string;
};
export type ResumoExecucao = {
  instrumento: Pick<Instrumento, 'id' | 'tipo' | 'numero' | 'objeto' | 'status' | 'orgao'>;
  hoje: string;
  totais: {
    total: number;
    previstos: number;
    realizados: number;
    cancelados: number;
    atrasados: number;
    proximos: number;
    sem_data: number;
    recebimentos: number;
    recebido_centavos: string;
  };
  filtro: { total: number; pagina: number; paginas: number; limite: 25 };
  data: Registro[];
};
export type FiltroExecucao = {
  tipo: '' | TipoExecucao;
  status: '' | StatusExecucao;
  pagina: number;
};
export function caminhoExecucao(id: string, f?: FiltroExecucao) {
  const path = '/opportunities/contratos/' + encodeURIComponent(id) + '/execucao';
  if (!f) return path;
  const q = new URLSearchParams({ pagina: String(f.pagina) });
  if (f.tipo) q.set('tipo', f.tipo);
  if (f.status) q.set('status', f.status);
  return path + '?' + q.toString();
}
export function valorRecebido(centavos: string): string {
  if (!/^\d+$/.test(centavos)) return '—';
  const n = BigInt(centavos);
  return (
    'R$ ' +
    new Intl.NumberFormat('pt-BR').format(n / 100n) +
    ',' +
    (n % 100n).toString().padStart(2, '0')
  );
}
export function alertaPrazo(
  r: Pick<Registro, 'status' | 'data_prevista'>,
  hoje: string,
): string | null {
  if (r.status !== 'previsto') return null;
  if (!r.data_prevista) return 'Sem data prevista';
  if (r.data_prevista < hoje) return 'Data prevista ultrapassada';
  const dias = (Date.parse(r.data_prevista) - Date.parse(hoje)) / 86400000;
  return dias === 0 ? 'Previsto para hoje' : dias <= 7 ? `Previsto em ${dias} dia(s)` : null;
}
const n = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const dataCivil = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
export function resumoExecucaoValido(r: ResumoExecucao, id: string) {
  if (
    !r?.instrumento ||
    r.instrumento.id !== id ||
    !r.totais ||
    !r.filtro ||
    !Array.isArray(r.data) ||
    !dataCivil(r.hoje)
  )
    return false;
  const t = r.totais,
    f = r.filtro;
  return (
    [
      t.total,
      t.previstos,
      t.realizados,
      t.cancelados,
      t.atrasados,
      t.proximos,
      t.sem_data,
      t.recebimentos,
      f.total,
      f.pagina,
      f.paginas,
    ].every(n) &&
    typeof t.recebido_centavos === 'string' &&
    /^\d+$/.test(t.recebido_centavos) &&
    t.previstos + t.realizados + t.cancelados === t.total &&
    t.atrasados + t.proximos + t.sem_data <= t.previstos &&
    t.recebimentos <= t.realizados &&
    (t.recebimentos === 0 ? t.recebido_centavos === '0' : BigInt(t.recebido_centavos) > 0n) &&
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
        typeof i.descricao === 'string' &&
        Object.hasOwn(TIPOS_EXECUCAO, i.tipo) &&
        Object.hasOwn(STATUS_EXECUCAO, i.status) &&
        n(i.versao) &&
        i.versao > 0 &&
        (i.valor_centavos === null || (n(i.valor_centavos) && i.valor_centavos <= 999999999999)) &&
        (i.data_prevista === null || dataCivil(i.data_prevista)) &&
        (i.status === 'realizado' ? dataCivil(i.data_realizada) : i.data_realizada === null),
    )
  );
}
