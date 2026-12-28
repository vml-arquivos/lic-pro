import { escopoDaSessao } from '../../../../lib/sessao-analise';
import { getSessionResult } from '../../../../lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Revalidação no navegador depois de uma resposta demorada, sem retornar credenciais. */
export async function GET(): Promise<Response> {
  const result = await getSessionResult();
  const headers = { 'Cache-Control': 'no-store' };
  if (result.status !== 'ok') {
    return Response.json(
      { error: result.status === 'unavailable' ? 'session_unavailable' : 'session_changed' },
      { status: result.status === 'unavailable' ? 503 : 401, headers },
    );
  }
  const escopo = escopoDaSessao(result.session);
  return escopo
    ? Response.json({ escopo }, { headers })
    : Response.json({ error: 'session_unavailable' }, { status: 503, headers });
}
