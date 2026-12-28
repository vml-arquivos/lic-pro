import { cookies } from 'next/headers';
import { areasForPanel, isArea } from '@licitecomigo/shared';
import { configuredPanels, currentPanel } from '../../../lib/panel';

export async function proxyAi(request: Request, path: string): Promise<Response> {
  const baseUrl = process.env.AI_INTERNAL_URL?.replace(/\/$/, '');
  if (!baseUrl) {
    return Response.json({ error: 'ai_not_configured' }, { status: 503 });
  }

  const headers = new Headers();
  const key = request.headers.get('idempotency-key');
  if (key !== null) headers.set('idempotency-key', key);
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);
  const authorization = request.headers.get('authorization') ?? sessionAuthorization();
  if (!authorization) return Response.json({ error: 'missing_session' }, { status: 401 });
  // Clientes antigos ainda podem usar Bearer, mas nenhum pedido chega ao provedor
  // sem confirmar que essa mesma sessão continua vigente no Core.
  const core = process.env.CORE_API_INTERNAL_URL?.replace(/\/$/, '');
  if (!core) return Response.json({ error: 'session_unavailable' }, { status: 503 });
  try {
    const session = await fetch(`${core}/me`, {
      headers: { authorization },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (session.status === 401 || session.status === 403 || session.status === 404) {
      return Response.json({ error: 'session_revoked' }, { status: 401 });
    }
    if (!session.ok) return Response.json({ error: 'session_unavailable' }, { status: 503 });
  } catch {
    return Response.json({ error: 'session_unavailable' }, { status: 503 });
  }
  headers.set('authorization', authorization);
  // Painel de origem: o Hexa adapta o tom e o resumo a ele (não muda nenhuma permissão).
  const actingAs = actingArea();
  if (actingAs) headers.set('x-acting-as', actingAs);

  const body =
    request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer();
  const init: RequestInit = { method: request.method, headers, cache: 'no-store' };
  if (body) init.body = body;
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, init);
  } catch {
    return Response.json({ error: 'ai_unavailable' }, { status: 503 });
  }

  const responseHeaders = new Headers();
  const responseContentType = response.headers.get('content-type');
  if (responseContentType) responseHeaders.set('content-type', responseContentType);
  const retryAfter = response.headers.get('retry-after');
  if (retryAfter) responseHeaders.set('retry-after', retryAfter);
  return new Response(response.body, { status: response.status, headers: responseHeaders });
}

function sessionAuthorization(): string | null {
  const token = cookies().get('lc_access_token')?.value;
  return token ? `Bearer ${token}` : null;
}

function actingArea(): string | null {
  const panel = currentPanel();
  if (panel) return areasForPanel(configuredPanels(), panel)[0] ?? panel;
  const viewAs = cookies().get('lc_view_as')?.value;
  return viewAs && isArea(viewAs) ? viewAs : null;
}
