'use client';

import { useEffect, useState } from 'react';
import { dadosPosteriores, chaveAnalise } from './analise-vigencia';

const ERROS: Record<number, string> = {
  401: 'Sua sessão expirou. Entre de novo para pedir a análise.',
  404: 'Não encontramos este edital na sua conta.',
  429: 'O limite de uso da IA deste mês foi atingido. Ele renova no próximo mês.',
  503: 'A IA está indisponível agora. Tente de novo em alguns minutos.',
};

type Guardada = { texto: string; gerada_em: string; iniciada_em: string };

function lerGuardada(usuario: string, editalId: string): Guardada | null {
  try {
    const bruto = window.sessionStorage.getItem(chaveAnalise(usuario, editalId));
    const dados = bruto ? (JSON.parse(bruto) as Partial<Guardada>) : null;
    return dados &&
      typeof dados.texto === 'string' &&
      typeof dados.gerada_em === 'string' &&
      typeof dados.iniciada_em === 'string'
      ? (dados as Guardada)
      : null;
  } catch {
    return null;
  }
}

/**
 * Parecer do Hexa sobre o edital inteiro: ficha, itens, leitura dos documentos, preços pagos,
 * concorrentes e resultados. Fica guardado nesta aba do navegador até ser gerado de novo.
 */
export function AnaliseCompleta({
  editalId,
  usuario,
  datasDeAtualizacao,
}: Readonly<{
  editalId: string;
  usuario: string;
  datasDeAtualizacao: readonly (string | null | undefined)[];
}>) {
  const [analise, setAnalise] = useState<Guardada | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aberta, setAberta] = useState(true);

  useEffect(() => {
    setAnalise(lerGuardada(usuario, editalId));
  }, [usuario, editalId]);

  async function gerar() {
    setOcupado(true);
    setErro(null);
    const iniciada_em = new Date().toISOString();
    try {
      const resposta = await fetch('/api/ana/analise-edital', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ edital_id: editalId }),
      });
      if (!resposta.ok) {
        setErro(ERROS[resposta.status] ?? 'Não foi possível gerar a análise agora.');
        return;
      }
      const dados = (await resposta.json()) as { texto?: string };
      if (!dados.texto) {
        setErro('A IA não devolveu a análise. Tente de novo.');
        return;
      }
      const nova = { texto: dados.texto, gerada_em: new Date().toISOString(), iniciada_em };
      setAnalise(nova);
      setAberta(true);
      try {
        window.sessionStorage.setItem(chaveAnalise(usuario, editalId), JSON.stringify(nova));
      } catch {
        // Sem armazenamento: a análise vale só enquanto a página estiver aberta.
      }
    } catch {
      setErro('Não foi possível gerar a análise agora.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section id="analise-ia" className="detail-card ai-analise">
      <div className="ai-analise-topo">
        <div>
          <h2>Análise do edital com IA</h2>
          <p>
            O Hexa cruza a ficha, os itens, os documentos lidos, os preços pagos e os concorrentes e
            aponta oportunidades, exigências identificadas, lacunas e riscos.
          </p>
        </div>
        <button type="button" className="ui-btn" disabled={ocupado} onClick={() => void gerar()}>
          {ocupado ? 'Analisando…' : analise ? 'Gerar de novo' : 'Gerar análise'}
        </button>
      </div>
      {ocupado ? (
        <p className="ai-analise-espera" role="status">
          Consultando os dados disponíveis deste edital. Isso pode levar alguns instantes.
        </p>
      ) : null}
      {erro ? (
        <p className="ai-analise-erro" role="alert">
          {erro}
        </p>
      ) : null}
      {analise ? (
        <>
          <button
            type="button"
            className="ai-analise-alternar"
            aria-expanded={aberta}
            onClick={() => setAberta((valor) => !valor)}
          >
            {aberta ? 'Recolher análise' : 'Abrir análise'}
            <small>
              {' '}
              · gerada em{' '}
              {new Date(analise.gerada_em).toLocaleString('pt-BR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </small>
          </button>
          {dadosPosteriores(analise.iniciada_em, datasDeAtualizacao) ? (
            <p className="ai-analise-erro" role="status">
              O sistema registrou atualização dos dados deste edital após o início desta análise.
              Confira o <a href="#historico">histórico</a> e os documentos antes de reutilizá-la.
              Uma nova análise só será gerada se você solicitar.
            </p>
          ) : null}
          {aberta ? <div className="ai-analise-texto">{analise.texto}</div> : null}
          <p className="ai-analise-nota">
            Gerada por IA a partir dos dados disponíveis, que podem estar incompletos. Confira no
            edital oficial antes de decidir. Não é parecer jurídico.
          </p>
        </>
      ) : null}
    </section>
  );
}
