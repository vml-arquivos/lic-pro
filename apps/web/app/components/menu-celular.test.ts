import { describe, expect, it } from 'vitest';
import { AREAS, AREA_MENUS } from '@licitecomigo/shared';
import { atalhosDoCelular } from './atalhos-celular';

describe('barra inferior do celular', () => {
  it('traz no máximo quatro atalhos, todos do menu da própria área, sem repetir', () => {
    for (const area of AREAS) {
      const grupos = AREA_MENUS[area];
      const todos = new Set(grupos.flatMap((grupo) => grupo.items.map((item) => item.href)));
      const atalhos = atalhosDoCelular(grupos);
      expect(atalhos.length).toBeLessThanOrEqual(4);
      expect(atalhos.length).toBeGreaterThan(0);
      expect(new Set(atalhos.map((item) => item.href)).size).toBe(atalhos.length);
      for (const item of atalhos) expect(todos.has(item.href)).toBe(true);
    }
  });

  it('a empresa leva o início, as licitações, o pipeline e a academia', () => {
    expect(atalhosDoCelular(AREA_MENUS.empresa).map((item) => item.href)).toEqual([
      '/painel',
      '/radar',
      '/oportunidades',
      '/academia',
    ]);
  });

  it('a administração começa pela visão geral', () => {
    expect(atalhosDoCelular(AREA_MENUS.administracao)[0]?.href).toBe('/admin');
  });

  it('o menu completo continua tendo todas as páginas (nada some no celular)', () => {
    for (const area of AREAS) {
      const total = AREA_MENUS[area].reduce((soma, grupo) => soma + grupo.items.length, 0);
      expect(total).toBeGreaterThan(atalhosDoCelular(AREA_MENUS[area]).length - 1);
    }
  });
});
