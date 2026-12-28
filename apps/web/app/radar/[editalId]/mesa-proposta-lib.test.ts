import { describe, expect, it } from 'vitest';
import {
  numeroMesa,
  celulaCsv,
  linhasCsv,
  fonteMesa,
  chaveMesa,
  restaurarRascunho,
  PREMISSAS_INICIAIS,
} from './mesa-proposta-lib';
describe('mesa de proposta, entrada e exportação', () => {
  it('não confunde ponto decimal com separador de milhar', () => {
    expect(numeroMesa('1.234')).toBe(1.234);
    expect(numeroMesa('1,234')).toBe(1.234);
    expect(numeroMesa('1.234,56')).toBeNaN();
    expect(numeroMesa('')).toBeNaN();
    expect(numeroMesa('0')).toBe(0);
    expect(numeroMesa('1e3')).toBeNaN();
  });
  it('só restaura rascunho com versão e itens iguais e chave separada por conta', () => {
    const item = { id: 'x', numero: '1', descricao: 'Produto', quantidade: 10 };
    const fonte = fonteMesa([item]);
    const dados = JSON.stringify({
      fonte,
      linhas: { x: { quantidade: '10', custo: '1', preco: '2' } },
      premissas: PREMISSAS_INICIAIS,
    });
    expect(restaurarRascunho(dados, fonte, ['x'])?.linhas.x?.preco).toBe('2');
    expect(restaurarRascunho(dados, fonteMesa([{ ...item, quantidade: 11 }]), ['x'])).toBeNull();
    expect(restaurarRascunho(dados, fonte, ['outro'])).toBeNull();
    expect(chaveMesa('a', 'x')).not.toBe(chaveMesa('b', 'x'));
  });
  it('impede execução de fórmulas e preserva delimitadores', () => {
    expect(celulaCsv(' =cmd()')).toBe('"\' =cmd()"');
    expect(celulaCsv('@SUM(A1)')).toBe('"\'@SUM(A1)"');
    expect(celulaCsv('a;"b"')).toBe('"a;""b"""');
    expect(celulaCsv(-1.5)).toBe('"-1,5"');
    expect(linhasCsv([['a', 1.5]])).toBe('\uFEFF"a";"1,5"');
  });
});
