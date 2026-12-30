import {
  carteiraValida,
  caminhoCarteira,
  type Carteira,
  type FiltroCarteira,
} from './carteira-lib';

export const DIMENSOES = [
  { id: 'uf', rotulo: 'Por UF' },
  { id: 'modalidade', rotulo: 'Por modalidade' },
  { id: 'orgao', rotulo: 'Por órgão contratante' },
] as const;
export type Dimensao = (typeof DIMENSOES)[number]['id'];
export type FiltroEstrategia = {
  dimensao: Dimensao;
  grupo: string;
  paginaGrupos: number;
};
export const estrategiaInicial = (dimensao: Dimensao): FiltroEstrategia => ({
  dimensao,
  grupo: '',
  paginaGrupos: 1,
});

export type GrupoEstrategico = {
  grupo: string;
  rotulo: string;
  total: number;
  etapas_nao_finais: number;
  propostas: number;
  ganhas: number;
  perdidas: number;
  arquivadas: number;
  sem_decisao: number;
};

export type Estrategia = {
  dimensao: Dimensao;
  grupo: string | null;
  rotulo_grupo: string | null;
  total_grupo: number;
  sem_dados: number;
  pagina: number;
  limite: number;
  total_grupos: number;
  paginas: number;
  grupos: GrupoEstrategico[];
};
export type CarteiraEstrategica = Omit<Carteira, 'data'> & {
  estado: 'pronto';
  estrategia: Estrategia;
  data: Array<Carteira['data'][number] & { grupo: string }>;
};
export type RespostaCarteira = Carteira | CarteiraEstrategica | { estado: 'sem_empresa' };

export function caminhoEstrategia(filtro: FiltroCarteira, estrategia: FiltroEstrategia | null) {
  if (!estrategia) return caminhoCarteira(filtro);
  const params = new URLSearchParams({
    dimensao: estrategia.dimensao,
    pagina: String(filtro.pagina),
    pagina_grupos: String(estrategia.paginaGrupos),
  });
  if (estrategia.grupo) params.set('grupo', estrategia.grupo);
  if (filtro.status) params.set('status', filtro.status);
  if (filtro.decisao) params.set('decisao', filtro.decisao);
  return '/opportunities/carteira/estrategia?' + params.toString();
}

const count = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const chaveValida = (dimensao: Dimensao, chave: unknown): chave is string =>
  typeof chave === 'string' &&
  (chave === 'sem_dados' ||
    (dimensao === 'uf'
      ? /^[A-Z]{2}$/.test(chave)
      : dimensao === 'orgao'
        ? /^[0-9]{14}$/.test(chave)
        : /^[1-9][0-9]{0,9}$/.test(chave) && Number(chave) <= 2147483647));

/** Valida a fotografia, inclusive a associação dos registros ao grupo selecionado. */
export function carteiraEstrategicaValida(
  data: RespostaCarteira,
  filtro: FiltroCarteira,
  pedido: FiltroEstrategia,
): data is CarteiraEstrategica {
  if (
    !data ||
    !('estado' in data) ||
    data.estado !== 'pronto' ||
    !('estrategia' in data) ||
    !carteiraValida(data, filtro)
  )
    return false;
  const e = data.estrategia;
  if (
    !e ||
    e.dimensao !== pedido.dimensao ||
    e.grupo !== (pedido.grupo || null) ||
    !Array.isArray(e.grupos) ||
    ![e.total_grupo, e.sem_dados, e.pagina, e.limite, e.total_grupos, e.paginas].every(count) ||
    e.limite !== 10 ||
    e.total_grupos > data.totais.total ||
    e.paginas !== Math.max(1, Math.ceil(e.total_grupos / e.limite)) ||
    e.pagina !== Math.min(pedido.paginaGrupos, e.paginas) ||
    e.grupos.length !==
      Math.min(e.limite, Math.max(0, e.total_grupos - (e.pagina - 1) * e.limite)) ||
    e.sem_dados > data.totais.total ||
    e.total_grupo > data.totais.total ||
    e.total_grupo < data.filtro.total ||
    (e.grupo === null && (e.total_grupo !== data.totais.total || e.rotulo_grupo !== null)) ||
    (e.grupo !== null &&
      (!chaveValida(e.dimensao, e.grupo) ||
        (e.total_grupo > 0
          ? typeof e.rotulo_grupo !== 'string' || !e.rotulo_grupo.trim()
          : e.rotulo_grupo !== null)))
  )
    return false;
  if (new Set(e.grupos.map((g) => g?.grupo)).size !== e.grupos.length) return false;
  if (
    !e.grupos.every(
      (g) =>
        g &&
        chaveValida(e.dimensao, g.grupo) &&
        typeof g.rotulo === 'string' &&
        Boolean(g.rotulo.trim()) &&
        [
          g.total,
          g.etapas_nao_finais,
          g.propostas,
          g.ganhas,
          g.perdidas,
          g.arquivadas,
          g.sem_decisao,
        ].every(count) &&
        g.total > 0 &&
        g.total <= data.totais.total &&
        g.propostas <= g.etapas_nao_finais &&
        g.sem_decisao <= g.total &&
        g.etapas_nao_finais + g.ganhas + g.perdidas + g.arquivadas === g.total &&
        (g.grupo !== 'sem_dados' || g.total === e.sem_dados) &&
        (g.grupo !== e.grupo || (g.total === e.total_grupo && g.rotulo === e.rotulo_grupo)),
    )
  )
    return false;
  if (
    e.grupos.reduce((s, g) => s + g.total, 0) > data.totais.total ||
    (e.total_grupos <= e.limite && e.grupos.reduce((s, g) => s + g.total, 0) !== data.totais.total)
  )
    return false;
  return data.data.every(
    (r) => chaveValida(e.dimensao, r.grupo) && (!e.grupo || r.grupo === e.grupo),
  );
}

/** A taxa é apenas descritiva e não aparece para grupos com poucas decisões finais. */
export const MIN_RESULTADOS_GRUPO = 5;
export function taxaGrupo(ganhas: number, perdidas: number): string | null {
  const total = ganhas + perdidas;
  return total < MIN_RESULTADOS_GRUPO
    ? null
    : ((100 * ganhas) / total).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%';
}
