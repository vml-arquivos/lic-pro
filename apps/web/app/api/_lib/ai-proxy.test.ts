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
  vi.stubEnv('CORE_API_INTERNAL_URL', 'http://localhost:3001');
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    expect(headers.get('authorization')).toBe('Bearer jwt-teste');
    if (url === 'http://localhost:3001/me') return Response.json({ id: 'conta-teste' });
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
    headers: {
      'Idempotency-Key': id,
      'x-escopo-analise': 'local',
      authorization: 'Bearer jwt-teste',
    },
    body: '{}',
  });
  const response = await proxyAi(request, rota);
  expect(response.status).toBe(409);
  expect(response.headers.get('retry-after')).toBe('3');
});

it.each([401, 403, 404, 503])('não chama a IA se o Core devolver %s', async (status) => {
  vi.stubEnv('AI_INTERNAL_URL', 'http://localhost:8000');
  vi.stubEnv('CORE_API_INTERNAL_URL', 'http://localhost:3001');
  const fetcher = vi.fn(async (url: string) => {
    expect(url).toBe('http://localhost:3001/me');
    return new Response(null, { status });
  });
  vi.stubGlobal('fetch', fetcher);
  const request = new Request('http://localhost/api/ana/chat', {
    method: 'POST',
    headers: { authorization: 'Bearer jwt-teste' },
    body: '{}',
  });
  const result = await proxyAi(request, '/ana/chat/stream');
  expect(result.status).toBe(status === 503 ? 503 : 401);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0]?.[0]).toBe('http://localhost:3001/me');
});

it('não encaminha uma chamada sem sessão', async () => {
  vi.stubEnv('AI_INTERNAL_URL', 'http://localhost:8000');
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  const result = await proxyAi(
    new Request('http://localhost/api/ana/chat', { method: 'POST' }),
    '/ana/chat/stream',
  );
  expect(result.status).toBe(401);
  expect(fetcher).not.toHaveBeenCalled();
});
