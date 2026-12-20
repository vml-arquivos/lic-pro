import { describe, expect, it } from 'vitest';
import { brlCurto, nomeDoPortal, resumoDosPortais } from './portais-lib';

describe('portais de compras', () => {
  it('valor curto que cabe na linha', () => {
    expect(brlCurto(7_549_712_610.8)).toBe('R$ 7,5 bi');
    expect(brlCurto(497_469_097.53)).toBe('R$ 497,5 mi');
    expect(brlCurto(32_837_389.81)).toBe('R$ 32,8 mi');
    expect(brlCurto(50_000)).toBe('R$ 50 mil');
    expect(brlCurto(850)).toBe('R$ 850');
    expect(brlCurto(0)).toBe('—');
    expect(brlCurto(Number.NaN)).toBe('—');
  });

  it('nome em caixa alta fica legível; siglas e nomes normais ficam iguais', () => {
    expect(
      nomeDoPortal('PROCERGS - CENTRO DE TECNOLOGIA DA INFORMACAO E COMUNICACAO DO ESTADO'),
    ).toBe('Procergs - Centro de Tecnologia da Informacao e Comunicacao do Estado');
    expect(nomeDoPortal('STARTGOV SOLUCOES EM TECNOLOGIA LTDA')).toBe(
      'Startgov Solucoes em Tecnologia LTDA',
    );
    expect(nomeDoPortal('SH3 INFORMÁTICA LTDA.')).toBe('SH3 Informática LTDA.');
    expect(nomeDoPortal('PREFEITURA MUNICIPAL DE MAUÁ')).toBe('Prefeitura Municipal de Mauá');
    expect(nomeDoPortal('Compras.gov.br')).toBe('Compras.gov.br');
    expect(nomeDoPortal('BLL Compras')).toBe('BLL Compras');
    expect(nomeDoPortal('SEAP-PR')).toBe('SEAP-PR');
  });

  it('resumo do topo conta só portais com editais', () => {
    const resumo = resumoDosPortais(
      [
        { total: 10, abertas: 8, encerram_3_dias: 2, valor_abertas: 1000 },
        { total: 5, abertas: 5, encerram_3_dias: 0, valor_abertas: 0 },
        { total: 0, abertas: 0, encerram_3_dias: 0, valor_abertas: 0 },
      ],
      true,
    );
    expect(resumo).toEqual({ portais: 2, editais: 13, encerram: 2, valor: 1000 });
    expect(
      resumoDosPortais([{ total: 10, abertas: 8, encerram_3_dias: 0, valor_abertas: 0 }], false)
        .editais,
    ).toBe(10);
  });
});
