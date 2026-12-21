'use client';

import { useEffect, useState } from 'react';
import { CHAVE_TEMA, COR_DA_BARRA, proximoTema, temaInicial, type Tema } from './tema';

function aplicar(tema: Tema) {
  const raiz = document.documentElement;
  if (tema === 'escuro') raiz.setAttribute('data-theme', 'dark');
  else raiz.removeAttribute('data-theme');
  const barra = document.querySelector('meta[name="theme-color"]');
  if (barra) barra.setAttribute('content', COR_DA_BARRA[tema]);
}

/**
 * Chave "Tema escuro" da barra superior: liga e desliga o tema escuro e guarda a escolha.
 * No computador aparece com o nome e a chave; no celular, só o ícone e a chave.
 */
export function BotaoTema({ className = 'tema-botao' }: Readonly<{ className?: string }>) {
  const [tema, setTema] = useState<Tema>('claro');

  useEffect(() => {
    let salvo: string | null = null;
    try {
      salvo = window.localStorage.getItem(CHAVE_TEMA);
    } catch {
      salvo = null;
    }
    const inicial = temaInicial(salvo);
    setTema(inicial);
    aplicar(inicial);
  }, []);

  function alternar() {
    const novo = proximoTema(tema);
    setTema(novo);
    aplicar(novo);
    try {
      window.localStorage.setItem(CHAVE_TEMA, novo);
    } catch {
      // Navegação privada sem armazenamento: o tema vale só nesta página.
    }
  }

  const escuro = tema === 'escuro';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={escuro}
      className={className}
      onClick={alternar}
      title={escuro ? 'Desligar o tema escuro' : 'Ligar o tema escuro'}
    >
      {escuro ? (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path d="M20 14.6A8.2 8.2 0 0 1 9.4 4a8.2 8.2 0 1 0 10.6 10.6Z" strokeLinejoin="miter" />
        </svg>
      ) : (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4.2" />
          <path
            d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"
            strokeLinecap="square"
          />
        </svg>
      )}
      <span className="tema-botao-nome">Tema escuro</span>
      <span className="tema-botao-chave" aria-hidden="true">
        <span />
      </span>
    </button>
  );
}
