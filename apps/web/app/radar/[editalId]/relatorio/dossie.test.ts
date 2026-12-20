import { describe, expect, it } from 'vitest';
import { formatarCelula } from './dossie';

describe('relatório do edital: valores', () => {
  it('valor em reais, número comum no padrão brasileiro e vazio com traço', () => {
    expect(formatarCelula(5414711.4, 'Valor total estimado')).toBe('R$\u00a05.414.711,40');
    expect(formatarCelula(38.5, 'Preço médio')).toBe('R$\u00a038,50');
    expect(formatarCelula(1500, 'Quantidade')).toBe('1.500');
    expect(formatarCelula(2026, 'Ano')).toBe('2026');
    expect(formatarCelula(123456, 'Número da compra')).toBe('123456');
    expect(formatarCelula(null, 'Valor')).toBe('—');
    expect(formatarCelula('Cimento', 'Descrição')).toBe('Cimento');
  });
});
