'use client';

import Link from 'next/link';
import { useState } from 'react';
import { reais } from '../../lib/money';
import { Badge, formatDate, Resource, useResource } from '../components/ui';
import './monitor-alteracoes.css';

type Mudanca = {
  campo: string;
  rotulo: string;
  antes: string | number | null;
  depois: string | number | null;
};
type Evento = {
  evento_id: string;
  oportunidade_id: string;
  edital_id: string;
  titulo: string;
  fonte: string | null;
  registrado_em: string;
  ocorrido_em: string | null;
  campos: Mudanca[];
  prioridade: 'prazo_situacao' | 'revisar' | 'nao_classificada';
};
type Resposta = { data: Evento[]; dias: number; limitado: boolean };

function valor(campo: string, v: Mudanca['antes']) {
  if (v === null) return 'Não informado';
  if (campo.startsWith('data_')) return formatDate(String(v), true);
  if (campo.startsWith('valor_')) return reais(v);
  return String(v);
}

function Eventos({ dias }: Readonly<{ dias: number }>) {
  const [result, reload] = useResource<Resposta>(`/opportunities/alteracoes?dias=${dias}`);
  const [criticos, setCriticos] = useState(false);
  return (
    <>
      <div className="monitor-toolbar">
        <label>
          <input
            type="checkbox"
            checked={criticos}
            onChange={(e) => setCriticos(e.target.checked)}
          />{' '}
          Somente prazo ou situação
        </label>
        <button type="button" className="ui-btn ui-btn-ghost ui-btn-small" onClick={reload}>
          Atualizar
        </button>
      </div>
      <Resource value={result}>
        {({ data, limitado }) => {
          const visiveis = criticos ? data.filter((e) => e.prioridade === 'prazo_situacao') : data;
          return (
            <>
              <p>
                {data.length}
                {limitado ? '+' : ''} alterações registradas ·{' '}
                {data.filter((e) => e.prioridade === 'prazo_situacao').length} em prazos ou
                situação.
              </p>
              {limitado && (
                <p>
                  Exibindo até 100 registros recentes. Reduza o período para refinar a consulta.
                </p>
              )}
              {!visiveis.length && (
                <p>
                  Nenhuma alteração registrada no período e filtro selecionados. Isso não confirma a
                  ausência de retificações.
                </p>
              )}
              <div className="monitor-lista">
                {visiveis.map((evento) => (
                  <article
                    key={evento.evento_id + ':' + evento.oportunidade_id}
                    className="monitor-evento"
                  >
                    <div className="monitor-toolbar">
                      <Badge tone={evento.prioridade === 'prazo_situacao' ? 'warn' : 'neutral'}>
                        {evento.prioridade === 'prazo_situacao'
                          ? 'Prazo ou situação'
                          : evento.prioridade === 'revisar'
                            ? 'Revisar'
                            : 'Não classificada'}
                      </Badge>
                      <small>
                        Registrada: {formatDate(evento.registrado_em, true)}
                        {evento.fonte ? ' · ' + evento.fonte : ''}
                      </small>
                    </div>
                    <strong>{evento.titulo}</strong>
                    {evento.campos.length ? (
                      <dl>
                        {evento.campos.map((m) => (
                          <div key={m.campo}>
                            <dt>{m.rotulo}</dt>
                            <dd>
                              <span>Antes: {valor(m.campo, m.antes)}</span>
                              <span>Depois: {valor(m.campo, m.depois)}</span>
                            </dd>
                          </div>
                        ))}
                      </dl>
                    ) : (
                      <p>Veja o histórico para conferir o registro.</p>
                    )}
                    <div className="monitor-toolbar">
                      <Link
                        className="ui-btn ui-btn-ghost ui-btn-small"
                        href={`/radar/${evento.edital_id}#historico`}
                      >
                        Conferir edital
                      </Link>
                      <Link
                        className="ui-btn ui-btn-ghost ui-btn-small"
                        href={`/oportunidades/${evento.oportunidade_id}`}
                      >
                        Abrir oportunidade
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            </>
          );
        }}
      </Resource>
    </>
  );
}

export function MonitorAlteracoes() {
  const [aberto, setAberto] = useState(false);
  const [dias, setDias] = useState(30);
  return (
    <section className="ui-panel monitor-alteracoes">
      <div className="monitor-toolbar">
        <h2>Monitor de alterações</h2>
        <button
          type="button"
          className="ui-btn ui-btn-ghost ui-btn-small"
          aria-expanded={aberto}
          onClick={() => setAberto(!aberto)}
        >
          {aberto ? 'Recolher monitor' : 'Ver alterações'}
        </button>
      </div>
      <p>
        Confira mudanças registradas após salvar oportunidades ativas. Os prazos na agenda não são
        alterados automaticamente.
      </p>
      {aberto && (
        <>
          <label>
            Período{' '}
            <select value={dias} onChange={(e) => setDias(Number(e.target.value))}>
              <option value={7}>7 dias</option>
              <option value={30}>30 dias</option>
              <option value={90}>90 dias</option>
            </select>
          </label>
          <Eventos key={dias} dias={dias} />
          <small>
            Baseado no histórico coletado pelo sistema; consulte sempre o portal oficial. Não é
            monitoramento em tempo real nem confirmação de retificação.
          </small>
        </>
      )}
    </section>
  );
}
