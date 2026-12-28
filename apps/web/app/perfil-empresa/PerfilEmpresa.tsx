'use client';

import { pedidoIa } from '../../lib/pedido-ia';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  MATURIDADE_LABEL,
  analisarPerfil,
  limparRespostas,
  type Questao,
  type RespostasEmpresa,
} from '@licitecomigo/shared';
import { errorText, send } from '../../lib/api';
import { Alert, Badge, Panel, Resource, formatDate, useResource } from '../components/ui';

type Perfil = {
  respostas: RespostasEmpresa;
  maturidade: 'iniciante' | 'intermediario' | 'avancado';
  pontuacao: number;
  plano_sugerido: string | null;
  recomendacoes: string[];
  atualizado_em: string;
} | null;

const PLANO_LABEL: Record<string, string> = {
  'empresa-essencial': 'Essencial',
  'empresa-profissional': 'Profissional',
  'empresa-equipe': 'Empresa',
};

function Questionario({
  questoes,
  inicial,
  atualizadoEm,
}: Readonly<{ questoes: readonly Questao[]; inicial: RespostasEmpresa; atualizadoEm?: string }>) {
  const [respostas, setRespostas] = useState<RespostasEmpresa>(inicial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const limpas = useMemo(() => limparRespostas(respostas), [respostas]);
  const analise = useMemo(() => analisarPerfil(limpas), [limpas]);
  const respondidas = Object.keys(limpas).length;

  async function salvar() {
    setBusy(true);
    setMessage(null);
    try {
      await send('PUT', '/me/perfil-empresa', { respostas: limpas });
      setMessage({ kind: 'success', text: 'Diagnóstico salvo. As recomendações já estão abaixo.' });
    } catch (cause) {
      setMessage({ kind: 'error', text: errorText(cause) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {message ? <Alert kind={message.kind}>{message.text}</Alert> : null}
      <Panel
        title="Questionário da empresa"
        meta={`${respondidas} de ${questoes.length} respondidas${atualizadoEm ? ` · salvo em ${formatDate(atualizadoEm)}` : ''}`}
      >
        <div className="perfil-questoes">
          {questoes.map((questao) => (
            <fieldset className="perfil-questao" key={questao.id}>
              <legend>{questao.pergunta}</legend>
              <div className="perfil-opcoes">
                {questao.opcoes.map((opcao) => {
                  const marcada = respostas[questao.id] === opcao.valor;
                  return (
                    <label
                      key={opcao.valor}
                      className={`perfil-opcao ${marcada ? 'perfil-opcao-on' : ''}`}
                    >
                      <input
                        type="radio"
                        name={questao.id}
                        value={opcao.valor}
                        checked={marcada}
                        onChange={() =>
                          setRespostas((atual) => ({ ...atual, [questao.id]: opcao.valor }))
                        }
                      />
                      {opcao.rotulo}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
        <div className="ui-form-actions">
          <button
            type="button"
            className="ui-btn"
            disabled={busy || respondidas === 0}
            onClick={() => void salvar()}
          >
            {busy ? 'Salvando…' : 'Salvar diagnóstico'}
          </button>
        </div>
      </Panel>

      {respondidas > 0 ? (
        <Panel title="Leitura do seu perfil">
          <div className="ui-kpis">
            <article className="ui-kpi">
              <span>Maturidade em licitações</span>
              <strong>{MATURIDADE_LABEL[analise.maturidade]}</strong>
              <small>{analise.pontuacao} de 100</small>
            </article>
            <article className="ui-kpi">
              <span>Plano indicado</span>
              <strong>{PLANO_LABEL[analise.plano_sugerido] ?? analise.plano_sugerido}</strong>
              <small>
                <Link href="/assinatura">Ver planos</Link>
              </small>
            </article>
          </div>
          <h3 className="perfil-sub">Por onde começar</h3>
          <ol className="perfil-recomendacoes">
            {analise.recomendacoes.map((texto) => (
              <li key={texto}>{texto}</li>
            ))}
          </ol>
          <p className="plan-note">
            A leitura muda na hora conforme você responde. Ela é uma orientação inicial, não uma
            avaliação da empresa.
          </p>
        </Panel>
      ) : null}
    </>
  );
}

const ERRO_RELATORIO: Record<number, string> = {
  409: 'Salve o questionário primeiro. O relatório usa as respostas salvas.',
  429: 'O limite de uso da IA deste mês foi atingido. Ele renova no próximo mês.',
  503: 'A IA está indisponível agora. Tente de novo em alguns minutos.',
};

function RelatorioIa({ escopo }: Readonly<{ escopo: string | null }>) {
  const [texto, setTexto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function gerar() {
    if (!escopo) {
      setErro('Não foi possível confirmar a sessão. Recarregue a página.');
      return;
    }
    setBusy(true);
    setErro(null);
    try {
      const {
        resposta: response,
        concluir,
        aviso,
      } = await pedidoIa('/api/ana/diagnostico', '', escopo);
      if (!response.ok) {
        if (response.status === 409) {
          const data = (await response
            .clone()
            .json()
            .catch(() => ({}))) as { error?: string };
          if (data.error === 'session_changed') setTexto(null);
        }
        setErro(
          aviso ?? ERRO_RELATORIO[response.status] ?? 'Não foi possível gerar o relatório agora.',
        );
        return;
      }
      const data = (await response.json()) as { texto?: string };
      if (data.texto) concluir();
      setTexto(data.texto ?? null);
    } catch {
      setErro('Não foi possível gerar o relatório agora.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="Relatório com IA" meta="Hexa">
      <p>
        O Hexa lê as respostas salvas e escreve um diagnóstico com pontos fortes, o que falta e um
        plano de 30 dias para a sua empresa.
      </p>
      {erro ? <Alert kind="error">{erro}</Alert> : null}
      {texto ? <div className="perfil-relatorio">{texto}</div> : null}
      <div className="ui-form-actions">
        <button type="button" className="ui-btn" disabled={busy} onClick={() => void gerar()}>
          {busy ? 'Gerando relatório…' : texto ? 'Gerar de novo' : 'Gerar relatório com IA'}
        </button>
      </div>
      <p className="plan-note">
        Conteúdo gerado por IA, como orientação. Não é consultoria jurídica.
      </p>
    </Panel>
  );
}

export function PerfilEmpresa({ escopo }: Readonly<{ escopo: string | null }>) {
  const [data] = useResource<{ questoes: readonly Questao[]; perfil: Perfil }>(
    '/me/perfil-empresa',
  );
  return (
    <Resource value={data}>
      {(info) => (
        <>
          {info.perfil ? (
            <p>
              <Badge tone="ok">Diagnóstico respondido</Badge>
            </p>
          ) : (
            <Alert kind="info">
              Responda em cerca de 1 minuto. Com isso o sistema indica por onde começar e o plano
              que combina com a sua empresa.
            </Alert>
          )}
          <Questionario
            questoes={info.questoes}
            inicial={info.perfil?.respostas ?? {}}
            {...(info.perfil?.atualizado_em ? { atualizadoEm: info.perfil.atualizado_em } : {})}
          />
          {info.perfil ? <RelatorioIa escopo={escopo} /> : null}
        </>
      )}
    </Resource>
  );
}
