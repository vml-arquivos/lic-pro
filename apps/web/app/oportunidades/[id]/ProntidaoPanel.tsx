'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Badge, useResource } from '../../components/ui';
import {
  SITUACOES_PRONTIDAO,
  textoCadastro,
  textoPrazo,
  type LinhaProntidao,
  type PrazoProntidao,
} from './prontidao-lib';

type Resultado =
  | { estado: 'sem_empresa' | 'nao_aplicavel' }
  | {
      estado: 'pronto';
      prazo: PrazoProntidao;
      fonte: 'modelo_sugerido' | 'checklist_registrado';
      modelo: string | null;
      perfil: {
        segmento: string | null;
        cnae_descricao: string | null;
        porte: string | null;
        uf_empresa: string | null;
        uf_edital: string | null;
      };
      total: number;
      obrigatorios: number;
      obrigatorios_a_conferir: number;
      obrigatorios_datas_cobrem: number;
      marcados: number;
      linhas: LinhaProntidao[];
    };

const LIMITE = 5;

/** Conferência preventiva independente da esteira e das ações de atualização. */
export function ProntidaoPanel({ id, editalId }: Readonly<{ id: string; editalId: string }>) {
  const [recurso, reload] = useResource<Resultado>(
    `/opportunities/${encodeURIComponent(id)}/prontidao`,
  );
  const [pagina, setPagina] = useState(1);
  if (recurso.state === 'loading') return <p className="ui-meta">Conferindo prontidão prévia…</p>;
  if (recurso.state === 'error')
    return (
      <p className="ui-meta" role="status">
        Conferência prévia indisponível.{' '}
        <button type="button" className="ui-btn ui-btn-ghost ui-btn-small" onClick={reload}>
          Tentar novamente
        </button>
      </p>
    );
  const r = recurso.data;
  if (r.estado !== 'pronto') return null;
  const paginas = Math.max(1, Math.ceil(r.total / LIMITE));
  const atual = Math.min(pagina, paginas);
  const segmento = [r.perfil.segmento, r.perfil.cnae_descricao].filter(Boolean).join(' · ');
  const perfil = [
    segmento || 'Atividade não informada',
    r.perfil.porte ? `porte ${r.perfil.porte}` : null,
    r.perfil.uf_empresa ? `UF da empresa: ${r.perfil.uf_empresa}` : null,
    r.perfil.uf_edital ? `UF do edital: ${r.perfil.uf_edital}` : null,
  ].filter(Boolean);
  return (
    <details className="es-docs" id="prontidao-previa" open={r.fonte === 'modelo_sugerido'}>
      <summary>
        Prontidão prévia
        {r.total
          ? ` · ${r.obrigatorios_a_conferir} de ${r.obrigatorios} itens obrigatórios da lista a conferir primeiro`
          : ' · lista de conferência vazia'}
      </summary>
      <div className="es-wrap">
        <p className="ui-meta">
          {r.fonte === 'modelo_sugerido'
            ? `Prévia do modelo existente (${r.modelo ?? 'genérico'}), sem criar checklist. O modelo sugere itens; as exigências reais são as do edital.`
            : 'Com base nos itens registrados no checklist de habilitação, sem modificar marcações.'}
        </p>
        <p>{textoPrazo(r.prazo)}</p>
        <p className="ui-meta">
          <strong>Perfil cadastrado:</strong> {perfil.join(' · ')}. Confira atividade, capacidade
          técnica, porte e condições de atendimento no edital. A UF do órgão não determina onde a
          entrega ocorrerá.
        </p>
        <div className="es-acoes">
          <Link href="/documentos" className="ui-btn ui-btn-ghost ui-btn-small">
            Conferir documentos
          </Link>
          <Link href="/empresas" className="ui-btn ui-btn-ghost ui-btn-small">
            Dados da empresa
          </Link>
          <Link
            href={`/radar/${editalId}#documentacao`}
            className="ui-btn ui-btn-ghost ui-btn-small"
          >
            Conferir exigências do edital
          </Link>
          <a href="#checklists" className="ui-btn ui-btn-ghost ui-btn-small">
            {r.fonte === 'modelo_sugerido' ? 'Preparar checklist' : 'Revisar checklist'}
          </a>
        </div>
        {r.total ? (
          <>
            <p className="ui-meta">
              {r.obrigatorios_datas_cobrem} item(ns) indicado(s) como obrigatório(s) com cadastro
              cuja data informada é posterior ao encerramento. Isso não confirma validade real ou
              habilitação.
            </p>
            <ul>
              {r.linhas.slice((atual - 1) * LIMITE, atual * LIMITE).map((linha) => (
                <li key={linha.id} style={{ flexWrap: 'wrap' }}>
                  <span style={{ overflowWrap: 'anywhere', minWidth: 0, flex: '1 1 12rem' }}>
                    <strong>{linha.titulo}</strong>
                    {linha.obrigatorio ? null : <em> (opcional na lista)</em>}
                    {textoCadastro(linha) ? <small>{textoCadastro(linha)}</small> : null}
                  </span>
                  <Badge tone={SITUACOES_PRONTIDAO[linha.situacao].tom}>
                    {SITUACOES_PRONTIDAO[linha.situacao].texto}
                  </Badge>
                </li>
              ))}
            </ul>
            {paginas > 1 ? (
              <div className="es-acoes">
                <button
                  type="button"
                  className="ui-btn ui-btn-ghost ui-btn-small"
                  disabled={atual <= 1}
                  onClick={() => setPagina(atual - 1)}
                >
                  Anterior
                </button>
                <span className="ui-meta">
                  Página {atual} de {paginas}
                </span>
                <button
                  type="button"
                  className="ui-btn ui-btn-ghost ui-btn-small"
                  disabled={atual >= paginas}
                  onClick={() => setPagina(atual + 1)}
                >
                  Próxima
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <p className="ui-meta">Adicione os itens após conferir as exigências no edital.</p>
        )}
        <p className="es-nota">
          Conferência de metadados cadastrados, não do conteúdo dos documentos. Atestados,
          declarações, validade real e adequação ao objeto exigem revisão humana. Nenhuma decisão ou
          marcação é alterada.
        </p>
      </div>
    </details>
  );
}
