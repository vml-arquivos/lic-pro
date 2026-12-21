import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { carregarPost, carregarPosts, dataBr, nomeDaCategoria } from '../../../lib/blog';
import { urlDaFoto } from '../../../lib/conteudo';
import { companyPanelUrl } from '../../../lib/panels';
import '../../home.css';
import '../blog.css';

type Props = { params: { slug: string } };

// Posts escritos no Painel admin entram (e são corrigidos) sem novo deploy.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await carregarPost(params.slug);
  if (!post) return {};
  return {
    title: post.titulo,
    description: post.resumo,
    alternates: { canonical: `/blog/${post.slug}` },
    openGraph: {
      type: 'article',
      title: post.titulo,
      description: post.resumo,
      publishedTime: post.publicado,
      modifiedTime: post.atualizado ?? post.publicado,
    },
  };
}

export default async function PostPage({ params }: Props) {
  const post = await carregarPost(params.slug);
  if (!post) notFound();
  const appUrl = companyPanelUrl() || '/';
  const signupEnabled = process.env.SIGNUP_ENABLED === 'true';
  const cta = signupEnabled ? `${appUrl.replace(/\/$/, '')}/signup` : '/#fale-conosco';
  const outros = (await carregarPosts()).filter((item) => item.slug !== post.slug).slice(0, 3);
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.titulo,
    description: post.resumo,
    datePublished: post.publicado,
    dateModified: post.atualizado ?? post.publicado,
    author: { '@type': 'Organization', name: 'LicitAI Pro' },
    publisher: { '@type': 'Organization', name: 'LicitAI Pro' },
    mainEntityOfPage: `${(process.env.SITE_URL ?? '').replace(/\/$/, '')}/blog/${post.slug}`,
  };

  return (
    <div className="lp">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
      />
      <article className="lp-wrap blog-post">
        <Link className="back-link" href="/blog">
          ← Blog
        </Link>
        <p className="blog-meta">
          {post.tipo === 'noticia' ? 'Notícia · ' : ''}
          {nomeDaCategoria(post.categoria)}, {dataBr(post.atualizado ?? post.publicado)},{' '}
          {post.leituraMin} min de leitura
        </p>
        <h1>{post.titulo}</h1>
        <p className="blog-lead">{post.resumo}</p>
        {post.capa ? (
          <figure className="blog-capa">
            <img src={urlDaFoto(post.capa)} alt="" />
          </figure>
        ) : null}
        <div className="blog-body">
          {post.corpo.map((bloco, index) => {
            if ('h' in bloco) return <h2 key={index}>{bloco.h}</h2>;
            if ('ul' in bloco)
              return (
                <ul key={index}>
                  {bloco.ul.map((item, posicao) => (
                    <li key={`${index}-${posicao}`}>{item}</li>
                  ))}
                </ul>
              );
            return <p key={index}>{bloco.p}</p>;
          })}
        </div>
        <aside className="blog-cta" aria-label="Conheça o LicitAI Pro">
          <h2>Encontre licitações do seu segmento todos os dias.</h2>
          <p>
            O LicitAI Pro busca no PNCP, lê o edital com IA e organiza documentos e prazos da sua
            empresa.
          </p>
          <a className="button button-primary lp-cta" href={cta}>
            {signupEnabled ? 'Começar teste grátis' : 'Quero conhecer'}
          </a>
        </aside>
        <p className="blog-aviso">
          Conteúdo informativo, de acordo com a legislação na data indicada. Não é consultoria
          jurídica. Confirme sempre no edital e na norma oficial.
        </p>
      </article>
      {outros.length > 0 ? (
        <section className="lp-wrap blog-list blog-outros" aria-label="Leia também">
          <h2>Leia também</h2>
          {outros.map((item) => (
            <article key={item.slug}>
              <h3>
                <Link href={`/blog/${item.slug}`}>{item.titulo}</Link>
              </h3>
              <p>{item.resumo}</p>
            </article>
          ))}
        </section>
      ) : null}
    </div>
  );
}
