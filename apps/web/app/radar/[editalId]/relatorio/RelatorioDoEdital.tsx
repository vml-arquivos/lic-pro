'use client';

import { Fragment, useEffect, useState } from 'react';
import { nomeDoPortal } from '../../../portais/portais-lib';
import { formatarCelula, type Dossie } from './dossie';

type Estado =
  | { tipo: 'carregando' }
  | { tipo: 'erro'; mensagem: string }
  | { tipo: 'pronto'; dossie: Dossie; analise: { texto: string; gerada_em: string } | null };

const ERROS: Record<number, string> = {
  401: 'Sua sessão expirou. Entre de novo para gerar o relatório.',
  404: 'Não encontramos este edital na sua conta.',
};

function analiseGuardada(editalId: string): { texto: string; gerada_em: string } | null {
  try {
    const bruto = window.sessionStorage.getItem(`lc-analise-ia:${editalId}`);
    const valor = bruto ? (JSON.parse(bruto) as { texto?: unknown; gerada_em?: unknown }) : null;
    return valor && typeof valor.texto === 'string' && typeof valor.gerada_em === 'string'
      ? { texto: valor.texto, gerada_em: valor.gerada_em }
      : null;
  } catch {
    return null;
  }
}

/** Seções de duas colunas (Campo/Valor ou Tópico/Análise) aparecem como ficha, sem cabeçalho. */
function ehFicha(cabecalho: readonly string[]): boolean {
  return cabecalho.length === 2 && ['Campo', 'Tópico'].includes(cabecalho[0] ?? '');
}

