import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const storage = new Map<string, string>();
const keys: string[] = [];
beforeEach(() => {
  vi.resetModules();
  storage.clear();
  keys.length = 0;
  vi.stubGlobal('window', {
    sessionStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
      removeItem: (k: string) => storage.delete(k),
    },
  });
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url === '/api/ana/escopo') return Response.json({ escopo: 'x' });
    keys.push(new Headers(init.headers).get('idempotency-key') ?? '');
    if (keys.length === 1) throw new Error('rede interrompida');
    return Response.json({ texto: 'ok' });
  });
});
afterEach(() => vi.unstubAllGlobals());

it('retoma após recarga sem armazenar a pergunta e só renova a chave após concluir', async () => {
  const { pedidoIa } = await import('./pedido-ia.js');
  await expect(pedidoIa('/chat', 'pergunta privada')).rejects.toThrow();
  expect(JSON.stringify([...storage])).not.toContain('pergunta privada');
  vi.resetModules();
  const { pedidoIa: repetir } = await import('./pedido-ia.js');
  const retomado = await repetir('/chat', 'pergunta privada');
  expect(keys[1]).toBe(keys[0]);
  expect(keys[0]).toHaveLength(36);
  retomado.concluir();
  expect(storage.size).toBe(0);
  await repetir('/chat', 'pergunta privada');
  expect(keys[2]).not.toBe(keys[0]);
});

it('separa escopo, rota e conteúdo e mantém a chave de uma tentativa concorrente', async () => {
  const { pedidoIa } = await import('./pedido-ia.js');
  await expect(pedidoIa('/edital', 'a', 'x')).rejects.toThrow();
  await pedidoIa('/edital', 'a', 'x');
  await pedidoIa('/edital', 'a', 'y');
  await pedidoIa('/edital', 'b', 'x');
  await pedidoIa('/reader', 'a', 'x');
  expect(new Set(keys).size).toBe(4);
});

it('não entrega resposta de uma conta antiga após mudança de sessão', async () => {
  vi.stubGlobal('fetch', async (url: string) =>
    url === '/api/ana/escopo'
      ? Response.json({ escopo: 'nova-conta' })
      : Response.json({ texto: 'conteúdo da conta anterior' }),
  );
  const { pedidoIa } = await import('./pedido-ia.js');
  const result = await pedidoIa('/chat', 'pergunta', 'x');
  expect(result.resposta.status).toBe(409);
  expect(await result.resposta.json()).toEqual({ error: 'session_changed' });
  expect(result.aviso).toContain('Recarregue');
});

it('mantém a chave quando a verificação de sessão falha temporariamente', async () => {
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url === '/api/ana/escopo') return new Response(null, { status: 503 });
    keys.push(new Headers(init.headers).get('idempotency-key') ?? '');
    return Response.json({ texto: 'ok' });
  });
  const { pedidoIa } = await import('./pedido-ia.js');
  expect((await pedidoIa('/chat', 'pergunta', 'x')).resposta.status).toBe(503);
  expect((await pedidoIa('/chat', 'pergunta', 'x')).resposta.status).toBe(503);
  expect(keys[0]).toBe(keys[1]);
});
