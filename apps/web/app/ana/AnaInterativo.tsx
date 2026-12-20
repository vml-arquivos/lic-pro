'use client';

import { useEffect, useState } from 'react';
import { AnaLinks } from './AnaResumo';
import { atalhosPara, documentoWord, nomeDoArquivo, respostaLonga } from './atalhos';
import type { ChatMessage } from './useAnaChat';

/** Uma fala da conversa. Respostas longas do Hexa ganham Copiar e Baixar (.doc). */
export function AnaMensagem({ item }: Readonly<{ item: ChatMessage }>) {
  const [copiado, setCopiado] = useState(false);
  const acoes = item.role === 'assistente' && respostaLonga(item.text);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(item.text);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  }

  function baixar() {
    const arquivo = new Blob([documentoWord(item.text, 'Hexa · LicitAI Pro')], {
      type: 'application/msword',
    });
    const url = URL.createObjectURL(arquivo);
    const link = document.createElement('a');
    link.href = url;
    link.download = nomeDoArquivo(new Date());
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function salvarPdf() {
    // Abre o texto numa janela limpa e chama a impressão: lá a pessoa escolhe "Salvar como PDF".
    const janela = window.open('', '_blank');
    if (!janela) return;
    janela.document.open();
    janela.document.write(documentoWord(item.text, 'Hexa · LicitAI Pro'));
    janela.document.close();
    janela.focus();
    window.setTimeout(() => janela.print(), 300);
  }

  return (
    <div className={`ana-message ${item.role}`}>
      <small>{item.role === 'usuario' ? 'Você' : 'Hexa'}</small>
      <p>{item.text}</p>
      {item.links?.length ? <AnaLinks links={item.links} /> : null}
      {acoes ? (
        <div className="ana-acoes-msg">
          <button type="button" onClick={() => void copiar()}>
            {copiado ? 'Copiado' : 'Copiar'}
          </button>
          <button type="button" onClick={baixar}>
            Baixar para Word
          </button>
          <button type="button" onClick={salvarPdf}>
            Salvar em PDF
          </button>
        </div>
      ) : null}
    </div>
  );
}

const ETAPAS = [
  'Entendendo o pedido…',
  'Consultando os dados…',
  'Cruzando as informações…',
  'Escrevendo a resposta…',
];

/** Enquanto o Hexa trabalha, mostra em que etapa ele está. */
export function AnaPensando() {
  const [etapa, setEtapa] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(
      () => setEtapa((atual) => Math.min(atual + 1, ETAPAS.length - 1)),
      2600,
    );
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="ana-message assistente ana-pensando" role="status">
      <small>Hexa</small>
      <p>
        <span className="ana-pontos" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        {ETAPAS[etapa]}
      </p>
    </div>
  );
}

/** Ações rápidas da tela atual: um toque manda o pedido ao Hexa. */
export function AnaAtalhos({
  pathname,
  area,
  disabled,
  onEscolher,
}: Readonly<{
  pathname: string | null;
  area: string | null | undefined;
  disabled: boolean;
  onEscolher: (pedido: string) => void;
}>) {
  const atalhos = atalhosPara(pathname, area);
  if (!atalhos.length) return null;
  return (
    <div className="ana-atalhos" role="group" aria-label="Ações rápidas do Hexa">
      {atalhos.map((atalho) => (
        <button
          key={atalho.rotulo}
          type="button"
          disabled={disabled}
          title={atalho.pedido}
          onClick={() => onEscolher(atalho.pedido)}
        >
          {atalho.rotulo}
        </button>
      ))}
    </div>
  );
}
