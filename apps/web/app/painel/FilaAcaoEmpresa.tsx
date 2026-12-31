'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Badge, Empty, useResource } from '../components/ui';
import { ACOES, acaoHref, fatosDaAcao, type ItemFila } from './fila-acao-lib';

type Fila =
  | { estado: 'sem_empresa' }
  | {
      estado: 'pronto';
      gerado_em: string;
      total: number;
      imediatas: number;
      altas: number;
      pagina: number;
      paginas: number;
      data: ItemFila[];
    };

function PaginaFila({
  pagina,
  setPagina,
}: Readonly<{ pagina: number; setPagina: (p: number) => void }>) {
  const [fila, reload] = useResource<Fila>('/empresa/fila-acao?pagina=' + pagina);
  if (fila.state === 'loading') return <p className="ui-loading">Identificando próximas ações…</p>;
  if (fila.state === 'error')
    return (
      <p className="ui-meta" role="status">
        Não foi possível consultar as ações da carteira.{' '}
        <button type="button" className="ui-btn ui-btn-ghost ui-btn-small" onClick={reload}>
          Tentar novamente
        </button>
      </p>
    );
  if (fila.data.estado === 'sem_empresa')
    return <p className="ui-meta">A fila requer vínculo ativo com a empresa da sessão.</p>;
  const data = fila.data;
  if (!data.total)
    return <Empty>Nenhuma oportunidade ativa requer acompanhamento nesta carteira.</Empty>;
  return (
    <>
      <p className="ui-meta">
        {data.total} oportunidade(s) em acompanhamento · {data.imediatas} imediata(s) · {data.altas}{' '}
        de alta atenção
      </p>
      <ul className="op-list">
        {data.data.map((item) => (
          <li key={item.id}>
            <span style={{ overflowWrap: 'anywhere' }}>
              <strong>
                <Link href={acaoHref(item)}>{ACOES[item.acao].label}</Link>
              </strong>
              <small>{item.titulo}</small>
              <small>{fatosDaAcao(item).join(' ')}</small>
            </span>
            <Badge tone={item.prioridade === 0 ? 'bad' : item.prioridade === 1 ? 'warn' : 'muted'}>
              {item.prioridade === 0
                ? 'Imediata'
                : item.prioridade === 1
                  ? 'Alta atenção'
                  : 'Acompanhar'}
            </Badge>
          </li>
        ))}
      </ul>
      {data.paginas > 1 ? (
        <div className="ui-header-actions" aria-label="Páginas das próximas ações">
          <button
            type="button"
            className="ui-btn ui-btn-ghost ui-btn-small"
            disabled={data.pagina <= 1}
            onClick={() => setPagina(data.pagina - 1)}
          >
            Anterior
          </button>
          <span className="ui-meta">
            Página {data.pagina} de {data.paginas}
          </span>
          <button
            type="button"
            className="ui-btn ui-btn-ghost ui-btn-small"
            disabled={data.pagina >= data.paginas}
            onClick={() => setPagina(data.pagina + 1)}
          >
            Próxima
          </button>
        </div>
      ) : null}
      <p className="ui-meta">
        Orientação baseada nos registros atuais; confirme as datas oficiais e os requisitos antes de
        agir. Não envia propostas nem altera decisões.
      </p>
    </>
  );
}

export function FilaAcaoEmpresa() {
  const [pagina, setPagina] = useState(1);
  return (
    <section aria-label="Próximas ações da carteira">
      <h3>Próximas ações da carteira</h3>
      <PaginaFila key={pagina} pagina={pagina} setPagina={setPagina} />
    </section>
  );
}
