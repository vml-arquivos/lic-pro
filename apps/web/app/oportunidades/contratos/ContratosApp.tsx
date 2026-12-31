'use client';

import Link from 'next/link';
import { useState } from 'react';
import { errorText, send } from '../../../lib/api';
import { brl } from '../../../lib/money';
import { Alert, Badge, Empty, Kpi, PageHeader, Panel, useResource } from '../../components/ui';
import { AtencaoContratual } from './AtencaoContratual';
import {
  alertaVigencia,
  caminhoContratos,
  centavosDigitados,
  dataCivil,
  resumoValido,
  STATUS,
  TIPOS,
  type Filtro,
  type Instrumento,
  type Resumo,
  type Status,
  type Tipo,
} from './contratos-lib';

export function ContratosApp({ instrumento }: Readonly<{ instrumento?: string | undefined }>) {
  return (
    <div className="ui-page">
      <PageHeader
        eyebrow="Pós-vitória"
        title="Contratos e atas"
        actions={
          <Link className="ui-btn ui-btn-ghost" href="/oportunidades">
            Voltar ao pipeline
          </Link>
        }
      />
      {!instrumento ? (
        <AtencaoContratual />
      ) : (
        <Link className="ui-btn ui-btn-ghost" href="/oportunidades/contratos">
          Ver todos os instrumentos
        </Link>
      )}
      <GestaoContratual key={instrumento ?? 'todos'} instrumento={instrumento} />
    </div>
  );
}

/** Opt-in no detalhe para não criar chamadas ou bloqueios no fluxo operacional existente. */
export function ContratosDaOportunidade({ id, ganha }: Readonly<{ id: string; ganha: boolean }>) {
  const [open, setOpen] = useState(false);
  return (
    <Panel
      title="Contratos e atas"
      actions={
        <button
          type="button"
          className="ui-btn ui-btn-small"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? 'Recolher' : 'Ver instrumentos'}
        </button>
      }
    >
      {open ? <GestaoContratual oportunidade={id} podeCriar={ganha} /> : null}
    </Panel>
  );
}

