import { describe, expect, it } from 'vitest';
import { calcularMesaProposta, type PremissasProposta } from '../src/mesa-proposta.js';

const p: PremissasProposta = {
  impostos_pct: 10,
  comissao_pct: 0,
  taxa_pct: 2,
  taxa_teto: 5,
  custos_fixos: 20,
  margem_alvo_pct: 10,
};
const linhas = [
  { id: 'a', quantidade: 10, custo_unitario: 10, preco_unitario: 20 },
  { id: 'b', quantidade: 5, custo_unitario: 8, preco_unitario: 20 },
];
describe('mesa de proposta', () => {
  it('consolida custos, percentuais e teto uma vez na seleção', () => {
    const r = calcularMesaProposta(linhas, p, [0, 20]);
    expect(r.erro).toBeNull();
    expect(r.cenarios[0]).toMatchObject({
      receita: 300,
      custo_direto: 140,
      custos_fixos: 20,
      encargos: 35,
      resultado: 105,
      margem_pct: 35,
      atinge_meta: true,
    });
    expect(r.cenarios[1]).toMatchObject({ receita: 240, encargos: 28.8, resultado: 51.2 });
  });
  it('não classifica margem arredondada como meta atendida', () => {
    const r = calcularMesaProposta(
      [{ id: 'a', quantidade: 1, custo_unitario: 90.01, preco_unitario: 100 }],
      { ...p, impostos_pct: 0, taxa_pct: 0, custos_fixos: 0 },
      [0, 100],
    );
    expect(r.cenarios[0]?.atinge_meta).toBe(false);
    expect(r.cenarios[1]?.margem_pct).toBeNull();
  });
  it('rejeita seleção incompleta, duplicada, infinita e excessiva', () => {
    expect(calcularMesaProposta([], p).erro).toBeTruthy();
    expect(calcularMesaProposta([linhas[0]!, linhas[0]!], p).erro).toBeTruthy();
    expect(
      calcularMesaProposta([{ ...linhas[0]!, custo_unitario: Infinity }], p).erro,
    ).toBeTruthy();
    expect(
      calcularMesaProposta([{ ...linhas[0]!, quantidade: 1e9, preco_unitario: 1e9 }], p).erro,
    ).toBeTruthy();
  });
  it('arredonda com precisão decimal, incluindo 1,005, sem erro binário', () => {
    expect(
      calcularMesaProposta(
        [{ id: 'x', quantidade: 1, custo_unitario: 0, preco_unitario: 1.005 }],
        { ...p, impostos_pct: 0, taxa_pct: 0, custos_fixos: 0 },
        [0],
      ).cenarios[0],
    ).toMatchObject({ receita: 1.01, resultado: 1.01 });
  });
  it('calcula quantidades fracionárias e valores unitários com quatro casas', () => {
    expect(
      calcularMesaProposta(
        [{ id: 'a', quantidade: 2.5, custo_unitario: 1.25, preco_unitario: 2.1234 }],
        { ...p, impostos_pct: 0, taxa_pct: 0, custos_fixos: 0 },
        [0],
      ).cenarios[0],
    ).toMatchObject({ receita: 5.31, custo_direto: 3.13, resultado: 2.18 });
  });
});
