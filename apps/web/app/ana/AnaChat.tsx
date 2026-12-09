'use client';

import { useEffect, useRef } from 'react';
import { AnaLinks, AnaResumo } from './AnaResumo';
import { SAUDACAO_ANA, useAnaChat, useAnaContexto } from './useAnaChat';

/** Caixa de conversa aberta na página do Hexa: histórico e campo de pergunta livre. */
export function AnaChat() {
  const { message, setMessage, messages, loading, askAna } = useAnaChat(SAUDACAO_ANA);
  const contexto = useAnaContexto(true);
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
          <div className={`ana-message ${item.role}`} key={`${item.role}-${index}`}>
            <small>{item.role === 'usuario' ? 'Você' : 'Hexa'}</small>
            <p>{item.text}</p>
            {item.links?.length ? <AnaLinks links={item.links} /> : null}
          </div>
        ))}
        {contexto && messages.length < 2 ? <AnaResumo contexto={contexto} /> : null}
        {loading ? (
          <div className="ana-message assistente">
            <small>Hexa</small>
            <p>Um instante…</p>
          </div>
        ) : null}
        <div ref={end} />
      </div>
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