function GestaoContratual({
  oportunidade,
  instrumento,
  podeCriar = false,
}: Readonly<{ oportunidade?: string; instrumento?: string | undefined; podeCriar?: boolean }>) {
  const [f, setF] = useState<Filtro>({ tipo: '', status: '', pagina: 1 });
  const [rev, setRev] = useState(0);
  const [saved, setSaved] = useState(false);
  const path = caminhoContratos(f, oportunidade, instrumento);
  return (
    <>
      <p className="ui-meta">
        Registros manuais de instrumentos. Ganhar uma oportunidade não comprova contratação; valores
        e datas são os informados pela empresa.
      </p>
      <div className="op-toolbar">
        <label>
          Tipo
          <select
            value={f.tipo}
            onChange={(e) => setF({ ...f, tipo: e.target.value as Filtro['tipo'], pagina: 1 })}
          >
            <option value="">Todos</option>
            {Object.entries(TIPOS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          Situação registrada
          <select
            value={f.status}
            onChange={(e) => setF({ ...f, status: e.target.value as Filtro['status'], pagina: 1 })}
          >
            <option value="">Todas</option>
            {Object.entries(STATUS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <button
          className="ui-btn ui-btn-ghost ui-btn-small"
          type="button"
          onClick={() => {
            setSaved(false);
            setRev((v) => v + 1);
          }}
        >
          Atualizar
        </button>
      </div>
      {saved ? <Alert kind="success">Instrumento registrado com sucesso.</Alert> : null}
      <Lista
        key={path + ':' + rev}
        path={path}
        oportunidade={oportunidade}
        podeCriar={podeCriar}
        onRefresh={() => {
          setSaved(true);
          setRev((v) => v + 1);
        }}
        onPagina={(pagina) => setF({ ...f, pagina })}
      />
    </>
  );
}

function Lista({
  path,
  oportunidade,
  podeCriar,
  onRefresh,
  onPagina,
}: Readonly<{
  path: string;
  oportunidade: string | undefined;
  podeCriar: boolean;
  onRefresh: () => void;
  onPagina: (pagina: number) => void;
}>) {
  const [value] = useResource<Resumo>(path);
  const [editing, setEditing] = useState<Instrumento | 'novo' | null>(null);
  if (value.state === 'loading')
    return (
      <p role="status" className="ui-loading">
        Carregando instrumentos…
      </p>
    );
  if (value.state === 'error' || !resumoValido(value.data))
    return (
      <Alert kind="info">
        A gestão contratual não está disponível neste escopo. Confira se a sessão identifica uma
        empresa e se o serviço está atualizado. O pipeline continua disponível.
      </Alert>
    );
  const { totais, filtro, data, hoje } = value.data;
  return (
    <>
      <div className="ui-kpis">
        <Kpi label="Instrumentos registrados" value={totais.total} />
        <Kpi label="Em formalização" value={totais.formalizacao} />
        <Kpi label="Vigentes (registro)" value={totais.vigente} />
        <Kpi
          label="Data final nos próximos 30 dias"
          value={totais.vencendo}
          tone={totais.vencendo ? 'warn' : undefined}
        />
        <Kpi
          label="Data final ultrapassada"
          value={totais.vencidos}
          tone={totais.vencidos ? 'warn' : undefined}
        />
        <Kpi label="Vigentes sem fim informado" value={totais.sem_fim} />
      </div>
      <p className="ui-meta">
        Indicadores do escopo, independentes dos filtros de tipo/situação. Data de referência:{' '}
        {dataCivil(hoje)} (Brasília). Alertas apenas para os registrados como vigentes; não efetuam
        encerramento automático.
      </p>
      {oportunidade && podeCriar ? (
        <button type="button" className="ui-btn" onClick={() => setEditing('novo')}>
          Cadastrar instrumento
        </button>
      ) : null}
      {oportunidade && !podeCriar ? (
        <p className="ui-meta">
          Novos instrumentos exigem uma oportunidade registrada como ganha. Contratos já cadastrados
          permanecem acessíveis.
        </p>
      ) : null}
      {!oportunidade ? (
        <p className="ui-meta">
          Para cadastrar, abra uma oportunidade ganha no pipeline e escolha Contratos e atas.
        </p>
      ) : null}
      {editing && (
        <Formulario
          key={editing === 'novo' ? 'novo' : editing.id + ':' + editing.versao}
          item={editing === 'novo' ? null : editing}
          oportunidade={oportunidade}
          onCancel={() => setEditing(null)}
          onSaved={onRefresh}
        />
      )}
      <Panel
        title="Instrumentos"
        meta={`${filtro.total} registro(s) no filtro · página ${filtro.pagina} de ${filtro.paginas}`}
      >
        {data.length === 0 ? (
          <Empty>Nenhum instrumento registrado neste filtro.</Empty>
        ) : (
          <div className="ui-table-wrap">
            <table className="ui-table" aria-label="Instrumentos contratuais">
              <thead>
                <tr>
                  <th scope="col">Instrumento / objeto</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Vigência informada</th>
                  <th scope="col">Valor informado</th>
                  <th scope="col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {data.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>
                        {TIPOS[r.tipo]} · {r.numero}
                      </strong>
                      <small>{r.objeto}</small>
                      <small>{r.orgao ?? 'Órgão não informado'}</small>
                      {r.oportunidade_id ? (
                        <Link href={`/oportunidades/${r.oportunidade_id}`}>{r.edital_titulo}</Link>
                      ) : (
                        <small>Oportunidade removida · {r.edital_titulo}</small>
                      )}
                    </td>
                    <td>
                      <Badge tone={r.status === 'vigente' ? 'ok' : 'muted'}>
                        {STATUS[r.status]}
                      </Badge>
                      {alertaVigencia(r, hoje) ? <small>{alertaVigencia(r, hoje)}</small> : null}
                    </td>
                    <td>
                      {dataCivil(r.inicio)} – {dataCivil(r.fim)}
                    </td>
                    <td>{r.valor_centavos === null ? 'Não informado' : brl(r.valor_centavos)}</td>
                    <td>
                      <button
                        type="button"
                        className="ui-btn ui-btn-small ui-btn-ghost"
                        onClick={() => setEditing(r)}
                      >
                        Editar
                      </button>
                      <Link
                        className="ui-btn ui-btn-ghost ui-btn-small"
                        href={`/oportunidades/contratos/${r.id}/execucao`}
                      >
                        Execução
                      </Link>
                      <Link
                        className="ui-btn ui-btn-ghost ui-btn-small"
                        href={`/oportunidades/contratos/${r.id}/alteracoes`}
                      >
                        Aditivos e renovações
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="ui-table-actions">
          <button
            type="button"
            className="ui-btn ui-btn-small ui-btn-ghost"
            disabled={filtro.pagina <= 1}
            onClick={() => onPagina(filtro.pagina - 1)}
          >
            Anterior
          </button>
          <button
            type="button"
            className="ui-btn ui-btn-small ui-btn-ghost"
            disabled={filtro.pagina >= filtro.paginas}
            onClick={() => onPagina(filtro.pagina + 1)}
          >
            Próxima
          </button>
        </div>
      </Panel>
    </>
  );
}
function Formulario({
  item,
  oportunidade,
  onCancel,
  onSaved,
}: Readonly<{
  item: Instrumento | null;
  oportunidade: string | undefined;
  onCancel: () => void;
  onSaved: () => void;
}>) {
  const [pending, setPending] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  return (
    <Panel title={item ? 'Editar instrumento' : 'Cadastrar instrumento'}>
      <form
        className="ui-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (pending) return;
          const d = new FormData(e.currentTarget);
          const inicio = String(d.get('inicio') ?? '') || null,
            fim = String(d.get('fim') ?? '') || null;
          setErro(null);
          setPending(true);
          try {
            if (inicio && fim && fim < inicio)
              throw new Error('A data final não pode anteceder a inicial.');
            const body = {
              tipo: String(d.get('tipo')) as Tipo,
              numero: String(d.get('numero')).trim(),
              objeto: String(d.get('objeto')).trim(),
              status: String(d.get('status')) as Status,
              inicio,
              fim,
              valor_centavos: centavosDigitados(String(d.get('valor') ?? '')),
              observacoes: String(d.get('observacoes') ?? '').trim() || null,
            };
            if (item)
              await send('PATCH', `/opportunities/contratos/${item.id}`, {
                ...body,
                versao: item.versao,
              });
            else if (oportunidade)
              await send('POST', `/opportunities/${oportunidade}/contratos`, body);
            else throw new Error('Selecione a oportunidade de origem.');
            onSaved();
          } catch (err) {
            setErro(errorText(err));
          } finally {
            setPending(false);
          }
        }}
      >
        {erro ? <Alert kind="error">{erro}</Alert> : null}
        <label>
          Tipo
          <select name="tipo" defaultValue={item?.tipo ?? 'contrato'} required>
            {Object.entries(TIPOS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          Número / referência
          <input name="numero" required maxLength={120} defaultValue={item?.numero ?? ''} />
        </label>
        <label>
          Objeto
          <textarea
            name="objeto"
            required
            maxLength={1000}
            rows={3}
            defaultValue={item?.objeto ?? ''}
          />
        </label>
        <label>
          Situação registrada
          <select name="status" defaultValue={item?.status ?? 'formalizacao'} required>
            {Object.entries(STATUS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          Início informado
          <input type="date" name="inicio" defaultValue={item?.inicio ?? ''} />
        </label>
        <label>
          Fim informado
          <input type="date" name="fim" defaultValue={item?.fim ?? ''} />
        </label>
        <label>
          Valor informado (R$, opcional; sem separador de milhar)
          <input
            inputMode="decimal"
            name="valor"
            maxLength={13}
            placeholder="12345,67"
            defaultValue={
              item?.valor_centavos == null
                ? ''
                : (item.valor_centavos / 100).toFixed(2).replace('.', ',')
            }
          />
        </label>
        <label>
          Observações
          <textarea
            name="observacoes"
            rows={3}
            maxLength={4000}
            defaultValue={item?.observacoes ?? ''}
          />
        </label>
        <div className="ui-form-actions">
          <button type="submit" className="ui-btn" disabled={pending}>
            {pending ? 'Salvando…' : 'Salvar registro'}
          </button>
          <button
            type="button"
            className="ui-btn ui-btn-ghost"
            disabled={pending}
            onClick={onCancel}
          >
            Cancelar
          </button>
        </div>
      </form>
    </Panel>
  );
}
