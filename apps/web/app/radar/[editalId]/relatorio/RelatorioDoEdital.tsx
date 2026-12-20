'use client';

import { useEffect, useState } from 'react';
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
            <h1>{estado.dossie.titulo}</h1>
            <p className="rel-meta">Gerado em {dataHora(estado.dossie.gerado_em)}</p>
          </header>

          {estado.analise ? (
            <section className="rel-secao">
              <h2>Parecer da IA</h2>
              <p className="rel-meta">Gerado em {dataHora(estado.analise.gerada_em)}</p>
              <div className="rel-texto">{estado.analise.texto}</div>
            </section>
          ) : null}

          {estado.dossie.secoes.map((secao) => (
            <section className="rel-secao" key={secao.nome}>
              <h2>{secao.nome}</h2>
              <div className="rel-tabela-caixa">
                <table
                  className={
                    secao.cabecalho.length === 2 && secao.cabecalho[0] === 'Campo'
                      ? 'rel-ficha'
                      : 'rel-tabela'
                  }
                >
                  {secao.cabecalho.length === 2 && secao.cabecalho[0] === 'Campo' ? null : (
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
                          secao.cabecalho[0] === 'Campo' && coluna === 0 ? (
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
                                secao.cabecalho[0] === 'Campo'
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
          ))}

          <footer className="rel-rodape">
            Informações reunidas de fontes públicas (PNCP e portais de compras) e da sua conta no
            LicitAI Pro. Confira sempre no edital oficial antes de decidir.
          </footer>
        </article>
      ) : null}
    </div>
  );
}
