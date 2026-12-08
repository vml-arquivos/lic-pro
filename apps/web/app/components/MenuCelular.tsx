'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { MenuGroup } from '@licitecomigo/shared';
import { Icon } from './Icon';
import { NOME_CURTO, atalhosDoCelular, atual } from './atalhos-celular';

type MenuCelularProps = Readonly<{
  groups: readonly MenuGroup[];
  pathname: string;
  nome: string;
  subtitulo: string;
  entrou: boolean;
  onSair: () => void;
  /** Painéis de outras áreas e o "ver como" da equipe, que já existem no menu lateral. */
  extras?: React.ReactNode;
}>;

/**
 * Menu do celular: barra inferior com quatro atalhos e "Menu", que abre uma folha com tudo.
 * Só aparece em tela estreita (ver mobile.css); no computador o menu lateral continua o mesmo.
 */
export function MenuCelular({
  groups,
  pathname,
  nome,
  subtitulo,
  entrou,
  onSair,
  extras,
}: MenuCelularProps) {
  const [aberto, setAberto] = useState(false);
  const atalhos = atalhosDoCelular(groups);
  const noMenu = !atalhos.some((item) => atual(pathname, item.href));

  // Trocar de tela fecha a folha.
  useEffect(() => {
    setAberto(false);
  }, [pathname]);

  // Folha aberta: trava a rolagem do fundo e fecha com Esc.
  useEffect(() => {
    if (!aberto) return undefined;
    const anterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const aoTeclar = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAberto(false);
    };
    window.addEventListener('keydown', aoTeclar);
    return () => {
      document.body.style.overflow = anterior;
      window.removeEventListener('keydown', aoTeclar);
    };
  }, [aberto]);

  return (
    <>
      <nav className="mc-barra" aria-label="Atalhos">
        {atalhos.map((item) => {
          const ativo = atual(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`mc-aba${ativo ? ' ativa' : ''}`}
              aria-current={ativo ? 'page' : undefined}
            >
              <Icon name={item.icon} size={22} />
              <span>{NOME_CURTO[item.href] ?? item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          className={`mc-aba${aberto || noMenu ? ' ativa' : ''}`}
          aria-expanded={aberto}
          aria-controls="mc-folha"
          onClick={() => setAberto((valor) => !valor)}
        >
          <Icon name="menu" size={22} />
          <span>Menu</span>
        </button>
      </nav>
      {aberto ? (
        <div className="mc-fundo" onClick={() => setAberto(false)} aria-hidden="true" />
      ) : null}
      <div
        id="mc-folha"
        className={`mc-folha${aberto ? ' aberta' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        hidden={!aberto}
      >
        <div className="mc-folha-topo">
          <div>
            <strong>{nome}</strong>
            <small>{subtitulo}</small>
          </div>
          <button
            type="button"
            className="mc-fechar"
            aria-label="Fechar o menu"
            onClick={() => setAberto(false)}
          >
            ×
          </button>
        </div>
        <div className="mc-folha-corpo">
          {groups.map((group) => (
            <section key={group.label || 'inicio'} className="mc-grupo">
              {group.label ? <h2>{group.label}</h2> : null}
              <div className="mc-itens">
                {group.items.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`mc-item${atual(pathname, item.href) ? ' ativo' : ''}`}
                  >
                    <Icon name={item.icon} size={20} />
                    <span>{item.label}</span>
                  </Link>
                ))}
              </div>
            </section>
          ))}
          {extras}
          {entrou ? (
            <button type="button" className="mc-sair" onClick={onSair}>
              Sair da conta
            </button>
          ) : null}
        </div>
      </div>
    </>
  );
}
