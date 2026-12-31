'use client';

import Link from 'next/link';
import { useState } from 'react';
import { errorText, send } from '../../../lib/api';
import { Alert, Badge, Panel, Resource, useResource } from '../../components/ui';
import { ProntidaoPanel } from './ProntidaoPanel';

type Passo = {
  codigo: string;
  titulo: string;
  estado: 'feito' | 'atual' | 'pendente' | 'encerrado';
  dica: string;
};
type Linha = {
  item_id: string;
  titulo: string;
  obrigatorio: boolean;
  concluido: boolean;
  situacao: 'ok' | 'vencendo' | 'vencido' | 'faltando' | 'sem_validade' | 'conferir';
  documento: { nome: string; dias_restantes: number | null } | null;
  acao: string;
};
export type Esteira = {
  passos: Passo[];
  proximo: { codigo: string; titulo: string; texto: string; pergunta_hexa: string };
  alertas: string[];
  documentos: Linha[];
  resumo: {
    total: number;
    prontos: number;
    vencendo: number;
    vencidos: number;
    faltando: number;
    conferir: number;
  };
  tem_checklist: boolean;
};
type Preparo = {
  feito: { checklist: boolean; marcados: number; tarefas: number; prazo: boolean; etapa: boolean };
  esteira: Esteira;
};

const SITUACAO: Record<Linha['situacao'], { texto: string; tom: string }> = {
  ok: { texto: 'Em dia', tom: 'ok' },
  sem_validade: { texto: 'Sem validade', tom: 'muted' },
  vencendo: { texto: 'Vencendo', tom: 'warn' },
  vencido: { texto: 'Vencido', tom: 'bad' },
  faltando: { texto: 'Faltando', tom: 'bad' },
  conferir: { texto: 'Conferir', tom: 'muted' },
};
const MARCA: Record<Passo['estado'], string> = {
  feito: '✓',
  atual: '●',
  pendente: '○',
  encerrado: '–',
};

function resumoDoPreparo(feito: Preparo['feito']): string {
  const partes: string[] = [];
  if (feito.checklist) partes.push('checklist criado');
  if (feito.marcados) partes.push(`${feito.marcados} item(ns) já em dia`);
  if (feito.tarefas) partes.push(`${feito.tarefas} tarefa(s) criada(s)`);
  if (feito.prazo) partes.push('data da documentação na agenda');
  if (feito.etapa) partes.push('movida para Habilitação');
  return partes.length ? `Pronto: ${partes.join(', ')}.` : 'Tudo já estava preparado.';
}

