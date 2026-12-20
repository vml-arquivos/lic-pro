'use client';

import { useEffect, useState } from 'react';

type PedidoDeInstalacao = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

const DISPENSADO = 'lc-app-dispensado';

function jaDispensou(): boolean {
  try {
    return window.localStorage.getItem(DISPENSADO) === '1';
  } catch {
    return false;
  }
}

function dispensar() {
  try {
    window.localStorage.setItem(DISPENSADO, '1');
  } catch {
    // Sem armazenamento: o aviso volta na próxima visita.
  }
}

/**
 * Transforma o painel em app no celular: registra o service worker e, só no celular, oferece
 * "Instalar o app" (Android) ou explica como adicionar à tela de início (iPhone).
 */
export function InstalarApp() {
  const [pedido, setPedido] = useState<PedidoDeInstalacao | null>(null);
  const [iphone, setIphone] = useState(false);
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
    const instalado =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const celular = window.matchMedia('(max-width: 820px)').matches;
    if (instalado || !celular || jaDispensou()) return undefined;

    const aoPedir = (event: Event) => {
      event.preventDefault();
      setPedido(event as PedidoDeInstalacao);
      setVisivel(true);
    };
    window.addEventListener('beforeinstallprompt', aoPedir);
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/.test(ua) && /Safari/.test(ua) && !/CriOS|FxiOS/.test(ua)) {
      setIphone(true);
      setVisivel(true);
    }
    return () => window.removeEventListener('beforeinstallprompt', aoPedir);
  }, []);

  if (!visivel) return null;

  const fechar = () => {
    dispensar();
    setVisivel(false);
  };

  return (
    <aside className="app-instalar" role="dialog" aria-label="Instalar o app">
      <img src="/icons/icon-192.png" alt="" width={40} height={40} />
      <div>
        <strong>Use o LicitAI Pro como app</strong>
        <span>
          {iphone
            ? 'Toque em Compartilhar e depois em "Adicionar à Tela de Início".'
            : 'Abre direto da tela inicial, em tela cheia e mais rápido.'}
        </span>
      </div>
      {pedido ? (
        <button
          type="button"
          className="app-instalar-sim"
          onClick={async () => {
            await pedido.prompt();
            await pedido.userChoice.catch(() => undefined);
            setPedido(null);
            fechar();
          }}
        >
          Instalar
        </button>
      ) : null}
      <button type="button" className="app-instalar-nao" aria-label="Agora não" onClick={fechar}>
        ×
      </button>
    </aside>
  );
}
