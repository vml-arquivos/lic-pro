'use client';

import Link from 'next/link';
import { useState } from 'react';
import { api, errorText, send } from '../../../lib/api';
import { Alert, Panel } from '../../components/ui';

type Item = {
  chave: string;
  titulo: string;
  descricao: string;
  grupo: string;
  documento: string;
  pagina: number;
  trecho: string;
};
type Previa =
  | { estado: 'pronta'; completa: boolean; versao: string; gerado_em: string; itens: Item[] }
  | { estado: 'existente'; id: string }
  | { estado: 'lendo' | 'erro' | 'sem_documentos' | 'sem_evidencias' };

export function ChecklistEvidencias({
  id,
  editalId,
  existente,
  onSaved,
}: Readonly<{
  id: string;
  editalId: string;
  existente: boolean;
  onSaved: () => void;
}>) {
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const path = `/opportunities/${id}/checklist-evidencias`;

  async function consultar() {
    setOcupado(true);
    setErro(null);
    try {
      const data = await api<Previa>(path);
      setPrevia(data);
      if (data.estado === 'existente') onSaved();
    } catch (error) {
      setErro(errorText(error));
    } finally {
      setOcupado(false);
    }
  }

  async function criar() {
    if (previa?.estado !== 'pronta') return;
    setOcupado(true);
    setErro(null);
    try {
      await send('POST', path, { versao: previa.versao });
      setPrevia(null);
      onSaved();
    } catch (error) {
      setErro(errorText(error));
    } finally {
      setOcupado(false);
    }
  }

  if (existente)
    return (
      <Panel title="Conferência do edital">
        <p>
          A lista de conferência por evidências está nos checklists da oportunidade. Confira cada
          trecho no documento integral e acompanhe as retificações.
        </p>
        <Link href={`/radar/${editalId}`} className="ui-btn ui-btn-ghost ui-btn-small">
          Abrir edital
        </Link>
      </Panel>
    );

  return (
    <Panel title="Conferência do edital por evidências">
      <p>
        Transforme os pontos encontrados nos documentos oficiais em uma lista de trabalho
        compartilhada, com página e trecho. Não substitui o checklist de habilitação nem a análise
        integral do edital.
      </p>
      {erro ? <Alert kind="error">{erro}</Alert> : null}
      {previa?.estado === 'lendo' ? (
        <Alert kind="info">
          A leitura está em andamento. Consulte novamente daqui a instantes.
        </Alert>
      ) : null}
      {previa?.estado === 'erro' ? (
        <Alert kind="info">A leitura não está disponível agora. Tente novamente mais tarde.</Alert>
      ) : null}
      {previa?.estado === 'sem_documentos' ? (
        <Alert kind="info">
          Não há documentos elegíveis para leitura automática. Consulte os anexos diretamente no
          edital.
        </Alert>
      ) : null}
      {previa?.estado === 'sem_evidencias' ? (
        <Alert kind="info">
          Não foram encontrados pontos com página e trecho. Isso não significa ausência de
          exigências.
        </Alert>
      ) : null}
      {previa?.estado === 'existente' ? (
        <Alert kind="success">A lista já está criada. Atualizando sua oportunidade.</Alert>
      ) : null}
      {previa?.estado === 'pronta' ? (
        <>
          {!previa.completa ? (
            <Alert kind="info">
              Leitura parcial: alguns documentos ou páginas não foram lidos. A lista não é
              exaustiva.
            </Alert>
          ) : null}
          <p>
            <strong>{previa.itens.length} pontos de conferência</strong> — nenhum será marcado como
            concluído automaticamente.
          </p>
          <details className="op-checklist" open>
            <summary>Prévia das evidências</summary>
            <ul>
              {previa.itens.map((item) => (
                <li key={item.chave}>
                  <div>
                    <strong>{item.titulo}</strong>
                    <p>{item.descricao}</p>
                  </div>
                </li>
              ))}
            </ul>
          </details>
          <button type="button" className="ui-btn" disabled={ocupado} onClick={() => void criar()}>
            {ocupado ? 'Aguarde…' : 'Salvar checklist de conferência'}
          </button>{' '}
        </>
      ) : null}
      <button
        type="button"
        className="ui-btn ui-btn-ghost"
        disabled={ocupado}
        onClick={() => void consultar()}
      >
        {ocupado ? 'Consultando…' : previa ? 'Consultar novamente' : 'Consultar evidências'}
      </button>
    </Panel>
  );
}
