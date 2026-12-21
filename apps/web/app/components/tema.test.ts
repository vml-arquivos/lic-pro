import { describe, expect, it } from 'vitest';
import { lerTema, proximoTema, SCRIPT_TEMA, temaInicial } from './tema';

describe('tema claro/escuro', () => {
  it('lê os valores salvos, inclusive em inglês', () => {
    expect(lerTema('escuro')).toBe('escuro');
    expect(lerTema('dark')).toBe('escuro');
    expect(lerTema('claro')).toBe('claro');
    expect(lerTema('light')).toBe('claro');
    expect(lerTema('roxo')).toBeNull();
    expect(lerTema(null)).toBeNull();
  });

  it('sem escolha salva, mantém o tema claro de sempre', () => {
    expect(temaInicial(null)).toBe('claro');
    expect(temaInicial('')).toBe('claro');
    expect(temaInicial('escuro')).toBe('escuro');
  });

  it('alterna entre os dois temas', () => {
    expect(proximoTema('claro')).toBe('escuro');
    expect(proximoTema('escuro')).toBe('claro');
  });

  it('o script do <head> só liga o escuro quando ele foi escolhido', () => {
    const atributos: Record<string, string> = {};
    const rodar = (salvo: string | null) => {
      const documento = {
        documentElement: {
          setAttribute: (nome: string, valor: string) => {
            atributos[nome] = valor;
          },
        },
      };
      const armazenamento = { getItem: () => salvo };
      new Function('document', 'localStorage', SCRIPT_TEMA)(documento, armazenamento);
    };
    rodar(null);
    expect(atributos['data-theme']).toBeUndefined();
    rodar('escuro');
    expect(atributos['data-theme']).toBe('dark');
  });
});
