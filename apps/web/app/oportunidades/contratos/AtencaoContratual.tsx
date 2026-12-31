'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Badge, Empty, Panel, useResource } from '../../components/ui';
import { TIPOS } from './contratos-lib';
import {
  ACOES_CONTRATUAIS,
  caminhoAtencao,
  fatosAtencao,
  type ItemAtencao,
} from './atencao-contratual-lib';

type Resumo =
  | { estado: 'sem_empresa' }
  | {
      estado: 'pronto';
      hoje: string;
      instrumentos_ativos: number;
      total: number;
      imediatas: number;
      proximas: number;
      revisar: number;
      pagina: number;
      paginas: number;
      data: ItemAtencao[];
    };

function Conteudo({
  pagina,
  setPagina,
  compacto,
}: Readonly<{ pagina: number; setPagina: (p: number) => void; compacto: boolean }>) {
  const [resumo, reload] = useResource<Resumo>('/empresa/atencao-contratual?pagina=' + pagina);
  if (resumo.state === 'loading')
    return compacto ? null : <p className="ui-loading">Conferindo instrumentos…</p>;
  if (resumo.state === 'error')
    return (
      <p className="ui-meta" role="status">
        Atenção contratual não disponível.{' '}
        <button type="button" className="ui-btn ui-btn-ghost ui-btn-small" onClick={reload}>
          Tentar novamente
        </button>
      </p>
    );
  if (resumo.data.estado === 'sem_empresa')
    return compacto ? null : (
      <p className="ui-meta">Os alertas exigem vínculo ativo com a empresa da sessão.</p>
    );
  const r = resumo.data;
  if (!r.total)
    return compacto ? null : (
      <Empty>
        {r.instrumentos_ativos
          ? 'Não há sinais de atenção nos registros ativos neste momento.'
          : 'Nenhum instrumento ativo registrado.'}
      </Empty>
    );
  return (
    <section aria-label="Atenção contratual">
      {compacto ? <h3>Atenção contratual</h3> : null}
      <p className="ui-meta">
        {r.total} instrumento(s) com atenção · {r.imediatas} hoje ou anteriores · {r.proximas}{' '}
        próximos · {r.revisar} a revisar
      </p>
      <ul className="op-list">
        {(compacto ? r.data.slice(0, 2) : r.data).map((item) => (
          <li key={item.id}>
            <span style={{ overflowWrap: 'anywhere' }}>
              <strong>
                <Link href={caminhoAtencao(item)}>{ACOES_CONTRATUAIS[item.acao]}</Link>
              </strong>
              <small>
                {TIPOS[item.tipo]} · {item.numero} · {item.objeto}
              </small>
              <small>{fatosAtencao(item).join(' ')}</small>
            </span>
            <Badge tone={item.prioridade === 0 ? 'bad' : item.prioridade === 1 ? 'warn' : 'muted'}>
              {item.prioridade === 0
                ? 'Hoje/ultrapassado'
                : item.prioridade === 1
                  ? 'Próximos 7 dias'
                  : 'Revisar'}
            </Badge>
          </li>
        ))}
      </ul>
      {compacto ? (
        <Link
          className="ui-btn ui-btn-ghost ui-btn-small"
          href="/oportunidades/contratos#atencao-contratual"
        >
          Ver atenção contratual
        </Link>
      ) : (
        <>
          {r.paginas > 1 ? (
            <div className="ui-header-actions">
              <button
                type="button"
                className="ui-btn ui-btn-ghost ui-btn-small"
                disabled={r.pagina <= 1}
                onClick={() => setPagina(r.pagina - 1)}
              >
                Anterior
              </button>
              <span className="ui-meta">
                Página {r.pagina} de {r.paginas}
              </span>
              <button
                type="button"
                className="ui-btn ui-btn-ghost ui-btn-small"
                disabled={r.pagina >= r.paginas}
                onClick={() => setPagina(r.pagina + 1)}
              >
                Próxima
              </button>
            </div>
          ) : null}
          <p className="ui-meta">
            Sinais baseados em datas e situações cadastradas. Não confirmam inadimplência, vigência
            jurídica, pagamento ou formalização.
          </p>
        </>
      )}
    </section>
  );
}

export function AtencaoContratual({ compacto = false }: Readonly<{ compacto?: boolean }>) {
  const [pagina, setPagina] = useState(1);
  const conteudo = (
    <Conteudo key={pagina} pagina={pagina} setPagina={setPagina} compacto={compacto} />
  );
  if (compacto) return conteudo;
  return (
    <div id="atencao-contratual">
      <Panel title="Atenção contratual">{conteudo}</Panel>
    </div>
  );
}
