import { describe, expect, it } from 'vitest';
import { ABAS_DO_EDITAL, abaDaSecao } from './abas';

describe('abas do edital', () => {
  it('cada seção da página está em exatamente uma aba', () => {
    const secoes = ABAS_DO_EDITAL.flatMap((aba) => aba.secoes);
    expect(new Set(secoes).size).toBe(secoes.length);
    for (const id of [
      'ficha',
      'analise-ia',
      'itens',
      'documentacao',
      'documentos',
      'precos',
      'concorrentes',
      'historico',
      'analise',
      'versoes',
      'raio-x',
      'mesa-proposta',
      'proposta',
    ]) {
      expect(abaDaSecao(id)).not.toBeNull();
    }
  });

  it('endereços antigos abrem a aba certa', () => {
    expect(abaDaSecao('precos')).toBe('mercado');
    expect(abaDaSecao('analise-ia')).toBe('ia');
    expect(abaDaSecao('versoes')).toBe('historico');
    expect(abaDaSecao('nada')).toBeNull();
  });

  it('sete abas, a primeira é a visão geral', () => {
    expect(ABAS_DO_EDITAL.map((aba) => aba.rotulo)).toEqual([
      'Visão geral',
      'Análise IA',
      'Documentos',
      'Mercado',
      'Precificação',
      'Histórico',
      'Perguntas',
    ]);
  });
});
