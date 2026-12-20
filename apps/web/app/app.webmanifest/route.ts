import { PANEL_COPY } from '@licitecomigo/shared';
import { currentPanel } from '../../lib/panel';

export const dynamic = 'force-dynamic';

/** Página inicial de cada painel quando aberto pelo ícone do app. */
const INICIO: Record<string, string> = { administracao: '/admin', curso: '/gestao' };

/**
 * Manifesto do app (PWA). Cada painel tem endereço próprio, então cada um vira um app com nome
 * e página inicial próprios na tela do celular.
 */
export function GET(): Response {
  const panel = currentPanel();
  const titulo = panel ? PANEL_COPY[panel].title : null;
  const manifesto = {
    id: '/',
    name: titulo ? `LicitAI Pro · ${titulo}` : 'LicitAI Pro',
    short_name: 'LicitAI Pro',
    description:
      'Licitações abertas, leitura do edital com IA, preços pagos, concorrentes, documentos e prazos.',
    lang: 'pt-BR',
    dir: 'ltr',
    start_url: `${(panel && INICIO[panel]) || '/painel'}?origem=app`,
    scope: '/',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    // 'any': no tablet e no celular deitado a tela gira; no celular em pé continua igual.
    orientation: 'any',
    prefer_related_applications: false,
    launch_handler: { client_mode: 'navigate-existing' },
    background_color: '#f6f7fd',
    theme_color: '#4f46e5',
    categories: ['business', 'productivity'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      {
        name: 'Licitações',
        url: '/radar',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      { name: 'Hexa', url: '/ana', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
    ],
  };
  return new Response(JSON.stringify(manifesto), {
    headers: {
      'content-type': 'application/manifest+json; charset=utf-8',
      'cache-control': 'public, max-age=3600',
    },
  });
}
