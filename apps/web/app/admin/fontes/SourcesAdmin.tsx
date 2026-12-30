'use client';

import { useEffect, useState } from 'react';
import { errorText, send } from '../../../lib/api';
import {
  Alert,
  Badge,
  Kpi,
  type Loaded,
  Panel,
  Resource,
  formatDate,
  formatNumber,
  useResource,
} from '../../components/ui';

type Ingest = {
  checkpoints: { checkpoints: number; atualizados_24h: number; ultima_atualizacao: string | null };
  dead_letters: { total: number; pendentes: number; ultimo_registro: string | null };
};

type AlertStatus = {
  motor_ligado: boolean;
  email_disponivel: boolean;
  execucoes: Array<{
    id: string;
    iniciado_em: string;
    finalizado_em: string | null;
    regras: number;
    criadas: number;
    liberadas: number;
    emails: number;
    erros: number;
  }>;
  entregas_por_status: Array<{ status: string; total: number }>;
};

function AlertEngine() {
  const [status, reload] = useResource<AlertStatus>('/admin/alerts/status');
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function runNow() {
    setBusy(true);
    setMessage(null);
    try {
      const result = await send<{
        skipped: boolean;
        created: number;
        released: number;
        emails: number;
        errors: number;
      }>('POST', '/admin/alerts/run');
      setMessage({
        kind: 'success',
        text: result.skipped
          ? 'Outra verificação já estava em andamento. Tente de novo em instantes.'
          : `Verificação concluída: ${result.created} aviso(s) novo(s), ${result.released} liberado(s), ${result.emails} e-mail(s), ${result.errors} erro(s).`,
      });
      reload();
    } catch (error) {
      setMessage({ kind: 'error', text: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel
      title="Motor de alertas"
      actions={
        <button
          type="button"
          className="ui-btn ui-btn-small"
          disabled={busy}
          onClick={() => void runNow()}
        >
          {busy ? 'Verificando…' : 'Verificar agora'}
        </button>
      }
    >
      {message ? <Alert kind={message.kind}>{message.text}</Alert> : null}
      <Resource value={status}>
        {(data) => (
          <>
            <p>
              Motor{' '}
              <Badge tone={data.motor_ligado ? 'ok' : 'bad'}>
                {data.motor_ligado ? 'Ligado' : 'Desligado'}
              </Badge>{' '}
              E-mail{' '}
              <Badge tone={data.email_disponivel ? 'ok' : 'warn'}>
                {data.email_disponivel ? 'Configurado' : 'Não configurado'}
              </Badge>
            </p>
            <ul className="ui-list">
              {data.entregas_por_status.map((item) => (
                <li key={item.status}>
                  <span>Avisos {item.status}</span>
                  <strong>{formatNumber(item.total)}</strong>
                </li>
              ))}
            </ul>
            {data.execucoes.length === 0 ? (
              <Alert kind="info">Nenhuma verificação registrada ainda.</Alert>
            ) : (
              <ul className="ui-list">
                {data.execucoes.slice(0, 5).map((run) => (
                  <li key={run.id}>
                    <span>{formatDate(run.iniciado_em, true)}</span>
                    <strong>
                      {run.regras} regra(s) · {run.criadas} nova(s) · {run.emails} e-mail(s)
                      {run.erros ? ` · ${run.erros} erro(s)` : ''}
                    </strong>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Resource>
    </Panel>
  );
}

type Coleta = {
  ligada: boolean;
  intervalo_minutos: number;
  rodada_rapida_minutos?: number;
  consultas_paralelas?: number;
  dias_por_rodada: number;
  max_paginas: number;
  fonte: string;
  modalidades: Array<{ codigo: number; nome: string }>;
  catalogo: {
    total: number;
    capturados_24h: number;
    abertos: number;
    ultima_publicacao: string | null;
  };
  cobertura?: { estrategia: string; pendencias: number; dia_mais_antigo: string | null };
  execucoes: Array<{
    id: string;
    origem: string;
    iniciado_em: string;
    finalizado_em: string | null;
    janela_inicio: string;
    janela_fim: string;
    status: 'rodando' | 'ok' | 'parcial' | 'erro';
    paginas: number;
    lidos: number;
    inseridos: number;
    atualizados: number;
    ignorados: number;
    erros: number;
    ultimo_erro: string | null;
  }>;
};

const RUN_TONE = { rodando: 'warn', ok: 'ok', parcial: 'warn', erro: 'bad' } as const;
const RUN_LABEL = {
  rodando: 'Em andamento',
  ok: 'Concluída',
  parcial: 'Parcial',
  erro: 'Com erro',
} as const;

/** Coleta dos editais do governo (PNCP), feita pelo próprio servidor. */
function PncpCollector() {
  const [coleta, reload] = useResource<Coleta>('/admin/coleta/status');
  const [dias, setDias] = useState(3);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const running =
    coleta.state === 'ready' && coleta.data.execucoes.some((run) => run.status === 'rodando');

  // Enquanto uma rodada está em andamento, atualiza o quadro sozinho.
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(reload, 5000);
    return () => clearInterval(timer);
  }, [running, reload]);

  async function runNow() {
    setBusy(true);
    setMessage(null);
    try {
      await send('POST', '/admin/coleta/run', { dias });
      setMessage({
        kind: 'success',
        text: `Coleta iniciada (últimos ${dias} dia(s)). Ela roda em segundo plano; o quadro atualiza sozinho.`,
      });
      reload();
    } catch (error) {
      setMessage({ kind: 'error', text: errorText(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel
      title="Editais do governo (PNCP)"
      actions={
        <span className="ui-header-actions">
          <label className="sr-only" htmlFor="coleta-dias">
            Período a coletar
          </label>
          <select
            id="coleta-dias"
            className="audience-select"
            style={{ width: 'auto' }}
            value={dias}
            onChange={(event) => setDias(Number(event.target.value))}
          >
            {[1, 3, 7, 15, 30].map((value) => (
              <option key={value} value={value}>
                Últimos {value} dia(s)
              </option>
            ))}
          </select>
          <button
            type="button"
            className="ui-btn ui-btn-small"
            disabled={busy || running}
            onClick={() => void runNow()}
          >
            {busy || running ? 'Coletando…' : 'Sincronizar agora'}
          </button>
        </span>
      }
    >
      {message ? <Alert kind={message.kind}>{message.text}</Alert> : null}
      <Resource value={coleta}>
        {(data) => (
          <>
            <div className="ui-kpis">
              <Kpi label="Editais no catálogo" value={formatNumber(data.catalogo.total)} />
              <Kpi
                label="Com proposta aberta"
                value={formatNumber(data.catalogo.abertos)}
                tone={data.catalogo.abertos ? 'ok' : 'warn'}
              />
              <Kpi label="Capturados em 24 h" value={formatNumber(data.catalogo.capturados_24h)} />
              <Kpi
                label="Última publicação lida"
                value={formatDate(data.catalogo.ultima_publicacao)}
              />
            </div>
            <p>
              Coleta automática{' '}
              <Badge tone={data.ligada ? 'ok' : 'bad'}>
                {data.ligada ? 'Ligada' : 'Desligada'}
              </Badge>{' '}
              {data.rodada_rapida_minutos
                ? `com rodada rápida (só hoje) a cada ${data.rodada_rapida_minutos} min e completa `
                : ''}
              a cada {data.intervalo_minutos} min, olhando os últimos {data.dias_por_rodada} dia(s)
              {data.consultas_paralelas
                ? `, ${data.consultas_paralelas} consultas em paralelo`
                : ''}
              . Modalidades: {data.modalidades.map((item) => item.nome).join(', ')}. Fonte:{' '}
              {data.fonte}.
            </p>
            {data.cobertura ? (
              <Alert kind="info">
                {data.cobertura.pendencias > 0
                  ? `${formatNumber(data.cobertura.pendencias)} janela(s) dia/fonte/modalidade aguardando reconciliação${data.cobertura.dia_mais_antigo ? `; mais antiga: ${formatDate(data.cobertura.dia_mais_antigo)}` : ''}. O progresso é preservado entre rodadas.`
                  : 'Nenhuma pendência diária registrada pelo novo coletor. Isso não comprova cobertura histórica fora das janelas consultadas.'}
              </Alert>
            ) : null}
            {data.catalogo.total === 0 && data.execucoes.length === 0 ? (
              <Alert kind="info">
                Nenhuma coleta registrada ainda. A primeira roda cerca de 1 minuto depois de o
                servidor iniciar; se preferir, use “Sincronizar agora”.
              </Alert>
            ) : null}
            {data.execucoes.length ? (
              <ul className="ui-list">
                {data.execucoes.slice(0, 6).map((run) => (
                  <li key={run.id}>
                    <span>
                      {formatDate(run.iniciado_em, true)} ·{' '}
                      {run.origem === 'manual'
                        ? 'manual'
                        : run.origem === 'acesso'
                          ? 'ao acessar'
                          : 'agendada'}
                      <small>
                        {run.lidos} lido(s) · {run.inseridos} novo(s) · {run.atualizados}{' '}
                        atualizado(s)
                        {run.erros ? ` · ${run.erros} erro(s)` : ''}
                        {run.ultimo_erro ? ` — ${run.ultimo_erro}` : ''}
                      </small>
                    </span>
                    <Badge tone={RUN_TONE[run.status]}>{RUN_LABEL[run.status]}</Badge>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        )}
      </Resource>
    </Panel>
  );
}

type Teste = {
  id: string;
  nome: string;
  estado: 'ok' | 'falha' | 'nao_configurado' | 'sem_dados' | 'parcial';
  detalhe: string;
  ms: number;
};

const TESTE_ESTADO = {
  ok: { label: 'Funcionando', tone: 'ok' },
  falha: { label: 'Falhou', tone: 'bad' },
  nao_configurado: { label: 'Não configurado', tone: 'warn' },
  sem_dados: { label: 'Sem dados', tone: 'warn' },
  parcial: { label: 'Parcial', tone: 'warn' },
} as const;

/** Testa de verdade cada fonte externa (só leitura): serve para conferir a produção. */
function IntegrationTests() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ testado_em: string; testes: Teste[] } | null>(null);
  const [catmat, setCatmat] = useState('460789');
  const catmatValido = /^\d{4,9}$/.test(catmat);

  async function run() {
    setBusy(true);
    setError('');
    try {
      setResult(await send('POST', '/admin/integracoes/testar', { catmat }));
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel
      title="Testar integrações"
      actions={
        <button
          type="button"
          className="ui-btn ui-btn-small"
          disabled={busy || !catmatValido}
          onClick={() => void run()}
        >
          {busy ? 'Testando…' : 'Testar agora'}
        </button>
      }
    >
      <label htmlFor="diagnostico-catmat">CATMAT para testar preços (4 a 9 dígitos)</label>
      <input
        id="diagnostico-catmat"
        className="ui-input"
        inputMode="numeric"
        maxLength={9}
        value={catmat}
        onChange={(event) => setCatmat(event.target.value.replace(/\D/g, ''))}
      />
      {error ? <Alert kind="error">{error}</Alert> : null}
      {result ? (
        <>
          <ul className="plan-list diag-list">
            {result.testes.map((test) => {
              const state = TESTE_ESTADO[test.estado];
              return (
                <li key={test.id}>
                  <strong>{test.nome}</strong> <Badge tone={state.tone}>{state.label}</Badge>
                  <small>
                    {test.detalhe} ({test.ms} ms)
                  </small>
                </li>
              );
            })}
          </ul>
          <p className="plan-note">Testado em {formatDate(result.testado_em, true)}.</p>
        </>
      ) : (
        <p className="plan-note">Clique em “Testar agora” para ver o resultado.</p>
      )}
    </Panel>
  );
}

export function SourcesAdmin() {
  const [ingest] = useResource<Ingest>('/operations/ingest');
  return (
    <>
      <IntegrationTests />
      <PncpCollector />
      <LegacyIngest ingest={ingest} />
      <AlertEngine />
    </>
  );
}

function LegacyIngest({ ingest }: Readonly<{ ingest: Loaded<Ingest> }>) {
  return (
    <Resource value={ingest}>
      {(data) => (
        <>
          <div className="ui-kpis">
            <Kpi label="Fontes acompanhadas" value={formatNumber(data.checkpoints.checkpoints)} />
            <Kpi
              label="Atualizadas em 24 h"
              value={formatNumber(data.checkpoints.atualizados_24h)}
              tone={data.checkpoints.atualizados_24h ? 'ok' : 'warn'}
            />
            <Kpi
              label="Falhas pendentes"
              value={formatNumber(data.dead_letters.pendentes)}
              hint={`${data.dead_letters.total} registradas no total`}
              tone={data.dead_letters.pendentes ? 'warn' : 'ok'}
            />
          </div>
          <Panel title="Serviço de coleta externo (opcional)">
            <ul className="ui-list">
              <li>
                <span>Última atualização de fonte</span>
                <strong>{formatDate(data.checkpoints.ultima_atualizacao, true)}</strong>
              </li>
              <li>
                <span>Último registro de falha</span>
                <strong>{formatDate(data.dead_letters.ultimo_registro, true)}</strong>
              </li>
            </ul>
            {data.checkpoints.checkpoints === 0 ? (
              <Alert kind="info">
                Nenhuma coleta registrada ainda. Confira se o serviço de coleta está ligado.
              </Alert>
            ) : null}
          </Panel>
        </>
      )}
    </Resource>
  );
}
