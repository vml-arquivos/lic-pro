'use client';

import { useState } from 'react';
import { errorText, send } from '../../../../lib/api';
import { Alert, Empty, Panel, Resource, formatDate, useResource } from '../../../components/ui';
import { BotaoEnviarFoto } from '../SeletorDeFoto';
import { tamanhoLegivel, urlDaFoto, type FotoSite } from '../fotos-lib';

export function FotosAdmin() {
  const [lista, recarregar] = useResource<{ fotos: FotoSite[] }>('/admin/site/midia');
  const [mensagem, setMensagem] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null,
  );

  async function apagar(foto: FotoSite) {
    if (
      !window.confirm(
        `Apagar “${foto.nome}”? Onde ela estiver em uso, o site deixa de mostrá-la. Não dá para desfazer.`,
      )
    ) {
      return;
    }
    setMensagem(null);
    try {
      await send('DELETE', `/admin/site/midia/${foto.id}`);
      setMensagem({ kind: 'success', text: 'Foto apagada.' });
      recarregar();
    } catch (cause) {
      setMensagem({ kind: 'error', text: errorText(cause) });
    }
  }

  return (
    <div className="sa-pagina">
      {mensagem ? <Alert kind={mensagem.kind}>{mensagem.text}</Alert> : null}
      <Panel
        title="Biblioteca de fotos"
        actions={
          <BotaoEnviarFoto
            onEnviada={() => {
              setMensagem({ kind: 'success', text: 'Foto enviada.' });
              recarregar();
            }}
          />
        }
      >
        <p className="sa-dica">
          JPG, PNG ou WebP. Fotos grandes são reduzidas automaticamente para até 2000 px e 3 MB.
        </p>
        <Resource value={lista}>
          {({ fotos }) =>
            fotos.length ? (
              <ul className="sa-galeria">
                {fotos.map((foto) => (
                  <li key={foto.id}>
                    <a
                      href={urlDaFoto(foto.id)}
                      target="_blank"
                      rel="noreferrer"
                      className="sa-galeria-img"
                    >
                      <img
                        src={urlDaFoto(foto.id)}
                        alt={foto.texto_alternativo || foto.nome}
                        loading="lazy"
                      />
                    </a>
                    <div className="sa-galeria-info">
                      <strong title={foto.nome}>{foto.nome}</strong>
                      <small>
                        {[
                          foto.largura && foto.altura ? `${foto.largura} × ${foto.altura}` : null,
                          tamanhoLegivel(foto.tamanho),
                          formatDate(foto.created_at),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="ui-btn ui-btn-danger ui-btn-small"
                      onClick={() => void apagar(foto)}
                    >
                      Apagar
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Nenhuma foto ainda. Clique em “Enviar foto”.</Empty>
            )
          }
        </Resource>
      </Panel>
    </div>
  );
}
