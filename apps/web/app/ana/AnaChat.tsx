'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { AnaAtalhos, AnaMensagem, AnaPensando } from './AnaInterativo';
import { AnaResumo } from './AnaResumo';
import { SAUDACAO_ANA, useAnaChat, useAnaContexto } from './useAnaChat';

/** Caixa de conversa aberta na página do Hexa: histórico e campo de pergunta livre. */
export function AnaChat({ escopo }: Readonly<{ escopo: string | null }>) {
  const { message, setMessage, messages, loading, askAna } = useAnaChat(SAUDACAO_ANA, escopo);
  const contexto = useAnaContexto(true, escopo);
  const pathname = usePathname();
  const end = useRef<HTMLDivElement>(null);

  // Vindo de “Perguntar ao Hexa” em outra tela: a pergunta já aparece no campo, sem enviar sozinha.
  useEffect(() => {
    const pergunta = new URLSearchParams(window.location.search).get('pergunta');
    if (pergunta) setMessage(pergunta.slice(0, 2000));
  }, []);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [messages.length, loading]);

  return (
    <section className="ana-box" aria-label="Conversa com o Hexa">
      <div className="ana-box-messages" aria-live="polite">
        {messages.map((item, index) => (
          <AnaMensagem item={item} key={`${item.role}-${index}`} />
        ))}
        {contexto && messages.length < 2 ? <AnaResumo contexto={contexto} /> : null}
        {loading ? <AnaPensando /> : null}
        <div ref={end} />
      </div>
      <AnaAtalhos
        pathname={pathname}
        area={contexto?.area}
        disabled={loading}
        onEscolher={(pedido) => void askAna(pedido)}
      />
      <form
        className="ana-box-input"
        onSubmit={(event) => {
          event.preventDefault();
          void askAna();
        }}
      >
        <input
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="Escreva sua dúvida aqui…"
          aria-label="Mensagem para o Hexa"
          disabled={loading}
          maxLength={2000}
          autoFocus
        />
        <button type="submit" disabled={loading || !message.trim()}>
          {loading ? '…' : 'Enviar'}
        </button>
      </form>
      <p className="ana-box-note">Confira sempre no edital oficial antes de decidir.</p>
    </section>
  );
}
