import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { gravarEscolhidos, lerEscolhidos } from './radar-lib';

const storage = new Map<string, string>();

beforeEach(() => {
  storage.clear();
  vi.stubGlobal('window', {
    sessionStorage: {
      getItem: (chave: string) => storage.get(chave) ?? null,
      setItem: (chave: string, valor: string) => storage.set(chave, valor),
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

it('não reutiliza a lista legada sem identificação da conta', () => {
  storage.set('licite:comparar', JSON.stringify([{ id: 'privado', titulo: 'A' }]));
  expect(lerEscolhidos('sessao-a')).toEqual([]);
  expect(lerEscolhidos('sessao-b')).toEqual([]);
});

it('isola duas sessões e mantém a seleção somente no mesmo escopo', () => {
  const a = [{ id: 'a', titulo: 'Edital A' }];
  const b = [{ id: 'b', titulo: 'Edital B' }];
  gravarEscolhidos('sessao-a', a);
  gravarEscolhidos('sessao-b', b);
  expect(lerEscolhidos('sessao-a')).toEqual(a);
  expect(lerEscolhidos('sessao-b')).toEqual(b);
  expect(lerEscolhidos('sessao-a-renovada')).toEqual([]);
  gravarEscolhidos('sessao-b', []);
  expect(lerEscolhidos('sessao-a')).toEqual(a);
  expect(lerEscolhidos('sessao-b')).toEqual([]);
});

it('não persiste nem restaura sem escopo confirmado', () => {
  gravarEscolhidos(null, [{ id: 'a', titulo: 'Edital A' }]);
  expect(storage.size).toBe(0);
  expect(lerEscolhidos(null)).toEqual([]);
});
