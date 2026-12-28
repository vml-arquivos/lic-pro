import { afterEach, expect, it, vi } from 'vitest';
import { proxyAi } from './ai-proxy';

vi.mock('next/headers', () => ({ cookies: () => ({ get: () => undefined }) }));
vi.mock('../../../lib/panel', () => ({ currentPanel: () => null }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it('repassa a chave e o intervalo de espera sem encaminhar o escopo interno da tela', async () => {
  const id = crypto.randomUUID();
  const rota = '/ana/analise-edital';
  vi.stubEnv('AI_INTERNAL_URL', 'http://localhost:8000');
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    expect(url).toBe('http://localhost:8000' + rota);
    expect(headers.get('idempotency-key')).toBe(id);
    expect(headers.has('x-escopo-analise')).toBe(false);
    return Response.json(
      { detail: 'operation_in_progress' },
      {
        status: 409,
        headers: { 'Retry-After': '3' },
      },
    );
  });
  const request = new Request('http://localhost/api' + rota, {
    method: 'POST',
    headers: { 'Idempotency-Key': id, 'x-escopo-analise': 'local' },
    body: '{}',
  });
  const response = await proxyAi(request, rota);
  expect(response.status).toBe(409);
  expect(response.headers.get('retry-after')).toBe('3');
});