/** Passo a passo da licitação: onde está, o que falta e o próximo passo, com uma ação só. */
export function EsteiraPanel({
  id,
  editalId,
  titulo,
  versao,
  mostrarProntidao,
  onChange,
}: Readonly<{
  id: string;
  editalId: string;
  titulo: string;
  versao: number;
  mostrarProntidao?: boolean;
  onChange: () => void;
}>) {
  const [esteira] = useResource<Esteira>(`/opportunities/${id}/esteira?v=${versao}`);
  const [aviso, setAviso] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState<'preparar' | 'planilha' | null>(null);

  async function preparar() {
    setOcupado('preparar');
    setAviso(null);
    try {
      const resultado = await send<Preparo>('POST', `/opportunities/${id}/esteira/preparar`, {});
      setAviso({ tipo: 'success', texto: resumoDoPreparo(resultado.feito) });
      onChange();
    } catch (error) {
      setAviso({ tipo: 'error', texto: errorText(error) });
    } finally {
      setOcupado(null);
    }
  }

  async function baixarPlanilha() {
    setOcupado('planilha');
    setAviso(null);
    try {
      const resposta = await fetch(`/api/core/opportunities/${id}/documentacao.xlsx`, {
        cache: 'no-store',
      });
      if (!resposta.ok) throw new Error('Não foi possível gerar a planilha agora.');
      const arquivo = await resposta.blob();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(arquivo);
      link.download = 'documentacao-licitacao.xlsx';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    } catch (error) {
      setAviso({ tipo: 'error', texto: errorText(error) });
    } finally {
      setOcupado(null);
    }
  }

  return (
    <Panel title="Passo a passo">
      <Resource value={esteira}>
        {(dados) => {
          const prox = dados.proximo;
          const hexa = `/ana?pergunta=${encodeURIComponent(`${prox.pergunta_hexa} (${titulo.slice(0, 120)})`)}`;
          return (
            <div className="es-wrap">
              <ol className="es-passos" aria-label="Etapas da licitação">
                {dados.passos.map((passo) => (
                  <li key={passo.codigo} className={`es-passo es-${passo.estado}`}>
                    <span className="es-marca" aria-hidden="true">
                      {MARCA[passo.estado]}
                    </span>
                    <span>
                      <strong>{passo.titulo}</strong>
                      {passo.estado === 'atual' ? <small>{passo.dica}</small> : null}
                    </span>
                  </li>
                ))}
              </ol>
              <div className="es-proximo">
                <p className="es-proximo-titulo">
                  Próximo passo: <strong>{prox.titulo}</strong>
                </p>
                <p>{prox.texto}</p>
                <div className="es-acoes">
                  {prox.codigo === 'abrir_edital' ? (
                    <Link className="ui-btn" href={`/radar/${editalId}`}>
                      Abrir o edital
                    </Link>
                  ) : null}
                  {prox.codigo === 'decidir' || prox.codigo === 'resultado' ? (
                    <a className="ui-btn" href="#etapa">
                      {prox.codigo === 'decidir' ? 'Registrar decisão' : 'Registrar resultado'}
                    </a>
                  ) : null}
                  {prox.codigo === 'proposta' ? (
                    <Link
                      className="ui-btn"
                      href={`/analise?aba=simulador&titulo=${encodeURIComponent(titulo.slice(0, 120))}`}
                    >
                      Calcular o preço
                    </Link>
                  ) : null}
                  {prox.codigo === 'preparar' ? (
                    <button
                      type="button"
                      className="ui-btn"
                      disabled={ocupado !== null}
                      onClick={() => void preparar()}
                    >
                      {ocupado === 'preparar'
                        ? 'Preparando…'
                        : dados.tem_checklist
                          ? 'Atualizar documentação'
                          : 'Preparar documentação'}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="ui-btn ui-btn-ghost"
                    disabled={ocupado !== null}
                    onClick={() => void baixarPlanilha()}
                  >
                    {ocupado === 'planilha' ? 'Gerando…' : 'Baixar planilha'}
                  </button>
                  <button
                    type="button"
                    className="ui-btn ui-btn-ghost no-print"
                    onClick={() => window.print()}
                  >
                    Salvar em PDF
                  </button>
                  <Link className="ui-btn ui-btn-ghost" href={hexa}>
                    Perguntar ao Hexa
                  </Link>
                </div>
              </div>
              {aviso ? <Alert kind={aviso.tipo}>{aviso.texto}</Alert> : null}
              {dados.alertas.length ? (
                <ul className="es-alertas">
                  {dados.alertas.map((alerta) => (
                    <li key={alerta}>{alerta}</li>
                  ))}
                </ul>
              ) : null}
              {mostrarProntidao ? (
                <ProntidaoPanel key={versao} id={id} editalId={editalId} />
              ) : null}
              {dados.tem_checklist ? (
                <details
                  className="es-docs"
                  open={dados.resumo.faltando + dados.resumo.vencidos > 0}
                >
                  <summary>
                    Documentos: {dados.documentos.filter((l) => l.situacao === 'ok').length} de{' '}
                    {dados.resumo.total} com data em dia
                    {dados.resumo.vencidos + dados.resumo.faltando > 0
                      ? ` · ${dados.resumo.vencidos + dados.resumo.faltando} com pendência`
                      : ''}
                  </summary>
                  <ul>
                    {dados.documentos.map((linha) => (
                      <li key={linha.item_id}>
                        <span>
                          {linha.titulo}
                          {!linha.obrigatorio ? <em> (opcional)</em> : null}
                          <small>{linha.acao}</small>
                        </span>
                        <Badge tone={SITUACAO[linha.situacao].tom}>
                          {SITUACAO[linha.situacao].texto}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                  <p className="es-nota">
                    A validade é a que você informou em Documentos. Confira sempre no edital.
                  </p>
                </details>
              ) : null}
            </div>
          );
        }}
      </Resource>
    </Panel>
  );
}
