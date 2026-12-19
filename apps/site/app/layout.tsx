import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';
import { CookieBanner } from '../components/CookieBanner';
import { ProtecaoDeCodigo } from '../components/ProtecaoDeCodigo';
import { Rastreamento } from '../components/Rastreamento';
import { companyPanelUrl } from '../lib/panels';

const siteUrl = process.env.SITE_URL ?? 'http://localhost:3100';
const description =
  'Para empresas e licitantes: encontre licitações no PNCP, entenda o edital com IA e organize documentos e prazos até a disputa.';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'LicitAI Pro | Licitações para empresas e licitantes',
    template: '%s | LicitAI Pro',
  },
  description,
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    siteName: 'LicitAI Pro',
    url: siteUrl,
    title: 'LicitAI Pro | Licitações para empresas e licitantes',
    description,
    images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'LicitAI Pro' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'LicitAI Pro | Licitações para empresas e licitantes',
    description,
    images: ['/opengraph-image'],
  },
  robots: { index: true, follow: true },
};

export default function SiteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const signupEnabled = process.env.SIGNUP_ENABLED === 'true';
  const appUrl = companyPanelUrl() || '/';
  return (
    <html lang="pt-BR">
      <body>
        <ProtecaoDeCodigo />
        <header className="site-header">
          <Link className="wordmark" href="/" aria-label="LicitAI Pro — início">
            <span className="mark">LP</span>
            <span>LicitAI Pro</span>
          </Link>
          <nav aria-label="Navegação principal">
            <Link href="/como-funciona">Como funciona</Link>
            <Link href="/recursos">Recursos</Link>
            <Link href="/para-quem-e">Para quem é</Link>
            <Link href="/planos">Planos</Link>
            <Link href="/blog">Blog</Link>
            <Link href="/faq">FAQ</Link>
          </nav>
          <div className="header-actions">
            <a className="button button-quiet" href={appUrl}>
              Entrar
            </a>
            {signupEnabled ? (
              <a className="button button-primary" href={`${appUrl.replace(/\/$/, '')}/signup`}>
                Teste grátis
              </a>
            ) : (
              <a className="button button-primary" href="/#fale-conosco">
                Quero conhecer
              </a>
            )}
          </div>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          <div>
            <span className="wordmark">
              <span className="mark">LP</span>
              <span>LicitAI Pro</span>
            </span>
            <p>Licitações para empresas e licitantes: encontre, entenda e prepare.</p>
          </div>
          <div className="footer-links">
            <Link href="/sobre">Sobre</Link>
            <Link href="/blog">Blog</Link>
            <Link href="/contato">Contato</Link>
            <Link href="/termos">Termos</Link>
            <Link href="/contrato">Contrato</Link>
            <Link href="/privacidade">Privacidade</Link>
          </div>
          <small>
            Ferramenta de apoio à decisão. Não é consultoria jurídica e não envia propostas ou
            lances.
          </small>
        </footer>
        <CookieBanner />
        <Rastreamento
          googleTagId={process.env.GOOGLE_TAG_ID?.trim() || undefined}
          metaPixelId={process.env.META_PIXEL_ID?.trim() || undefined}
        />
      </body>
    </html>
  );
}
