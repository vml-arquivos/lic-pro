'use client';

import { useEffect, useState } from 'react';

export const CONSENT_KEY = 'lc-cookie-consent';
export const CONSENT_EVENT = 'lc-cookie-consent';

function salvar(valor: 'accepted' | 'necessary') {
  try {
    window.localStorage.setItem(CONSENT_KEY, valor);
  } catch {
    // Navegador sem armazenamento: a escolha vale só nesta visita.
  }
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: valor }));
}

export function CookieBanner() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    try {
      setVisible(window.localStorage.getItem(CONSENT_KEY) === null);
    } catch {
      setVisible(true);
    }
  }, []);
  if (!visible) return null;
  return (
    <aside className="cookie-banner" role="dialog" aria-label="Preferências de cookies">
      <p>
        Usamos cookies necessários para o site funcionar. Com a sua permissão, usamos também cookies
        de análise e de anúncios para medir visitas. Veja a{' '}
        <a href="/privacidade">política de privacidade</a>.
      </p>
      <div>
        <button
          className="button button-primary"
          onClick={() => {
            salvar('accepted');
            setVisible(false);
          }}
        >
          Aceitar todos
        </button>
        <button
          className="button button-quiet"
          onClick={() => {
            salvar('necessary');
            setVisible(false);
          }}
        >
          Somente necessários
        </button>
      </div>
    </aside>
  );
}
