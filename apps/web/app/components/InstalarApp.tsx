'use client';

import { useEffect, useState } from 'react';
import { aindaEscondido, passosPara, plataformaDe, type Plataforma } from './instalar-app';

type PedidoDeInstalacao = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

const DISPENSADO = 'lc-app-dispensado';
/** No Android, se o navegador não oferecer a instalação sozinho, mostramos o passo a passo. */
const ESPERA_ANDROID_MS = 4000;

function jaDispensou(): boolean {
  try {
    return aindaEscondido(window.localStorage.getItem(DISPENSADO), Date.now());
  } catch {
    return false;
  }
}

function dispensar() {
  try {
    window.localStorage.setItem(DISPENSADO, String(Date.now()));
  } catch {
    // Sem armazenamento: o aviso volta na próxima visita.
  }
}

function jaInstalado(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * Transforma o painel em app no celular: registra o service worker e, só no celular, oferece
 * "Instalar" (Android e navegadores com instalação automática) ou o passo a passo (iPhone, iPad
 * e navegadores sem o botão automático).
 */
export function InstalarApp() {
  const [pedido, setPedido] = useState<PedidoDeInstalacao | null>(null);
  const [plataforma, setPlataforma] = useState<Plataforma>('outro');
  const [visivel, setVisivel] = useState(false);
  const [passos, setPassos] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
    const qual = plataformaDe(navigator.userAgent, navigator.maxTouchPoints ?? 0);
    setPlataforma(qual);
    const celular = window.matchMedia('(max-width: 820px)').matches || qual === 'ios';
    if (jaInstalado() || !celular || jaDispensou()) return undefined;

    const aoPedir = (event: Event) => {
      event.preventDefault();
      setPedido(event as PedidoDeInstalacao);
      setVisivel(true);
    };
    const aoInstalar = () => {
      setPedido(null);
      setVisivel(false);
    };
    window.addEventListener('beforeinstallprompt', aoPedir);
    window.addEventListener('appinstalled', aoInstalar);
    let espera: number | undefined;
    if (qual === 'ios') {
      setVisivel(true);
    } else if (qual === 'android') {
      espera = window.setTimeout(() => setVisivel(true), ESPERA_ANDROID_MS);
    }
    return () => {
      window.removeEventListener('beforeinstallprompt', aoPedir);
      window.removeEventListener('appinstalled', aoInstalar);
      if (espera) window.clearTimeout(espera);
    };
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
        <strong>Instale o LicitAI Pro no celular</strong>
        <span>Abre direto da tela inicial, em tela cheia e mais rápido.</span>
        {passos ? (
          <ol className="app-instalar-passos">
            {passosPara(plataforma).map((passo) => (
              <li key={passo}>{passo}</li>
            ))}
          </ol>
        ) : null}
      </div>
      {pedido ? (
        <button
          type="button"
          className="app-instalar-sim"
          onClick={async () => {
            await pedido.prompt();
            const escolha = await pedido.userChoice.catch(() => null);
            setPedido(null);
            if (escolha?.outcome === 'accepted') setVisivel(false);
            else fechar();
          }}
        >
          Instalar
        </button>
      ) : (
        <button
          type="button"
          className="app-instalar-sim"
          aria-expanded={passos}
          onClick={() => setPassos((aberto) => !aberto)}
        >
          {passos ? 'Fechar' : 'Como instalar'}
        </button>
      )}
      <button type="button" className="app-instalar-nao" aria-label="Agora não" onClick={fechar}>
        ×
      </button>
    </aside>
  );
}
