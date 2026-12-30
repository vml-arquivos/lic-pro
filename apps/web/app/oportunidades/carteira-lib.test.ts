import { describe, expect, it } from 'vitest';
import {
  caminhoCarteira,
  carteiraValida,
  FILTRO_INICIAL,
  taxaResultados,
  type Carteira,
} from './carteira-lib';

const empty: Carteira = {
  gerado_em: '2026-12-29T20:00:00Z',
  totais: {
    total: 0,
    etapas_nao_finais: 0,
    propostas: 0,
    ganhas: 0,
    perdidas: 0,
    arquivadas: 0,
    participar: 0,
    nao_participar: 0,
    sem_decisao: 0,
  },
  etapas: {},
  filtro: { status: null, decisao: null, pagina: 1, limite: 25, total: 0, paginas: 1 },
  data: [],
};

describe('Carteira gerencial', () => {
  it('usa parâmetros codificados, sem editar o caminho legado', () => {
    expect(caminhoCarteira(FILTRO_INICIAL)).toBe('/opportunities/carteira?pagina=1');
    expect(caminhoCarteira({ status: 'ganha', decisao: 'participar', pagina: 2 })).toBe(
      '/opportunities/carteira?pagina=2&status=ganha&decisao=participar',
    );
  });
  it('não confunde ausência de resultados com 0% de vitória', () => {
    expect(taxaResultados(0, 0)).toBeNull();
    expect(taxaResultados(0, 4)).toBe(0);
    expect(taxaResultados(1, 3)).toBe(25);
    expect(taxaResultados(4, 0)).toBe(100);
  });
  it('aceita carteira vazia confirmada e rejeita respostas antigas ou inconsistentes', () => {
    expect(carteiraValida(empty, FILTRO_INICIAL)).toBe(true);
    expect(carteiraValida({ data: [] } as unknown as Carteira, FILTRO_INICIAL)).toBe(false);
    expect(
      carteiraValida({ ...empty, totais: { ...empty.totais, total: 1 } }, FILTRO_INICIAL),
    ).toBe(false);
    expect(
      carteiraValida({ ...empty, filtro: { ...empty.filtro, paginas: 2 } }, FILTRO_INICIAL),
    ).toBe(false);
    expect(carteiraValida(empty, { ...FILTRO_INICIAL, status: 'ganha' })).toBe(false);
  });
  it('aceita a página corrigida pela API para o fim da lista', () => {
    expect(carteiraValida(empty, { ...FILTRO_INICIAL, pagina: 7 })).toBe(true);
  });
});
