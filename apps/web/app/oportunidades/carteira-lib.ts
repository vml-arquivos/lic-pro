import { STATUS_ORDER } from './pipeline-lib';

export type FiltroCarteira = {
  status: string;
  decisao: string;
  pagina: number;
};

export type Carteira = {
  gerado_em: string;
  totais: {
    total: number;
    etapas_nao_finais: number;
    propostas: number;
    ganhas: number;
    perdidas: number;
    arquivadas: number;
    participar: number;
    nao_participar: number;
    sem_decisao: number;
  };
  etapas: Record<string, number>;
  filtro: {
    status: string | null;
    decisao: string | null;
    pagina: number;
    limite: number;
    total: number;
    paginas: number;
  };
  data: Array<{
    id: string;
    status: string;
    decisao: string | null;
    titulo: string;
    orgao: string | null;
    uf: string | null;
    updated_at: string;
  }>;
};

export const FILTRO_INICIAL: FiltroCarteira = { status: '', decisao: '', pagina: 1 };

export function caminhoCarteira(filtro: FiltroCarteira): string {
  const params = new URLSearchParams({ pagina: String(filtro.pagina) });
  if (filtro.status) params.set('status', filtro.status);
  if (filtro.decisao) params.set('decisao', filtro.decisao);
  return '/opportunities/carteira?' + params.toString();
}

/** Só resultados registrados e resolvidos. Arquivadas e demais etapas não contam. */
export function taxaResultados(ganhas: number, perdidas: number): number | null {
  const total = ganhas + perdidas;
  return total === 0 ? null : (ganhas / total) * 100;
}

const count = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

/** Core anterior ou resposta incompleta não podem parecer uma carteira vazia. */
export function carteiraValida(data: Carteira, filtro: FiltroCarteira): boolean {
  if (!data || !data.totais || !data.etapas || !data.filtro || !Array.isArray(data.data))
    return false;
  const t = data.totais;
  const f = data.filtro;
  return (
    typeof data.gerado_em === 'string' &&
    Number.isFinite(Date.parse(data.gerado_em)) &&
    [
      t.total,
      t.etapas_nao_finais,
      t.propostas,
      t.ganhas,
      t.perdidas,
      t.arquivadas,
      t.participar,
      t.nao_participar,
      t.sem_decisao,
      f.pagina,
      f.paginas,
      f.total,
    ].every(count) &&
    t.etapas_nao_finais + t.ganhas + t.perdidas + t.arquivadas === t.total &&
    t.participar + t.nao_participar + t.sem_decisao === t.total &&
    Object.entries(data.etapas).every(
      ([key, value]) => STATUS_ORDER.some((status) => status === key) && count(value),
    ) &&
    Object.values(data.etapas).reduce((sum, value) => sum + value, 0) === t.total &&
    (data.etapas.ganha ?? 0) === t.ganhas &&
    (data.etapas.perdida ?? 0) === t.perdidas &&
    (data.etapas.arquivada ?? 0) === t.arquivadas &&
    (data.etapas.proposta ?? 0) === t.propostas &&
    f.status === (filtro.status || null) &&
    f.decisao === (filtro.decisao || null) &&
    f.limite === 25 &&
    f.total <= t.total &&
    f.paginas === Math.max(1, Math.ceil(f.total / f.limite)) &&
    f.pagina === Math.min(filtro.pagina, f.paginas) &&
    data.data.length === Math.min(f.limite, Math.max(0, f.total - (f.pagina - 1) * f.limite)) &&
    data.data.every(
      (r) =>
        r &&
        typeof r.id === 'string' &&
        typeof r.titulo === 'string' &&
        STATUS_ORDER.some((status) => status === r.status) &&
        (r.decisao === null || ['participar', 'nao_participar'].includes(r.decisao)) &&
        (!f.status || r.status === f.status) &&
        (!f.decisao ||
          (f.decisao === 'sem_decisao' ? r.decisao === null : r.decisao === f.decisao)),
    )
  );
}
