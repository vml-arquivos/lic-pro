import { mudouSessao } from '../../../../lib/sessao-analise';
import { proxyAi } from '../../_lib/ai-proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  if (await mudouSessao(request)) {
    return Response.json({ error: 'session_changed' }, { status: 409 });
  }
  return proxyAi(request, '/ana/analise-edital');
}
