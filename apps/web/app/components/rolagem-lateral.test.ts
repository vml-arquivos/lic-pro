import { describe, expect, it } from 'vitest';
import { posicaoDaRolagem } from './rolagem-lateral';

describe('faixas que rolam para o lado', () => {
  it('sem sobra não marca nada', () => {
    expect(posicaoDaRolagem({ scrollLeft: 0, scrollWidth: 300, clientWidth: 300 })).toBeNull();
    expect(posicaoDaRolagem({ scrollLeft: 0, scrollWidth: 301, clientWidth: 300 })).toBeNull();
  });

  it('diz de que lado ainda há conteúdo', () => {
    expect(posicaoDaRolagem({ scrollLeft: 0, scrollWidth: 600, clientWidth: 300 })).toBe('inicio');
    expect(posicaoDaRolagem({ scrollLeft: 150, scrollWidth: 600, clientWidth: 300 })).toBe('meio');
    expect(posicaoDaRolagem({ scrollLeft: 299, scrollWidth: 600, clientWidth: 300 })).toBe('fim');
  });
});
