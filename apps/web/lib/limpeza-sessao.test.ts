import { afterEach, expect, it, vi } from 'vitest';
import { limparCachesAoSair } from './limpeza-sessao';

afterEach(() => vi.unstubAllGlobals());

it('remove somente caches transitórios e preserva rascunhos explícitos e recibos', () => {
  const dados = new Map(
    [
      'lc:radar:lista:conta',
      'lc:radar:ultima',
      'licite:comparar',
      'lc:comparar:v2:conta',
      'lc-analise-ia-v4:conta',
      'lc-analise-ia-v2:legado',
      'lc-mesa-proposta-v1:conta:edital',
      'lc-pedido-ia:hash',
      'outra-preferencia',
    ].map((key) => [key, 'teste']),
  );
  vi.stubGlobal('window', {
    sessionStorage: {
      get length() {
        return dados.size;
      },
      key: (index: number) => [...dados.keys()][index] ?? null,
      removeItem: (key: string) => dados.delete(key),
    },
  });
  limparCachesAoSair();
  expect([...dados.keys()]).toEqual([
    'lc-mesa-proposta-v1:conta:edital',
    'lc-pedido-ia:hash',
    'outra-preferencia',
  ]);
});

it('não impede o logout quando o armazenamento está bloqueado', () => {
  vi.stubGlobal('window', {
    get sessionStorage() {
      throw new Error('bloqueado');
    },
  });
  expect(() => limparCachesAoSair()).not.toThrow();
});
