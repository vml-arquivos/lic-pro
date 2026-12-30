import { describe, expect, it } from 'vitest';
import {
  caminhoEstrategia,
  carteiraEstrategicaValida,
  estrategiaInicial,
  taxaGrupo,
  type CarteiraEstrategica,
} from './carteira-estrategia-lib';
import { FILTRO_INICIAL } from './carteira-lib';

const vazio: CarteiraEstrategica = {
  estado: 'pronto',
  gerado_em: '2026-12-30T12:00:00Z',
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
  estrategia: {
    dimensao: 'uf',
    grupo: null,
    rotulo_grupo: null,
    total_grupo: 0,
    sem_dados: 0,
    pagina: 1,
    limite: 10,
    total_grupos: 0,
    paginas: 1,
    grupos: [],
  },
};
const cheio: CarteiraEstrategica = {
  ...vazio,
  totais: { ...vazio.totais, total: 1, ganhas: 1, participar: 1 },
  etapas: { ganha: 1 },
  filtro: { ...vazio.filtro, total: 1 },
  data: [
    {
      id: '1',
      titulo: 'Edital',
      status: 'ganha',
      decisao: 'participar',
      orgao: 'Órgão',
      uf: 'DF',
      updated_at: '2026-12-30',
      grupo: 'DF',
    },
  ],
  estrategia: {
    ...vazio.estrategia,
    grupo: 'DF',
    rotulo_grupo: 'DF',
    total_grupo: 1,
    total_grupos: 1,
    grupos: [
      {
        grupo: 'DF',
        rotulo: 'DF',
        total: 1,
        etapas_nao_finais: 0,
        propostas: 0,
        ganhas: 1,
        perdidas: 0,
        arquivadas: 0,
        sem_decisao: 0,
      },
    ],
  },
};
const pedido = { ...estrategiaInicial('uf'), grupo: 'DF' };
describe('Carteira estratégica — contrato e navegação', () => {
  it('preserva exatamente a URL geral e combina os filtros na consulta optativa', () => {
    expect(caminhoEstrategia(FILTRO_INICIAL, null)).toBe('/opportunities/carteira?pagina=1');
    expect(
      caminhoEstrategia(
        { pagina: 2, status: 'ganha', decisao: 'participar' },
        { dimensao: 'orgao', grupo: '12345678901234', paginaGrupos: 3 },
      ),
    ).toBe(
      '/opportunities/carteira/estrategia?dimensao=orgao&pagina=2&pagina_grupos=3&grupo=12345678901234&status=ganha&decisao=participar',
    );
  });
  it('diferencia vazio confirmado, falta de empresa e resposta sem estratégia', () => {
    const e = estrategiaInicial('uf');
    expect(carteiraEstrategicaValida(vazio, FILTRO_INICIAL, e)).toBe(true);
    expect(carteiraEstrategicaValida({ estado: 'sem_empresa' }, FILTRO_INICIAL, e)).toBe(false);
    const legado = {
      gerado_em: vazio.gerado_em,
      totais: vazio.totais,
      etapas: vazio.etapas,
      filtro: vazio.filtro,
      data: [],
    };
    expect(carteiraEstrategicaValida(legado, FILTRO_INICIAL, e)).toBe(false);
  });
  it('valida a associação dos registros e a seleção solicitada', () => {
    expect(carteiraEstrategicaValida(cheio, FILTRO_INICIAL, pedido)).toBe(true);
    expect(carteiraEstrategicaValida(cheio, FILTRO_INICIAL, { ...pedido, grupo: 'SP' })).toBe(
      false,
    );
    expect(
      carteiraEstrategicaValida(
        { ...cheio, data: [{ ...cheio.data[0]!, grupo: 'SP' }] },
        FILTRO_INICIAL,
        pedido,
      ),
    ).toBe(false);
  });
  it('rejeita resumo truncado, totais e quantidade de resultados incompatíveis', () => {
    expect(
      carteiraEstrategicaValida(
        { ...cheio, estrategia: { ...cheio.estrategia, grupos: [] } },
        FILTRO_INICIAL,
        pedido,
      ),
    ).toBe(false);
    expect(
      carteiraEstrategicaValida(
        {
          ...cheio,
          estrategia: {
            ...cheio.estrategia,
            grupos: [{ ...cheio.estrategia.grupos[0]!, perdidas: 1 }],
          },
        },
        FILTRO_INICIAL,
        pedido,
      ),
    ).toBe(false);
  });
  it('não confunde amostra insuficiente com 0% nem transforma a taxa em previsão', () => {
    expect(taxaGrupo(0, 0)).toBeNull();
    expect(taxaGrupo(4, 0)).toBeNull();
    expect(taxaGrupo(0, 5)).toBe('0%');
    expect(taxaGrupo(2, 4)).toBe('33,3%');
    expect(taxaGrupo(5, 0)).toBe('100%');
  });
});
