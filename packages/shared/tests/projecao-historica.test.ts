import { describe, expect, it } from 'vitest';
import { projetarValorHistorico } from '../src/projecao-historica.js';

const base = { amostras: 12, q25: 0.6, mediana: 0.8, q75: 1.1 };

describe('cenário histórico de valor homologado', () => {
  it('escala os quartis e conserva valores históricos acima do estimado', () => {
    expect(projetarValorHistorico(100_000, base)).toEqual({
      estado: 'disponivel',
      amostras: 12,
      razoes: { q25: 0.6, mediana: 0.8, q75: 1.1 },
      valores: { q25: 60_000, mediana: 80_000, q75: 110_000 },
    });
  });
  it('não inventa faixa quando não há amostra mínima ou valor atual', () => {
    expect(projetarValorHistorico(1000, { ...base, amostras: 11 })).toEqual({
      estado: 'amostra_insuficiente',
      amostras: 11,
    });
    expect(projetarValorHistorico(1000, null)).toEqual({
      estado: 'amostra_insuficiente',
      amostras: 0,
    });
    expect(projetarValorHistorico(null, base)).toEqual({ estado: 'sem_dados_edital', amostras: 0 });
    expect(projetarValorHistorico(0, base).estado).toBe('sem_dados_edital');
  });
  it('rejeita dados não finitos, contraditórios e valores sem precisão monetária', () => {
    for (const sample of [
      { ...base, q25: 0.9 },
      { ...base, mediana: Number.NaN },
      { ...base, q75: Number.POSITIVE_INFINITY },
      { ...base, q25: -0.1 },
      { ...base, q75: 1e18 },
    ])
      expect(projetarValorHistorico(1000, sample).estado).toBe('dados_invalidos');
  });
});
