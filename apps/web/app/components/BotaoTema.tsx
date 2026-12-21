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
 * Botão discreto de tema na barra superior (mesmo tamanho do sino): mostra a lua no tema
 * claro e o sol no escuro, alterna entre os dois e guarda a escolha.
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
  const rotulo = escuro ? 'Usar tema claro' : 'Usar tema escuro';
  return (
    <button
      type="button"
      aria-pressed={escuro}
      aria-label={rotulo}
      className={className}
      onClick={alternar}
      title={rotulo}
    >
      {escuro ? (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4" />
          <path
            d="M12 2.8v2M12 19.2v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.8 12h2M19.2 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          aria-hidden="true"
        >
          <path d="M20 14.6A8.2 8.2 0 0 1 9.4 4a8.2 8.2 0 1 0 10.6 10.6Z" strokeLinejoin="round" />
        </svg>
      )}
    </button>
  );
}
