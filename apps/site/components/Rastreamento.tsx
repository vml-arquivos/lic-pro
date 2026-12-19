'use client';

import { useEffect } from 'react';
import { CONSENT_EVENT, CONSENT_KEY } from './CookieBanner';

type Props = { googleTagId?: string | undefined; metaPixelId?: string | undefined };

type Janela = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  fbq?: ((...args: unknown[]) => void) & { queue?: unknown[]; loaded?: boolean; version?: string };
  _fbq?: unknown;
};

// Só aceita identificadores no formato oficial, para nada estranho entrar na página.
const GOOGLE_ID = /^(G|AW|GT)-[A-Z0-9]{4,20}$/;
const META_ID = /^\d{8,20}$/;

function carregar(src: string) {
  const script = document.createElement('script');
  script.async = true;
  script.src = src;
  document.head.appendChild(script);
}

function ligar({ googleTagId, metaPixelId }: Props) {
  const w = window as Janela;
  if (googleTagId && GOOGLE_ID.test(googleTagId) && !w.gtag) {
    w.dataLayer = w.dataLayer ?? [];
    w.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      w.dataLayer!.push(arguments);
    };
    w.gtag('js', new Date());
    w.gtag('config', googleTagId);
    carregar(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(googleTagId)}`);
  }
  if (metaPixelId && META_ID.test(metaPixelId) && !w.fbq) {
    type Fbq = ((...args: unknown[]) => void) & {
      queue: unknown[];
      loaded: boolean;
      version: string;
    };
    const fbq: Fbq = Object.assign(
      (...args: unknown[]) => {
        fbq.queue.push(args);
      },
      { queue: [] as unknown[], loaded: true, version: '2.0' },
    );
    w.fbq = fbq;
    w._fbq = fbq;
    carregar('https://connect.facebook.net/en_US/fbevents.js');
    fbq('init', metaPixelId);
    fbq('track', 'PageView');
  }
}

/** Liga Google Analytics/Ads e Meta Pixel só depois do aceite no aviso de cookies. */
export function Rastreamento(props: Props) {
  const { googleTagId, metaPixelId } = props;
  useEffect(() => {
    if (!googleTagId && !metaPixelId) return;
    const ids = { googleTagId, metaPixelId };
    let aceito = false;
    try {
      aceito = window.localStorage.getItem(CONSENT_KEY) === 'accepted';
    } catch {
      aceito = false;
    }
    if (aceito) ligar(ids);
    const ouvir = (event: Event) => {
      if ((event as CustomEvent).detail === 'accepted') ligar(ids);
    };
    window.addEventListener(CONSENT_EVENT, ouvir);
    return () => window.removeEventListener(CONSENT_EVENT, ouvir);
  }, [googleTagId, metaPixelId]);
  return null;
}

/** Registra uma conversão (formulário enviado) nas ferramentas que estiverem ligadas. */
export function registrarConversao(evento: 'lead') {
  const w = window as Janela;
  if (evento === 'lead') {
    w.gtag?.('event', 'generate_lead');
    w.fbq?.('track', 'Lead');
  }
}
