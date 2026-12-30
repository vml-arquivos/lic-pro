'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Alert, Badge, Empty, Kpi, Panel, formatDate, useResource } from '../components/ui';
import { DECISION_LABEL, STATUS_LABEL, STATUS_ORDER } from './pipeline-lib';
import {
  carteiraValida,
  FILTRO_INICIAL,
  taxaResultados,
  type Carteira,
  type FiltroCarteira,
} from './carteira-lib';
import {
  DIMENSOES,
  caminhoEstrategia,
  carteiraEstrategicaValida,
  estrategiaInicial,
  type Estrategia,
  type FiltroEstrategia,
  type RespostaCarteira,
} from './carteira-estrategia-lib';
import { GruposEstrategicos } from './GruposEstrategicos';

export function CarteiraGerencial({
  revisao,
  iniciarEstrategia = false,
}: Readonly<{ revisao: number; iniciarEstrategia?: boolean }>) {
  const [aberta, setAberta] = useState(iniciarEstrategia);
  const [estrategia, setEstrategia] = useState<FiltroEstrategia | null>(
    iniciarEstrategia ? estrategiaInicial('uf') : null,
  );
  const [filtro, setFiltro] = useState<FiltroCarteira>(FILTRO_INICIAL);
  const [atualizacao, setAtualizacao] = useState(0);
  const path = caminhoEstrategia(filtro, estrategia);
  function limparEstrategia() {
    setEstrategia(null);
    setFiltro((v) => ({ ...v, pagina: 1 }));
  }
  return (
    <div id="carteira-gerencial">
      <Panel
        title="Carteira gerencial"
        actions={
          <button
            type="button"
            className="ui-btn ui-btn-small"
            aria-expanded={aberta}
            aria-controls="carteira-gerencial-dados"
            onClick={() => setAberta((v) => !v)}
          >
            {aberta ? 'Recolher' : 'Ver carteira completa'}
          </button>
        }
      >
        <div id="carteira-gerencial-dados" hidden={!aberta}>
          {aberta ? (
            <>
              <p className="ui-meta">
                Indicadores de toda a carteira no escopo atual e consulta paginada, inclusive das
                oportunidades que não aparecem no quadro.
              </p>
              <div className="op-toolbar">
                <label>
                  Visão da carteira
                  <select
                    value={estrategia?.dimensao ?? ''}
                    onChange={(e) => {
                      const dimensao = DIMENSOES.find((d) => d.id === e.target.value)?.id;
                      setEstrategia(dimensao ? estrategiaInicial(dimensao) : null);
                      setFiltro((v) => ({ ...v, pagina: 1 }));
                    }}
                  >
                    <option value="">Geral</option>
                    {DIMENSOES.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.rotulo}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Etapa
                  <select
                    value={filtro.status}
                    onChange={(e) =>
                      setFiltro((v) => ({ ...v, status: e.target.value, pagina: 1 }))
                    }
                  >
                    <option value="">Todas as etapas</option>
                    {STATUS_ORDER.map((status) => (
                      <option value={status} key={status}>
                        {STATUS_LABEL[status]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Decisão
                  <select
                    value={filtro.decisao}
                    onChange={(e) =>
                      setFiltro((v) => ({ ...v, decisao: e.target.value, pagina: 1 }))
                    }
                  >
                    <option value="">Todas as decisões</option>
                    <option value="participar">Participar</option>
                    <option value="nao_participar">Não participar</option>
                    <option value="sem_decisao">Sem decisão registrada</option>
                  </select>
                </label>
                <button
                  type="button"
                  className="ui-btn ui-btn-ghost ui-btn-small"
                  onClick={() => setAtualizacao((v) => v + 1)}
                >
                  Atualizar
                </button>
              </div>
              {/* Nova chave descarta a resposta anterior, inclusive após alteração no quadro. */}
              <CarteiraDados
                key={`${path}:${revisao}:${atualizacao}`}
                filtro={filtro}
                estrategia={estrategia}
                onLimparEstrategia={limparEstrategia}
                onGrupo={(grupo) => {
                  setEstrategia((v) => (v ? { ...v, grupo } : v));
                  setFiltro((v) => ({ ...v, pagina: 1 }));
                }}
                onPaginaGrupos={(paginaGrupos) =>
                  setEstrategia((v) => (v ? { ...v, paginaGrupos } : v))
                }
                onPagina={(pagina) => setFiltro((v) => ({ ...v, pagina }))}
                onEtapa={(status) => setFiltro({ status, decisao: '', pagina: 1 })}
              />
            </>
          ) : null}
        </div>
      </Panel>
    </div>
  );
}

function CarteiraDados({
  filtro,
  estrategia,
  onLimparEstrategia,
  onGrupo,
  onPaginaGrupos,
  onPagina,
  onEtapa,
}: Readonly<{
  filtro: FiltroCarteira;
  estrategia: FiltroEstrategia | null;
  onLimparEstrategia: () => void;
  onGrupo: (grupo: string) => void;
  onPaginaGrupos: (pagina: number) => void;
  onPagina: (pagina: number) => void;
  onEtapa: (status: string) => void;
}>) {
  const [value] = useResource<RespostaCarteira>(caminhoEstrategia(filtro, estrategia));
  if (value.state === 'loading')
    return (
      <p className="ui-loading" role="status">
        Carregando carteira…
      </p>
    );
  const indisponivel = (
    <>
      <Alert kind="info">
        {estrategia
          ? 'Não foi possível carregar a visão estratégica. O quadro e a visão geral continuam disponíveis.'
          : 'Não foi possível carregar a carteira gerencial. O quadro e as demais funções continuam disponíveis.'}
      </Alert>
      {estrategia ? (
        <button
          type="button"
          className="ui-btn ui-btn-ghost ui-btn-small"
          onClick={onLimparEstrategia}
        >
          Voltar à visão geral
        </button>
      ) : null}
    </>
  );
  if (value.state === 'error' || !value.data || typeof value.data !== 'object') return indisponivel;

  let carteira: Carteira;
  let grupos: Estrategia | null = null;
  if (estrategia) {
    if ('estado' in value.data && value.data.estado === 'sem_empresa')
      return (
        <>
          <Alert kind="info">A visão estratégica exige uma empresa vinculada à sua sessão.</Alert>
          <button
            type="button"
            className="ui-btn ui-btn-ghost ui-btn-small"
            onClick={onLimparEstrategia}
          >
            Voltar à visão geral
          </button>
        </>
      );
    if (!carteiraEstrategicaValida(value.data, filtro, estrategia)) return indisponivel;
    carteira = value.data;
    grupos = value.data.estrategia;
  } else {
    if (!('totais' in value.data) || !carteiraValida(value.data, filtro)) return indisponivel;
    carteira = value.data;
  }
  const { totais: t, filtro: f, etapas, data, gerado_em } = carteira;
  const taxa = taxaResultados(t.ganhas, t.perdidas);
  return (
    <>
      <p className="ui-meta">
        Indicadores gerais (independentes dos filtros) · {formatDate(gerado_em, true)}
      </p>
      <div className="ui-kpis">
        <Kpi label="Oportunidades salvas" value={t.total} />
        <Kpi
          label="Etapas não finais"
          value={t.etapas_nao_finais}
          hint="Inclui registros decididos e propostas."
        />
        <Kpi label="Propostas enviadas (etapa atual)" value={t.propostas} />
        <Kpi label="Ganhas" value={t.ganhas} tone="ok" />
        <Kpi label="Perdidas" value={t.perdidas} />
        <Kpi label="Arquivadas" value={t.arquivadas} />
        <Kpi
          label="Taxa de vitória registrada"
          value={
            taxa === null ? '—' : taxa.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'
          }
          hint={
            taxa === null
              ? 'Nenhuma ganha ou perdida registrada.'
              : `${t.ganhas} de ${t.ganhas + t.perdidas} resultados (ganhas + perdidas).`
          }
        />
        <Kpi label="Sem decisão registrada" value={t.sem_decisao} />
      </div>
      <p className="ui-meta">
        Decisões registradas: {t.participar} participar · {t.nao_participar} não participar. A taxa
        reflete os resultados registrados no pipeline, não contratos formalizados nem previsão de
        receita.
      </p>
      {grupos ? (
        <GruposEstrategicos estrategia={grupos} onGrupo={onGrupo} onPagina={onPaginaGrupos} />
      ) : null}
      <div className="ui-table-actions">
        {STATUS_ORDER.map((status) => (
          <button
            type="button"
            key={status}
            className="ui-btn ui-btn-ghost ui-btn-small"
            aria-pressed={f.status === status && !f.decisao}
            onClick={() => onEtapa(status)}
          >
            {STATUS_LABEL[status]} ({etapas[status] ?? 0})
          </button>
        ))}
      </div>
      <p id="carteira-registros" className="ui-meta" role="status">
        {f.total} oportunidade(s) no filtro
        {grupos?.grupo ? ' · Grupo: ' + (grupos.rotulo_grupo ?? 'Sem registros') : ''} · Página{' '}
        {f.pagina} de {f.paginas}
      </p>
      {data.length === 0 ? (
        <Empty>Nenhuma oportunidade neste filtro.</Empty>
      ) : (
        <div className="ui-table-wrap">
          <table className="ui-table" aria-label="Carteira de oportunidades">
            <thead>
              <tr>
                <th scope="col">Edital</th>
                <th scope="col">Etapa</th>
                <th scope="col">Decisão</th>
                <th scope="col">Atualização</th>
              </tr>
            </thead>
            <tbody>
              {data.map((item) => (
                <tr key={item.id}>
                  <td>
                    <Link href={`/oportunidades/${item.id}`}>{item.titulo}</Link>
                    <small>{[item.orgao, item.uf].filter(Boolean).join(' · ')}</small>
                  </td>
                  <td>
                    <Badge tone={item.status === 'ganha' ? 'ok' : 'muted'}>
                      {STATUS_LABEL[item.status] ?? item.status}
                    </Badge>
                  </td>
                  <td>{item.decisao ? DECISION_LABEL[item.decisao] : 'Sem decisão'}</td>
                  <td>{formatDate(item.updated_at, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="ui-table-actions">
        <button
          type="button"
          className="ui-btn ui-btn-ghost ui-btn-small"
          disabled={f.pagina <= 1}
          onClick={() => onPagina(f.pagina - 1)}
        >
          Anterior
        </button>
        <button
          type="button"
          className="ui-btn ui-btn-ghost ui-btn-small"
          disabled={f.pagina >= f.paginas}
          onClick={() => onPagina(f.pagina + 1)}
        >
          Próxima
        </button>
      </div>
    </>
  );
}
