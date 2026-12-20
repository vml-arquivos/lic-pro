import Link from 'next/link';
import { BotaoPdf } from './BotaoPdf';

export function ContentPage({
  eyebrow,
  title,
  intro,
  children,
  pdf = false,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  children: React.ReactNode;
  /** Mostra "Baixar em PDF" (termos, privacidade e contrato). */
  pdf?: boolean;
}) {
  return (
    <article className="content-page section-wrap">
      <Link className="back-link" href="/">
        ← Início
      </Link>
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p className="content-intro">{intro}</p>
      {pdf ? <BotaoPdf /> : null}
      <div className="content-body">{children}</div>
    </article>
  );
}
