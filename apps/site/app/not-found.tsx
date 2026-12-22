import Link from 'next/link';

export const metadata = {
  title: 'Página não encontrada | LicitAI Pro',
  robots: { index: false },
};

/** Endereço que não existe: página no padrão do site, com caminhos de volta. */
export default function NotFound() {
  return (
    <section className="content-page nao-encontrada" aria-labelledby="nao-encontrada">
      <p className="eyebrow">Erro 404</p>
      <h1 id="nao-encontrada">Esta página não existe ou mudou de endereço.</h1>
      <p>Confira o endereço digitado ou siga por um destes caminhos.</p>
      <div className="cta-row">
        <Link className="button button-primary" href="/">
          Ir para o início
        </Link>
        <Link className="button button-quiet" href="/blog">
          Ver o blog
        </Link>
        <Link className="button button-quiet" href="/faq">
          Perguntas frequentes
        </Link>
      </div>
    </section>
  );
}
