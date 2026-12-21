import Link from 'next/link';
import { carregarPosts, dataBr, nomeDaCategoria } from '../../lib/blog';
import { urlDaFoto } from '../../lib/conteudo';
import '../home.css';
import './blog.css';

// Posts escritos no Painel admin entram sem novo deploy.
export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Blog: licitações, compras públicas e Lei 14.133',
  description:
    'Guias práticos para empresas que vendem ao governo: PNCP, pregão eletrônico, habilitação, prazos e benefícios para ME e EPP.',
  alternates: { canonical: '/blog', types: { 'application/rss+xml': '/blog/rss.xml' } },
};

export default async function BlogPage() {
  const posts = await carregarPosts();
  return (
    <div className="lp">
      <section className="lp-wrap blog-head">
        <h1>Blog do LicitAI Pro</h1>
        <p className="lp-section-lead">
          Guias práticos para quem vende ou quer vender ao governo, escritos para quem está no dia a
          dia das licitações.
        </p>
      </section>
      <section className="lp-wrap blog-list" aria-label="Artigos">
        {posts.map((post) => (
          <article key={post.slug} className={post.capa ? 'blog-item-com-capa' : undefined}>
            {post.capa ? (
              <Link href={`/blog/${post.slug}`} className="blog-capa-mini" tabIndex={-1}>
                <img src={urlDaFoto(post.capa)} alt="" loading="lazy" />
              </Link>
            ) : null}
            <p className="blog-meta">
              {post.tipo === 'noticia' ? 'Notícia · ' : ''}
              {nomeDaCategoria(post.categoria)}, {dataBr(post.publicado)}, {post.leituraMin} min
            </p>
            <h2>
              <Link href={`/blog/${post.slug}`}>{post.titulo}</Link>
            </h2>
            <p>{post.resumo}</p>
          </article>
        ))}
      </section>
    </div>
  );
}
