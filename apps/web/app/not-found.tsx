import Link from 'next/link';

export const metadata = { title: 'Página não encontrada | LicitAI Pro' };

/** Endereço que não existe no painel: mensagem clara e volta para o início. */
export default function NotFound() {
  return (
    <main className="ui-page">
      <section className="ui-panel nao-encontrada">
        <p className="eyebrow">Erro 404</p>
        <h1>Esta página não existe ou mudou de endereço.</h1>
        <p>Use o menu ao lado ou volte para o início do seu painel.</p>
        <Link className="ui-btn" href="/painel">
          Ir para o início
        </Link>
      </section>
    </main>
  );
}
