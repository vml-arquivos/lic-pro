'use client';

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

export function PerfilEmpresa() {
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
        </>
      )}
    </Resource>
  );
}
