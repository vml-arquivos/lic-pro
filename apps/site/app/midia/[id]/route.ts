/** Fotos do site (enviadas no Painel admin), servidas pelo endereço do próprio site. */
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  { params }: { params: { id: string } },
): Promise<Response> {
  const base = process.env.CORE_API_INTERNAL_URL?.replace(/\/$/, '');
  if (!base || !UUID.test(params.id)) return new Response('Não encontrada', { status: 404 });
  try {
    const resposta = await fetch(`${base}/public/site/midia/${params.id}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!resposta.ok || !resposta.body) return new Response('Não encontrada', { status: 404 });
    const tipo = resposta.headers.get('content-type') ?? '';
    if (!/^image\/(jpeg|png|webp)$/.test(tipo)) {
      return new Response('Não encontrada', { status: 404 });
    }
    return new Response(resposta.body, {
      headers: {
        'content-type': tipo,
        'cache-control': 'public, max-age=31536000, immutable',
        'x-content-type-options': 'nosniff',
      },
    });
  } catch {
    return new Response('Indisponível', { status: 503 });
  }
}
