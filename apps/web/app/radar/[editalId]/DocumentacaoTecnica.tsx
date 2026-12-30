'use client';

import { useEffect, useState } from 'react';
import type { DocumentacaoTecnica as Documentacao } from '@licitecomigo/shared';
import { api, errorText } from '../../../lib/api';
import { Badge } from '../../components/ui';
import './documentacao.css';

type Resposta = {
  documentacao: Documentacao;
  portal: {
    nome: string;
    slug: string;
    site: string | null;
    link_edital: string | null;
  } | null;
  itens_coletados: number;
  documentos_coletados: number;
};

/**
 * Documentação técnica do edital: o que reunir para participar, montada automaticamente.
 * Recarrega quando os itens e documentos do PNCP são buscados (`versao` muda).
 */
export function DocumentacaoTecnica({
  editalId,
  versao,
  semArquivos = false,
}: Readonly<{ editalId: string; versao: string; semArquivos?: boolean }>) {
  const [estado, setEstado] = useState<
    { s: 'carregando' } | { s: 'erro'; mensagem: string } | { s: 'pronto'; dados: Resposta }
  >({ s: 'carregando' });

  useEffect(() => {
    let ativo = true;
    api<Resposta>(`/editais/${editalId}/documentacao-tecnica`)
      .then((dados) => ativo && setEstado({ s: 'pronto', dados }))
      .catch((cause: unknown) => ativo && setEstado({ s: 'erro', mensagem: errorText(cause) }));
    return () => {
      ativo = false;
    };
  }, [editalId, versao]);

  if (estado.s === 'carregando') {
    return <p className="rd-painel-msg">Carregando…</p>;
  }
  if (estado.s === 'erro') {
    return (
      <p className="rd-painel-msg rd-painel-erro" role="alert">
        {estado.mensagem}
      </p>
    );
  }
  const { documentacao: doc, portal } = estado.dados;

  return (
    <div className="dt">
      <p className="dt-resumo">
        <strong>{doc.tipo_objeto_nome}</strong>
      </p>
      {portal ? (
        <p className="dt-portal">
          Portal: <strong>{portal.nome}</strong>
          {portal.link_edital ? (
            <>
              {' · '}
              <a href={portal.link_edital} target="_blank" rel="noreferrer noopener">
                abrir no portal
              </a>
            </>
          ) : null}
          {portal.site ? (
            <>
              {' · '}
              <a href={portal.site} target="_blank" rel="noreferrer noopener">
                site do portal
              </a>
            </>
          ) : null}
        </p>
      ) : null}

      {doc.pontos_de_atencao.length ? (
        <ul className="dt-atencao" aria-label="Pontos de atenção">
          {doc.pontos_de_atencao.map((ponto) => (
            <li key={ponto}>{ponto}</li>
          ))}
        </ul>
      ) : null}

      <p className="dt-resumo">{doc.aviso}</p>
      {doc.grupos.map((grupo, indice) => (
        <details key={grupo.grupo} className="dt-grupo dt-dobra" open={indice === 0}>
          <summary>
            <h3>{grupo.titulo}</h3>
            <small>
              {grupo.exigencias.length} {grupo.exigencias.length === 1 ? 'exigência' : 'exigências'}
              {grupo.exigencias.some((item) => item.mencionado)
                ? ` · ${grupo.exigencias.filter((item) => item.mencionado).length} com menção textual`
                : ''}
            </small>
          </summary>
          <ul>
            {grupo.exigencias.map((item) => (
              <li key={item.id} className={item.mencionado ? 'dt-item dt-item-edital' : 'dt-item'}>
                <div className="dt-item-topo">
                  <strong>{item.titulo}</strong>
                  {item.evidencia?.fonte === 'documento' ? (
                    <Badge tone="ok">{`Menção na página ${item.evidencia.pagina}`}</Badge>
                  ) : item.evidencia?.fonte === 'pncp' ? (
                    <Badge tone="warn">Menção no PNCP</Badge>
                  ) : item.evidencia?.fonte === 'metadados' || item.mencionado ? (
                    <Badge tone="warn">Indício a conferir</Badge>
                  ) : null}
                </div>
                <p>{item.detalhe}</p>
                {item.evidencia?.fonte === 'documento' ? (
                  <small>
                    Fonte: {item.evidencia.documento} · página {item.evidencia.pagina}
                  </small>
                ) : null}
              </li>
            ))}
          </ul>
        </details>
      ))}

      {doc.documentos.length && !semArquivos ? (
        <section className="dt-grupo">
          <h3>Arquivos publicados no PNCP</h3>
          <ul>
            {doc.documentos.map((arquivo, indice) => (
              <li key={`${arquivo.nome}-${indice}`} className="dt-item">
                <div className="dt-item-topo">
                  <strong>{arquivo.papel_nome}</strong>
                  {arquivo.url ? (
                    <a href={arquivo.url} target="_blank" rel="noreferrer noopener">
                      {arquivo.nome}
                    </a>
                  ) : (
                    <span>{arquivo.nome}</span>
                  )}
                </div>
                <p>{arquivo.serve}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
