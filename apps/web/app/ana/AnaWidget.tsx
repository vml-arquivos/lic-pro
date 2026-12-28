'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AnaAvatar } from '../components/AnaAvatar';
import { AnaAtalhos, AnaMensagem, AnaPensando } from './AnaInterativo';
import { AnaResumo } from './AnaResumo';
import { EVENTO_ABRIR_ANA } from './estado';
import { SAUDACAO_ANA, useAnaChat, useAnaContexto } from './useAnaChat';

type Modo = 'canto' | 'centro';

export function AnaWidget({ escopo }: Readonly<{ escopo: string | null }>) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [modo, setModo] = useState<Modo>('canto');
  const campo = useRef<HTMLInputElement>(null);
  const fim = useRef<HTMLDivElement>(null);
  const { message, setMessage, messages, loading, askAna } = useAnaChat(SAUDACAO_ANA, escopo);

  const contexto = useAnaContexto(open, escopo);

  // O centro da rede (início de cada painel) pede para abrir a conversa no meio da tela.
  useEffect(() => {
    function abrir() {
      setModo('centro');
      setOpen(true);
    }
    window.addEventListener(EVENTO_ABRIR_ANA, abrir);
    return () => window.removeEventListener(EVENTO_ABRIR_ANA, abrir);
  }, []);

  // Esc fecha a janela do centro; ao abrir, o cursor já vai para o campo de pergunta.
  useEffect(() => {
    if (!open || modo !== 'centro') return undefined;
    function aoTeclar(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        setModo('canto');
      }
    }
    window.addEventListener('keydown', aoTeclar);
    const timer = window.setTimeout(() => campo.current?.focus(), 120);
    return () => {
      window.removeEventListener('keydown', aoTeclar);
      window.clearTimeout(timer);
    };
  }, [open, modo]);

  useEffect(() => {
    if (open) fim.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [open, messages.length, loading]);

  // Na página do Hexa a conversa já está aberta: sem botão flutuante repetido.
  if (pathname === '/ana') return null;

  if (open && modo === 'centro') {
    const fechar = () => {
      setOpen(false);
      setModo('canto');
    };
    return (
      <aside className="ana-widget open centro" aria-label="Assistente de IA">
        <div
          className="ana-overlay"
          onMouseDown={(event) => event.target === event.currentTarget && fechar()}
        >
          <section
            className="ana-dialogo"
            role="dialog"
            aria-modal="true"
            aria-label="Conversa com o assistente de IA"
          >
            <header className="ana-dialogo-topo">
              <AnaAvatar tamanho="sm" />
              <div>
                <strong>Núcleo de inteligência</strong>
                <small>Assistente de IA</small>
              </div>
              <button type="button" onClick={fechar} aria-label="Fechar a conversa">
                ×
              </button>
            </header>
            <div className="ana-dialogo-corpo" aria-live="polite">
              {messages.map((item, index) => (
                <AnaMensagem item={item} key={`${item.role}-${index}`} />
              ))}
              {contexto && messages.length < 2 ? (
                <details className="ana-resumo-dobra">
                  <summary>Resumo do dia</summary>
                  <AnaResumo contexto={contexto} />
                </details>
              ) : null}
              {loading ? <AnaPensando /> : null}
              <div ref={fim} />
            </div>
            <AnaAtalhos
              pathname={pathname}
              area={contexto?.area}
              disabled={loading}
              onEscolher={(pedido) => void askAna(pedido)}
            />
            <form
              className="ana-dialogo-form"
              onSubmit={(event) => {
                event.preventDefault();
                void askAna();
              }}
            >
              <input
                ref={campo}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Escreva sua dúvida aqui…"
                aria-label="Mensagem para o assistente"
                disabled={loading}
                maxLength={2000}
              />
              <button type="submit" disabled={loading || !message.trim()}>
                {loading ? '…' : 'Enviar'}
              </button>
            </form>
            <p className="ana-dialogo-nota">Confira no edital oficial antes de decidir.</p>
          </section>
        </div>
      </aside>
    );
  }

  return (
    <aside className={`ana-widget ${open ? 'open' : ''}`} aria-label="Assistente de IA">
      {open ? (
        <div className="ana-panel">
          <div className="ana-panel-heading">
            <div>
              <AnaAvatar tamanho="sm" />
              <span className="ana-titulo">
                <strong>Núcleo de inteligência</strong>
                <small>Assistente de IA</small>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Minimizar o assistente"
            >
              −
            </button>
          </div>
          {contexto && messages.length < 2 ? (
            <details className="ana-resumo-dobra">
              <summary>Resumo do dia</summary>
              <AnaResumo contexto={contexto} />
            </details>
          ) : null}
          <div className="ana-messages" aria-live="polite">
            {messages.map((item, index) => (
              <AnaMensagem item={item} key={`${item.role}-${index}`} />
            ))}
            {loading ? <AnaPensando /> : null}
          </div>
          <AnaAtalhos
            pathname={pathname}
            area={contexto?.area}
            disabled={loading}
            onEscolher={(pedido) => void askAna(pedido)}
          />
          <div className="ana-input-row">
            <input
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void askAna();
              }}
              placeholder="Escreva sua dúvida aqui…"
              aria-label="Mensagem para o assistente"
              disabled={loading}
              maxLength={2000}
            />
            <button
              type="button"
              onClick={() => void askAna()}
              disabled={loading || !message.trim()}
            >
              {loading ? '…' : 'Enviar'}
            </button>
          </div>
          <p className="ana-nota-curta">Confira no edital oficial antes de decidir.</p>
        </div>
      ) : null}
      <button
        className={`ana-fab${open ? ' ana-fab-aberto' : ''}`}
        type="button"
        aria-label={open ? 'Minimizar o assistente' : 'Abrir o assistente de IA'}
        title={open ? 'Minimizar o assistente' : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? (
          <span aria-hidden="true">⌄</span>
        ) : (
          <>
            <AnaAvatar tamanho="mini" />
            <span className="ana-fab-texto">Assistente IA</span>
          </>
        )}
      </button>
    </aside>
  );
}
