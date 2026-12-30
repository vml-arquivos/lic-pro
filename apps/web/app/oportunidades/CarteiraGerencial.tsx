'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Alert, Badge, Empty, Kpi, Panel, formatDate, useResource } from '../components/ui';
import { DECISION_LABEL, STATUS_LABEL, STATUS_ORDER } from './pipeline-lib';
import {
  carteiraValida,
  caminhoCarteira,
  FILTRO_INICIAL,
  taxaResultados,
  type Carteira,
  type FiltroCarteira,
} from './carteira-lib';

export function CarteiraGerencial({ revisao }: Readonly<{ revisao: number }>) {
  const [aberta, setAberta] = useState(false);
  const [filtro, setFiltro] = useState<FiltroCarteira>(FILTRO_INICIAL);
  const [atualizacao, setAtualizacao] = useState(0);
  const path = caminhoCarteira(filtro);
  return (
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
                Etapa
                <select
                  value={filtro.status}
                  onChange={(e) => setFiltro((v) => ({ ...v, status: e.target.value, pagina: 1 }))}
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
                  onChange={(e) => setFiltro((v) => ({ ...v, decisao: e.target.value, pagina: 1 }))}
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
              onPagina={(pagina) => setFiltro((v) => ({ ...v, pagina }))}
              onEtapa={(status) => setFiltro({ status, decisao: '', pagina: 1 })}
            />
          </>
        ) : null}
      </div>
    </Panel>
  );
}

function CarteiraDados({
  filtro,
  onPagina,
  onEtapa,
}: Readonly<{
  filtro: FiltroCarteira;
  onPagina: (pagina: number) => void;
  onEtapa: (status: string) => void;
}>) {
  const [value] = useResource<Carteira>(caminhoCarteira(filtro));
  if (value.state === 'loading')
    return (
      <p className="ui-loading" role="status">
        Carregando carteira…
      </p>
    );
  if (value.state === 'error' || !carteiraValida(value.data, filtro)) {
    return (
      <Alert kind="info">
        Não foi possível carregar a carteira gerencial. O quadro e as demais funções continuam
        disponíveis.
      </Alert>
    );
  }
  const { totais: t, filtro: f, etapas, data, gerado_em } = value.data;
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
      <p className="ui-meta" role="status">
        {f.total} oportunidade(s) no filtro · Página {f.pagina} de {f.paginas}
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
