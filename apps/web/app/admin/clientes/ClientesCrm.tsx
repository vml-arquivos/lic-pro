'use client';

import { useState } from 'react';
import {
  ETAPAS_CLIENTE,
  MATURIDADE_LABEL,
  QUESTIONARIO_EMPRESA,
  type EtapaCliente,
} from '@licitecomigo/shared';
import { errorText, send } from '../../../lib/api';
import { Alert, Badge, Empty, Panel, Resource, formatDate, useResource } from '../../components/ui';

type Cliente = {
  tenant_id: string;
  nome: string;
  created_at: string;
  responsavel_nome: string | null;
  email: string | null;
  razao_social: string | null;
  cnpj: string | null;
  ultimo_acesso: string | null;
  buscas_ativas: number;
  oportunidades: number;
  plano: string | null;
  assinatura_status: string | null;
  teste_fim_em: string | null;
  maturidade: 'iniciante' | 'intermediario' | 'avancado' | null;
  pontuacao: number | null;
  plano_sugerido: string | null;
  respostas: Record<string, string> | null;
  crm_responsavel_id: string | null;
  crm_responsavel_nome: string | null;
  etapa_manual: EtapaCliente | null;
  etapa_automatica: EtapaCliente;
  etapa: EtapaCliente;
  proxima_acao: string | null;
  proxima_acao_em: string | null;
  notas: number;
  ultima_nota_em: string | null;
};

type Nota = {
  id: string;
  tipo: string;
  texto: string;
  autor_nome: string | null;
  created_at: string;
};
type Membro = { id: string; nome: string; ativo: boolean };

const TIPO_NOTA: Record<string, string> = {
  nota: 'Anotação',
  ligacao: 'Ligação',
  whatsapp: 'WhatsApp',
  email: 'E-mail',
  reuniao: 'Reunião',
};

const STATUS_LABEL: Record<string, { texto: string; tom: string }> = {
  trial: { texto: 'Em teste', tom: 'warn' },
  ativa: { texto: 'Ativa', tom: 'ok' },
  past_due: { texto: 'Em atraso', tom: 'bad' },
  cancelada: { texto: 'Cancelada', tom: 'muted' },
  expirada: { texto: 'Teste encerrado', tom: 'muted' },
};

const PLANO_LABEL: Record<string, string> = {
  'empresa-essencial': 'Essencial',
  'empresa-profissional': 'Profissional',
  'empresa-equipe': 'Empresa',
};

const etapaLabel = (id: string) => ETAPAS_CLIENTE.find((e) => e.id === id)?.rotulo ?? id;

function diasAte(data: string | null): number | null {
  if (!data) return null;
  return Math.ceil((new Date(data).getTime() - Date.now()) / 86_400_000);
}

function hoje(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}

