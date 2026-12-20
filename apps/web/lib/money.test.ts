import { describe, expect, it } from 'vitest';
import { celulaCsv } from './csv';
import { formatarDigitado, lerNumeroDigitado, numeroDaApi, quantidade, reais } from './money';

describe('valores sem erro de vírgula e ponto', () => {
  it('número da API: o ponto é sempre a casa decimal', () => {
    expect(numeroDaApi('5414711.40')).toBe(5414711.4);
    expect(numeroDaApi('30.000000')).toBe(30);
    expect(numeroDaApi(12)).toBe(12);
    expect(numeroDaApi('1.234,56')).toBeNull();
    expect(numeroDaApi('')).toBeNull();
    expect(numeroDaApi(null)).toBeNull();
  });

  it('quantidade e reais aceitam texto do banco', () => {
    expect(quantidade('30.000000')).toBe('30');
    expect(quantidade('1500.5')).toBe('1.500,5');
    expect(reais('44.13')).toBe('R$\u00a044,13');
    expect(reais('5414711.40')).toBe('R$\u00a05.414.711,40');
    expect(reais(null)).toBe('—');
  });

  it('valor digitado nos dois formatos', () => {
    expect(lerNumeroDigitado('1.234,56')).toBe(1234.56);
    expect(lerNumeroDigitado('R$ 1.234.567,89')).toBe(1234567.89);
    expect(lerNumeroDigitado('1234,5')).toBe(1234.5);
    expect(lerNumeroDigitado('1234.56')).toBe(1234.56);
    expect(lerNumeroDigitado('0.5')).toBe(0.5);
    expect(lerNumeroDigitado('1.500')).toBe(1500);
    expect(lerNumeroDigitado('1.500.000')).toBe(1500000);
    expect(lerNumeroDigitado('10%')).toBe(10);
    expect(lerNumeroDigitado('')).toBeNull();
    expect(lerNumeroDigitado('abc')).toBeNull();
    expect(lerNumeroDigitado('1,2,3')).toBeNull();
  });

  it('reformata no padrão brasileiro ao sair do campo', () => {
    expect(formatarDigitado('1234.5')).toBe('1.234,5');
    expect(formatarDigitado('1234567,891')).toBe('1.234.567,89');
    expect(formatarDigitado('abc')).toBe('abc');
  });
});

describe('CSV para o Excel em português', () => {
  it('casas decimais com vírgula; texto comum igual; aspas protegidas', () => {
    expect(celulaCsv('30.000000')).toBe('30,000000');
    expect(celulaCsv(44.13)).toBe('44,13');
    expect(celulaCsv(1500)).toBe('1500');
    expect(celulaCsv('20/12/2026')).toBe('20/12/2026');
    expect(celulaCsv('Compras.gov.br')).toBe('Compras.gov.br');
    expect(celulaCsv('a;b')).toBe('"a;b"');
    expect(celulaCsv(null)).toBe('');
  });
});
