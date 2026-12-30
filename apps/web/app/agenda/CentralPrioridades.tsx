'use client';

import Link from 'next/link';
import { Alert, Badge, Empty, Kpi, Panel, useResource } from '../components/ui';
import { PRIORITY_LABEL } from '../oportunidades/pipeline-lib';

type Grupo = 'vencidos' | 'proximos' | 'prioritarias';

type Destaque = {
  id: string;
  tipo: 'prazo' | 'tarefa';
  titulo: string;
  vence_em: string | null;
  prioridade: string | null;
  grupo: Grupo;
  oportunidade_id: string | null;
  edital_titulo: string | null;
};

type Resumo = {
  gerado_em: string;
  limite_por_grupo: number;
  totais: Record<Grupo, number> & {
    prazos_abertos: number;
    tarefas_abertas: number;
    tarefas_sem_data: number;
  };
  destaques: Destaque[];
};

const GRUPOS: ReadonlyArray<{ key: Grupo; title: string; tone: 'bad' | 'warn' | 'muted' }> = [
  { key: 'vencidos', title: 'Vencidos', tone: 'bad' },
  { key: 'proximos', title: 'Próximos 7 dias', tone: 'warn' },
  { key: 'prioritarias', title: 'Alta ou urgente fora dos próximos 7 dias', tone: 'muted' },
];

function horarioBrasilia(value: string | null): string {
  if (!value) return 'Sem data definida';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Data não disponível';
  return date.toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  });
}

export function CentralPrioridades({ onVerVencidos }: Readonly<{ onVerVencidos?: () => void }>) {
  const [resumo, reload] = useResource<Resumo>('/agenda/prioridades');
  return (
    <Panel
      title="Central de prioridades"
      actions={
        <div className="ui-header-actions">
          <button type="button" className="ui-btn ui-btn-ghost ui-btn-small" onClick={reload}>
            Atualizar
          </button>
          {onVerVencidos ? (
            <button type="button" className="ui-btn ui-btn-small" onClick={onVerVencidos}>
              Ver vencidos
            </button>
          ) : (
            <Link className="ui-btn ui-btn-small" href="/agenda">
              Abrir agenda
            </Link>
          )}
        </div>
      }
    >
      {resumo.state === 'loading' ? <p className="ui-loading">Carregando prioridades…</p> : null}
      {resumo.state === 'error' ? (
        <Alert kind="info">
          Não foi possível carregar as prioridades. A agenda e as demais funções continuam
          disponíveis.
        </Alert>
      ) : null}
      {resumo.state === 'ready' ? (
        <>
          <p className="ui-meta">
            {resumo.data.totais.prazos_abertos} prazo(s) e {resumo.data.totais.tarefas_abertas}{' '}
            tarefa(s) em aberto no escopo atual. Atualizado em{' '}
            {horarioBrasilia(resumo.data.gerado_em)} (Brasília).
          </p>
          <div className="ui-kpis">
            <Kpi
              label="Vencidos"
              value={resumo.data.totais.vencidos}
              tone={resumo.data.totais.vencidos > 0 ? 'warn' : undefined}
            />
            <Kpi label="Próximos 7 dias" value={resumo.data.totais.proximos} />
            <Kpi
              label="Alta/urgente fora da janela"
              value={resumo.data.totais.prioritarias}
              hint="Inclui tarefas prioritárias sem data."
            />
            <Kpi label="Tarefas sem data" value={resumo.data.totais.tarefas_sem_data} />
          </div>
          {GRUPOS.every(({ key }) => resumo.data.totais[key] === 0) ? (
            <Empty>Não há prazos vencidos, próximos ou tarefas prioritárias no momento.</Empty>
          ) : (
            GRUPOS.filter(({ key }) => resumo.data.totais[key] > 0).map(({ key, title, tone }) => {
              const itens = resumo.data.destaques.filter((item) => item.grupo === key);
              return (
                <details className="op-prioridades-grupo" key={key}>
                  <summary>
                    {title} ({resumo.data.totais[key]})
                  </summary>
                  <ul className="op-list">
                    {itens.map((item) => (
                      <li key={`${item.tipo}:${item.id}`}>
                        <span>
                          <strong>{item.titulo}</strong>
                          <small>
                            {item.tipo === 'prazo' ? 'Prazo' : 'Tarefa'} ·{' '}
                            {horarioBrasilia(item.vence_em)}
                            {item.prioridade
                              ? ` · ${PRIORITY_LABEL[item.prioridade] ?? item.prioridade}`
                              : ''}
                          </small>
                          {item.oportunidade_id ? (
                            <small>
                              <Link href={`/oportunidades/${item.oportunidade_id}`}>
                                {item.edital_titulo ?? 'Abrir oportunidade'}
                              </Link>
                            </small>
                          ) : null}
                        </span>
                        <Badge tone={tone}>
                          {key === 'vencidos'
                            ? 'Vencido'
                            : key === 'proximos'
                              ? 'Próximo'
                              : 'Prioritário'}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                  {resumo.data.totais[key] > itens.length ? (
                    <p className="ui-meta">
                      Mostrando {itens.length} de {resumo.data.totais[key]} registros deste grupo.
                      Consulte a agenda para tratar as demais pendências.
                    </p>
                  ) : null}
                </details>
              );
            })
          )}
        </>
      ) : null}
    </Panel>
  );
}
