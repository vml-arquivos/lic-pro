'use client';

import { useState } from 'react';
import type { DestaquePublico } from '@licitecomigo/shared';
import { api, errorText, send } from '../../../../lib/api';
import { numeroDaApi, reais } from '../../../../lib/money';
import {
  Alert,
  Badge,
  Empty,
  Panel,
  Resource,
  formatDate,
  useResource,
} from '../../../components/ui';

type Destaque = DestaquePublico & { encerrado: boolean };
type EditalBusca = {
  id: string;
  titulo: string | null;
  orgao: string | null;
  uf: string | null;
  municipio_nome: string | null;
  valor_estimado: string | number | null;
  data_encerramento_proposta: string | null;
  modalidade: string | null;
};

/** Valor só quando informado (o PNCP manda 0 quando o órgão não divulga). */
function valorInformado(valor: string | number | null): string | null {
  const n = numeroDaApi(valor);
  return n !== null && n > 0 ? reais(n) : null;
}

function local(municipio: string | null, uf: string | null): string | null {
  return [municipio, uf].filter(Boolean).join('/') || null;
}

export function DestaquesAdmin({ siteUrl }: Readonly<{ siteUrl: string | null }>) {
  const [lista, recarregar] = useResource<{ destaques: Destaque[] }>('/admin/site/destaques');
  const [termo, setTermo] = useState('');
  const [resultados, setResultados] = useState<EditalBusca[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [mensagem, setMensagem] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null,
  );

  async function buscar(event: React.FormEvent) {
    event.preventDefault();
    setBuscando(true);
    setMensagem(null);
    try {
      const params = new URLSearchParams({
        page_size: '10',
        status: 'recebendo',
        ordem: 'recentes',
      });
      if (termo.trim()) params.set('q', termo.trim());
      const resposta = await api<{ data: EditalBusca[] }>(`/editais?${params.toString()}`);
      setResultados(resposta.data);
    } catch (cause) {
      setMensagem({ kind: 'error', text: errorText(cause) });
    } finally {
      setBuscando(false);
    }
  }

  async function incluir(id: string) {
    setMensagem(null);
    try {
      await send('POST', '/admin/site/destaques', { edital_id: id });
      setMensagem({ kind: 'success', text: 'Edital incluído na vitrine do site.' });
      recarregar();
    } catch (cause) {
      setMensagem({ kind: 'error', text: errorText(cause) });
    }
  }

  async function remover(id: string) {
    setMensagem(null);
    try {
      await send('DELETE', `/admin/site/destaques/${id}`);
      recarregar();
    } catch (cause) {
      setMensagem({ kind: 'error', text: errorText(cause) });
    }
  }

  async function mover(ids: string[], de: number, para: number) {
    const nova = [...ids];
    const [item] = nova.splice(de, 1);
    if (!item) return;
    nova.splice(para, 0, item);
    try {
      await send('PUT', '/admin/site/destaques/ordem', { ids: nova });
      recarregar();
    } catch (cause) {
      setMensagem({ kind: 'error', text: errorText(cause) });
    }
  }

  return (
    <div className="sa-pagina">
      {mensagem ? <Alert kind={mensagem.kind}>{mensagem.text}</Alert> : null}
      <Panel
        title="Na vitrine do site"
        actions={
          siteUrl ? (
            <a
              className="ui-btn ui-btn-ghost ui-btn-small"
              href={siteUrl}
              target="_blank"
              rel="noreferrer"
            >
              Ver no site ↗
            </a>
          ) : null
        }
      >
        <p className="sa-dica">
          Até 12 editais. O site mostra os 6 primeiros que ainda estão abertos; os encerrados saem
          sozinhos da vitrine.
        </p>
        <Resource value={lista}>
          {({ destaques }) => {
            if (!destaques.length) {
              return <Empty>Nenhum edital na vitrine. Busque abaixo e clique em “Incluir”.</Empty>;
            }
            const ids = destaques.map((item) => item.id);
            return (
              <ol className="sa-lista sa-lista-ordenada">
                {destaques.map((item, indice) => (
                  <li key={item.id}>
                    <div>
                      <strong>{item.titulo}</strong>
                      <small>
                        {[
                          item.orgao,
                          local(item.municipio_nome, item.uf),
                          item.modalidade,
                          valorInformado(item.valor_estimado),
                          item.data_encerramento
                            ? `propostas até ${formatDate(item.data_encerramento, true)}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                    </div>
                    {item.encerrado ? <Badge tone="muted">encerrado</Badge> : null}
                    <div className="sa-lista-acoes">
                      <button
                        type="button"
                        className="ui-btn ui-btn-ghost ui-btn-small"
                        disabled={indice === 0}
                        aria-label="Subir"
                        onClick={() => void mover(ids, indice, indice - 1)}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="ui-btn ui-btn-ghost ui-btn-small"
                        disabled={indice === destaques.length - 1}
                        aria-label="Descer"
                        onClick={() => void mover(ids, indice, indice + 1)}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="ui-btn ui-btn-danger ui-btn-small"
                        onClick={() => void remover(item.id)}
                      >
                        Tirar
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            );
          }}
        </Resource>
      </Panel>

      <Panel title="Incluir edital">
        <form className="ui-form sa-busca" onSubmit={(event) => void buscar(event)}>
          <label>
            Buscar editais abertos
            <input
              value={termo}
              maxLength={200}
              placeholder="Objeto, órgão ou cidade"
              onChange={(event) => setTermo(event.target.value)}
            />
          </label>
          <button className="ui-btn" type="submit" disabled={buscando}>
            {buscando ? 'Buscando…' : 'Buscar'}
          </button>
        </form>
        {resultados ? (
          resultados.length ? (
            <ul className="sa-lista">
              {resultados.map((edital) => (
                <li key={edital.id}>
                  <div>
                    <strong>{edital.titulo ?? 'Edital sem título'}</strong>
                    <small>
                      {[
                        edital.orgao,
                        local(edital.municipio_nome, edital.uf),
                        edital.modalidade,
                        valorInformado(edital.valor_estimado),
                        edital.data_encerramento_proposta
                          ? `propostas até ${formatDate(edital.data_encerramento_proposta, true)}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="ui-btn ui-btn-small"
                    onClick={() => void incluir(edital.id)}
                  >
                    Incluir
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Nenhum edital aberto encontrado com essa busca.</Empty>
          )
        ) : null}
      </Panel>
    </div>
  );
}