function Ficha({
  cliente,
  equipe,
  onSaved,
  onClose,
}: Readonly<{
  cliente: Cliente;
  equipe: Membro[];
  onSaved: () => void;
  onClose: () => void;
}>) {
  const [notas, reloadNotas] = useResource<{ data: Nota[] }>(
    `/platform/crm/${cliente.tenant_id}/notas`,
  );
  const [responsavel, setResponsavel] = useState(cliente.crm_responsavel_id ?? '');
  const [etapa, setEtapa] = useState<string>(cliente.etapa_manual ?? '');
  const [acao, setAcao] = useState(cliente.proxima_acao ?? '');
  const [acaoEm, setAcaoEm] = useState(cliente.proxima_acao_em?.slice(0, 10) ?? '');
  const [tipo, setTipo] = useState('nota');
  const [texto, setTexto] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  async function salvar() {
    setBusy('salvar');
    setMessage(null);
    try {
      await send('PATCH', `/platform/crm/${cliente.tenant_id}`, {
        responsavel_id: responsavel || null,
        etapa_manual: etapa || null,
        proxima_acao: acao.trim() || null,
        proxima_acao_em: acaoEm || null,
      });
      setMessage({ kind: 'success', text: 'Acompanhamento salvo.' });
      onSaved();
    } catch (cause) {
      setMessage({ kind: 'error', text: errorText(cause) });
    } finally {
      setBusy('');
    }
  }

  async function anotar() {
    if (!texto.trim()) return;
    setBusy('nota');
    setMessage(null);
    try {
      await send('POST', `/platform/crm/${cliente.tenant_id}/notas`, { tipo, texto: texto.trim() });
      setTexto('');
      reloadNotas();
      onSaved();
    } catch (cause) {
      setMessage({ kind: 'error', text: errorText(cause) });
    } finally {
      setBusy('');
    }
  }

  const status = cliente.assinatura_status ? STATUS_LABEL[cliente.assinatura_status] : null;
  const respostas = cliente.respostas ?? {};

  return (
    <Panel
      title={cliente.razao_social ?? cliente.nome}
      meta={[cliente.responsavel_nome, cliente.email, cliente.cnpj].filter(Boolean).join(' · ')}
      actions={
        <button type="button" className="ui-btn ui-btn-ghost ui-btn-small" onClick={onClose}>
          Fechar
        </button>
      }
    >
      {message ? <Alert kind={message.kind}>{message.text}</Alert> : null}
      <div className="crm-ficha">
        <section>
          <h3 className="perfil-sub">Situação</h3>
          <ul className="crm-dados">
            <li>
              Etapa: <strong>{etapaLabel(cliente.etapa)}</strong>
              {cliente.etapa_manual ? ' (definida pela equipe)' : ' (automática)'}
            </li>
            <li>
              Plano: {cliente.plano ?? 'nenhum'}{' '}
              {status ? <Badge tone={status.tom}>{status.texto}</Badge> : null}
            </li>
            {cliente.assinatura_status === 'trial' && cliente.teste_fim_em ? (
              <li>Teste termina em {formatDate(cliente.teste_fim_em)}</li>
            ) : null}
            <li>Último acesso: {formatDate(cliente.ultimo_acesso, true)}</li>
            <li>
              Uso: {cliente.buscas_ativas} busca(s) ativa(s) · {cliente.oportunidades}{' '}
              oportunidade(s)
            </li>
            <li>Cliente desde {formatDate(cliente.created_at)}</li>
          </ul>
          <h3 className="perfil-sub">Perfil (questionário)</h3>
          {cliente.maturidade ? (
            <>
              <p>
                Maturidade <strong>{MATURIDADE_LABEL[cliente.maturidade]}</strong> (
                {cliente.pontuacao}/100) · plano indicado{' '}
                <strong>
                  {PLANO_LABEL[cliente.plano_sugerido ?? ''] ?? cliente.plano_sugerido ?? '—'}
                </strong>
              </p>
              <ul className="crm-dados">
                {QUESTIONARIO_EMPRESA.filter((q) => respostas[q.id]).map((q) => (
                  <li key={q.id}>
                    {q.pergunta}{' '}
                    <strong>
                      {q.opcoes.find((o) => o.valor === respostas[q.id])?.rotulo ?? respostas[q.id]}
                    </strong>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="plan-note">A empresa ainda não respondeu o questionário.</p>
          )}
        </section>

        <section>
          <h3 className="perfil-sub">Acompanhamento</h3>
          <div className="ui-form">
            <label>
              Responsável na equipe
              <select value={responsavel} onChange={(e) => setResponsavel(e.target.value)}>
                <option value="">Sem responsável</option>
                {equipe
                  .filter((m) => m.ativo || m.id === responsavel)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nome}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Etapa
              <select value={etapa} onChange={(e) => setEtapa(e.target.value)}>
                <option value="">Automática ({etapaLabel(cliente.etapa_automatica)})</option>
                {ETAPAS_CLIENTE.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.rotulo}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Próxima ação
              <input
                value={acao}
                maxLength={300}
                placeholder="Ligar para apresentar o plano Profissional"
                onChange={(e) => setAcao(e.target.value)}
              />
            </label>
            <label>
              Data da próxima ação
              <input type="date" value={acaoEm} onChange={(e) => setAcaoEm(e.target.value)} />
            </label>
            <div className="ui-form-actions">
              <button
                type="button"
                className="ui-btn"
                disabled={busy !== ''}
                onClick={() => void salvar()}
              >
                {busy === 'salvar' ? 'Salvando…' : 'Salvar acompanhamento'}
              </button>
            </div>
          </div>

          <h3 className="perfil-sub">Histórico de contatos</h3>
          <div className="ui-form">
            <label>
              Tipo
              <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
                {Object.entries(TIPO_NOTA).map(([valor, rotulo]) => (
                  <option key={valor} value={valor}>
                    {rotulo}
                  </option>
                ))}
              </select>
            </label>
            <label>
              O que aconteceu
              <textarea
                rows={3}
                maxLength={2000}
                value={texto}
                placeholder="Conversamos sobre o teste; pediu proposta para 3 usuários."
                onChange={(e) => setTexto(e.target.value)}
              />
            </label>
            <div className="ui-form-actions">
              <button
                type="button"
                className="ui-btn ui-btn-ghost"
                disabled={busy !== '' || !texto.trim()}
                onClick={() => void anotar()}
              >
                {busy === 'nota' ? 'Registrando…' : 'Registrar contato'}
              </button>
            </div>
          </div>
          <Resource value={notas}>
            {(lista) =>
              lista.data.length ? (
                <ul className="crm-notas">
                  {lista.data.map((n) => (
                    <li key={n.id}>
                      <span className="crm-nota-meta">
                        {TIPO_NOTA[n.tipo] ?? n.tipo} · {formatDate(n.created_at, true)}
                        {n.autor_nome ? ` · ${n.autor_nome}` : ''}
                      </span>
                      <p>{n.texto}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>Nenhum contato registrado.</Empty>
              )
            }
          </Resource>
        </section>
      </div>
    </Panel>
  );
}

export function ClientesCrm() {
  const [lista, reload] = useResource<{ data: Cliente[] }>('/platform/crm');
  const [time] = useResource<{ data: Membro[] }>('/platform/team');
  const equipe = time.state === 'ready' ? time.data.data : [];
  const [aberto, setAberto] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<'todos' | 'acao_hoje' | 'sem_responsavel'>('todos');

  return (
    <Resource value={lista}>
      {(info) => {
        const termo = busca.trim().toLowerCase();
        const visiveis = info.data.filter((c) => {
          if (
            termo &&
            ![c.nome, c.razao_social, c.email, c.cnpj, c.responsavel_nome]
              .filter(Boolean)
              .some((v) => String(v).toLowerCase().includes(termo))
          )
            return false;
          if (filtro === 'sem_responsavel') return !c.crm_responsavel_id;
          if (filtro === 'acao_hoje')
            return Boolean(c.proxima_acao_em && c.proxima_acao_em.slice(0, 10) <= hoje());
          return true;
        });
        const porEtapa = (id: string) => visiveis.filter((c) => c.etapa === id);
        const selecionado = info.data.find((c) => c.tenant_id === aberto) ?? null;
        const testeAcabando = info.data.filter((c) => {
          const d = diasAte(c.teste_fim_em);
          return c.assinatura_status === 'trial' && d !== null && d >= 0 && d <= 2;
        }).length;
        const emRisco = info.data.filter((c) => c.etapa === 'em_risco').length;
        const acoesVencidas = info.data.filter(
          (c) => c.proxima_acao_em && c.proxima_acao_em.slice(0, 10) <= hoje(),
        ).length;
        return (
          <>
            <section className="ui-kpis" aria-label="Resumo da esteira">
              <article className="ui-kpi">
                <span>Clientes</span>
                <strong>{info.data.length}</strong>
              </article>
              <article className="ui-kpi">
                <span>Em teste grátis</span>
                <strong>{info.data.filter((c) => c.assinatura_status === 'trial').length}</strong>
                <small>{testeAcabando} termina(m) em até 2 dias</small>
              </article>
              <article className={`ui-kpi ${emRisco ? 'ui-kpi-warn' : ''}`}>
                <span>Em risco</span>
                <strong>{emRisco}</strong>
                <small>atraso ou sem acesso há 14 dias</small>
              </article>
              <article className={`ui-kpi ${acoesVencidas ? 'ui-kpi-warn' : ''}`}>
                <span>Ações para hoje</span>
                <strong>{acoesVencidas}</strong>
              </article>
            </section>

            {selecionado ? (
              <Ficha
                key={selecionado.tenant_id}
                cliente={selecionado}
                equipe={equipe}
                onSaved={reload}
                onClose={() => setAberto(null)}
              />
            ) : null}

            <div className="crm-filtros">
              <input
                type="search"
                placeholder="Buscar por empresa, e-mail, CNPJ ou responsável"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                aria-label="Buscar cliente"
              />
              <select
                value={filtro}
                onChange={(e) => setFiltro(e.target.value as typeof filtro)}
                aria-label="Filtrar"
              >
                <option value="todos">Todos</option>
                <option value="acao_hoje">Com ação para hoje</option>
                <option value="sem_responsavel">Sem responsável</option>
              </select>
            </div>

            {info.data.length === 0 ? (
              <Empty>Nenhuma empresa cliente ainda.</Empty>
            ) : (
              <div className="crm-quadro" role="list" aria-label="Esteira de clientes">
                {ETAPAS_CLIENTE.map((etapa) => {
                  const itens = porEtapa(etapa.id);
                  return (
                    <section className="crm-coluna" key={etapa.id} role="listitem">
                      <header>
                        <h3>{etapa.rotulo}</h3>
                        <span className="crm-contagem">{itens.length}</span>
                      </header>
                      {itens.map((c) => {
                        const status = c.assinatura_status
                          ? STATUS_LABEL[c.assinatura_status]
                          : null;
                        const atrasada =
                          c.proxima_acao_em && c.proxima_acao_em.slice(0, 10) <= hoje();
                        return (
                          <button
                            type="button"
                            key={c.tenant_id}
                            className={`crm-card ${aberto === c.tenant_id ? 'crm-card-on' : ''}`}
                            onClick={() => {
                              setAberto(c.tenant_id);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                          >
                            <strong>{c.razao_social ?? c.nome}</strong>
                            <span className="crm-card-linha">
                              {c.plano ?? 'Sem plano'}
                              {status ? ` · ${status.texto}` : ''}
                            </span>
                            {c.maturidade ? (
                              <span className="crm-card-linha">
                                Perfil {MATURIDADE_LABEL[c.maturidade].toLowerCase()}
                              </span>
                            ) : null}
                            <span className="crm-card-linha">
                              Acesso: {formatDate(c.ultimo_acesso)}
                            </span>
                            {c.proxima_acao ? (
                              <span
                                className={`crm-card-acao ${atrasada ? 'crm-card-acao-hoje' : ''}`}
                              >
                                {c.proxima_acao_em ? `${formatDate(c.proxima_acao_em)}: ` : ''}
                                {c.proxima_acao}
                              </span>
                            ) : null}
                            {c.crm_responsavel_nome ? (
                              <span className="crm-card-linha">
                                Resp.: {c.crm_responsavel_nome}
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </section>
                  );
                })}
              </div>
            )}
          </>
        );
      }}
    </Resource>
  );
}
