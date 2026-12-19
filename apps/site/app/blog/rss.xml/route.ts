import { postsOrdenados } from '../../../lib/blog';

const escapar = (texto: string) =>
  texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function GET(): Response {
  const origin = (process.env.SITE_URL ?? 'http://localhost:3100').replace(/\/$/, '');
  const itens = postsOrdenados()
    .map(
      (post) => `    <item>
      <title>${escapar(post.titulo)}</title>
      <link>${origin}/blog/${post.slug}</link>
      <guid>${origin}/blog/${post.slug}</guid>
      <pubDate>${new Date(`${post.publicado}T12:00:00Z`).toUTCString()}</pubDate>
      <description>${escapar(post.resumo)}</description>
    </item>`,
    )
    .join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Blog do LicitAI Pro</title>
    <link>${origin}/blog</link>
    <description>Guias práticos sobre licitações e compras públicas.</description>
    <language>pt-BR</language>
${itens}
  </channel>
</rss>`;
  return new Response(xml, {
    headers: { 'content-type': 'application/rss+xml; charset=utf-8' },
  });
}