function dataHora(iso: string): string {
  const data = new Date(iso);
  return Number.isNaN(data.getTime())
    ? iso
    : data.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

/**
 * Relatório do edital: resumo, itens, documentos, documentação técnica, leitura, preços pagos,
 * concorrentes e resultados, mais o parecer da IA se ele já foi gerado nesta aba. "Salvar em PDF"
 * usa a impressão do navegador (no celular e no computador), sem enviar nada a terceiros.
 */
export function RelatorioDoEdital({ editalId }: Readonly<{ editalId: string }>) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' });

  useEffect(() => {
    let ativo = true;
    fetch(`/api/core/editais/${encodeURIComponent(editalId)}/dossie`, { cache: 'no-store' })
      .then(async (resposta) => {
        if (!resposta.ok)
          throw new Error(ERROS[resposta.status] ?? 'Não foi possível gerar o relatório agora.');
        return (await resposta.json()) as Dossie;
      })
      .then((dossie) => {
        if (ativo) setEstado({ tipo: 'pronto', dossie, analise: analiseGuardada(editalId) });
      })
      .catch((erro: unknown) => {
        if (ativo)
          setEstado({
            tipo: 'erro',
            mensagem:
              erro instanceof Error ? erro.message : 'Não foi possível gerar o relatório agora.',
          });
      });
    return () => {
      ativo = false;
    };
  }, [editalId]);

  const [gerando, setGerando] = useState(false);
  const [erroAnalise, setErroAnalise] = useState<string | null>(null);

  async function gerarAnalise() {
    setGerando(true);
    setErroAnalise(null);
    try {
      const resposta = await fetch('/api/ana/analise-edital', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ edital_id: editalId }),
      });
      const dados = resposta.ok ? ((await resposta.json()) as { texto?: string }) : null;
      if (!dados?.texto) {
        setErroAnalise(
          'Não foi possível gerar a análise detalhada agora. O relatório segue com a análise da oportunidade.',
        );
        return;
      }
      const nova = { texto: dados.texto, gerada_em: new Date().toISOString() };
      try {
        window.sessionStorage.setItem(`lc-analise-ia:${editalId}`, JSON.stringify(nova));
      } catch {
        // Sem armazenamento: vale enquanto a página estiver aberta.
      }
      setEstado((atual) => (atual.tipo === 'pronto' ? { ...atual, analise: nova } : atual));
    } catch {
      setErroAnalise(
        'Não foi possível gerar a análise detalhada agora. O relatório segue com a análise da oportunidade.',
      );
    } finally {
      setGerando(false);
    }
  }

  const detalhada =
    estado.tipo !== 'pronto' ? null : estado.analise ? (
      <section className="rel-secao">
        <h2>Análise detalhada</h2>
        <p className="rel-meta">Gerada em {dataHora(estado.analise.gerada_em)}</p>
        <div className="rel-texto">{estado.analise.texto}</div>
      </section>
    ) : (
      <section className="rel-secao no-print">
        <h2>Análise detalhada</h2>
        <p className="rel-meta">
          Parecer completo, com riscos, preço e recomendação, para incluir neste relatório.
        </p>
        <button
          type="button"
          className="ui-btn ui-btn-ghost ui-btn-small"
          disabled={gerando}
          onClick={() => void gerarAnalise()}
        >
          {gerando ? 'Gerando… (até 1 minuto)' : 'Gerar análise detalhada'}
        </button>
        {erroAnalise ? <p className="rel-meta">{erroAnalise}</p> : null}
      </section>
    );

  const planilha = `/api/core/editais/${encodeURIComponent(editalId)}/dossie.xlsx`;

  return (
    <div className="rel-pagina">
      <div className="rel-acoes no-print">
        <a className="ui-btn ui-btn-ghost ui-btn-small" href={`/radar/${editalId}`}>
          Voltar ao edital
        </a>
        <a className="ui-btn ui-btn-ghost ui-btn-small" href={planilha}>
          Baixar planilha (Excel)
        </a>
        <button
          type="button"
          className="ui-btn ui-btn-primary ui-btn-small"
          disabled={estado.tipo !== 'pronto'}
          onClick={() => window.print()}
        >
          Salvar em PDF
        </button>
      </div>
      <p className="rel-dica no-print">
        Em &quot;Salvar em PDF&quot;, escolha &quot;Salvar como PDF&quot; no destino da impressão.
      </p>

      {estado.tipo === 'carregando' ? <p className="rel-aviso">Montando o relatório…</p> : null}
      {estado.tipo === 'erro' ? (
        <p className="rel-aviso" role="alert">
          {estado.mensagem}
        </p>
      ) : null}

      {estado.tipo === 'pronto' ? (
        <article className="rel-doc">
          <header className="rel-cabecalho">
            <div className="rel-marca">
              <img src="/icons/icon-192.png" alt="" width={36} height={36} />
              <span>LicitAI Pro</span>
            </div>
            <p className="rel-tipo">Relatório do edital</p>
            <h1>{nomeDoPortal(estado.dossie.titulo)}</h1>
            <p className="rel-meta">Gerado em {dataHora(estado.dossie.gerado_em)}</p>
          </header>

          {estado.dossie.secoes.map((secao, indice) => (
            <Fragment key={secao.nome}>
              {indice === 1 ? detalhada : null}
              <section
                className={`rel-secao${secao.nome === 'Análise da oportunidade' ? ' rel-destaque' : ''}`}
              >
                <h2>{secao.nome}</h2>
                <div className="rel-tabela-caixa">
                  <table className={ehFicha(secao.cabecalho) ? 'rel-ficha' : 'rel-tabela'}>
                    {ehFicha(secao.cabecalho) ? null : (
                      <thead>
                        <tr>
                          {secao.cabecalho.map((coluna) => (
                            <th key={coluna} scope="col">
                              {coluna}
                            </th>
                          ))}
                        </tr>
                      </thead>
                    )}
                    <tbody>
                      {secao.linhas.map((linha, indice) => (
                        <tr key={indice}>
                          {linha.map((valor, coluna) =>
                            ehFicha(secao.cabecalho) && coluna === 0 ? (
                              <th key={coluna} scope="row">
                                {formatarCelula(valor, secao.cabecalho[coluna])}
                              </th>
                            ) : (
                              <td
                                key={coluna}
                                className={typeof valor === 'number' ? 'rel-num' : undefined}
                              >
                                {formatarCelula(
                                  valor,
                                  // Na ficha (Campo / Valor), o formato vem do nome do campo.
                                  ehFicha(secao.cabecalho)
                                    ? String(linha[0])
                                    : secao.cabecalho[coluna],
                                )}
                              </td>
                            ),
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </Fragment>
          ))}
          {estado.dossie.secoes.length < 2 ? detalhada : null}

          <footer className="rel-rodape">
            Informações reunidas de fontes públicas (PNCP e portais de compras) e da sua conta no
            LicitAI Pro. Confira sempre no edital oficial antes de decidir.
          </footer>
        </article>
      ) : null}
    </div>
  );
}
