import Link from 'next/link';
import type { Area } from '@licitecomigo/shared';
import { getSessionResult } from '../../lib/session';
import { escopoDaSessao } from '../../lib/sessao-analise';
import { HUB_NODES } from '../components/hubs';
import { AnaAvatar } from '../components/AnaAvatar';
import { Icon } from '../components/Icon';
import { AnaChat } from './AnaChat';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Hexa | LicitAI Pro',
  description: 'Seu assistente no LicitAI Pro.',
};

export default async function AnaPage() {
  const result = await getSessionResult();
  const escopo = escopoDaSessao(result.status === 'ok' ? result.session : null);
  const area: Area = result.status === 'ok' ? result.session.area : 'empresa';
  const atalhos = (HUB_NODES[area] ?? []).filter((node) => node.href !== '/ana').slice(0, 5);
  return (
    <main className="ui-page ana-page">
      <header className="ana-hero">
        <span className="ana-hero-holo">
          <AnaAvatar tamanho="sm" />
        </span>
        <div>
          <p className="eyebrow">Seu assistente</p>
          <h1>Hexa</h1>
        </div>
      </header>
      <AnaChat key={escopo ?? 'sem-escopo'} escopo={escopo} />
      {atalhos.length ? (
        <nav className="ana-shortcuts" aria-label="Atalhos">
          {atalhos.map((node) => (
            <Link key={node.href} href={node.href}>
              <Icon name={node.icon} size={16} />
              {node.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </main>
  );
}
