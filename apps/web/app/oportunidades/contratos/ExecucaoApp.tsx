'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { errorText, send } from '../../../lib/api';
import { brl } from '../../../lib/money';
import { Alert, Badge, Empty, Kpi, PageHeader, Panel, useResource } from '../../components/ui';
import { centavosDigitados, dataCivil, TIPOS, STATUS } from './contratos-lib';
import {
  alertaPrazo,
  caminhoExecucao,
  resumoExecucaoValido,
  STATUS_EXECUCAO,
  TIPOS_EXECUCAO,
  valorRecebido,
  type FiltroExecucao,
  type Registro,
  type ResumoExecucao,
  type StatusExecucao,
  type TipoExecucao,
} from './execucao-lib';
export function ExecucaoApp({ id }: Readonly<{ id: string }>) {
  const [f, setF] = useState<FiltroExecucao>({ tipo: '', status: '', pagina: 1 });
  const [rev, setRev] = useState(0);
  const [saved, setSaved] = useState(false);
  const path = caminhoExecucao(id, f);
  return (
    <div className="ui-page">
      <PageHeader
        eyebrow="Pós-vitória"
        title="Execução contratual"
        actions={
          <Link className="ui-btn ui-btn-ghost" href="/oportunidades/contratos">
            Voltar aos instrumentos
          </Link>
        }
      />
      <p className="ui-meta">
        Acompanhe entregas, medições e recebimentos informados pela empresa. O registro não autoriza
        execução, atesta entrega, emite nota ou movimenta dinheiro.
      </p>
      <div className="op-toolbar">
        <label>
          Tipo
          <select
            value={f.tipo}
            onChange={(e) =>
              setF({ ...f, tipo: e.target.value as FiltroExecucao['tipo'], pagina: 1 })
            }
          >
            <option value="">Todos</option>
            {Object.entries(TIPOS_EXECUCAO).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          Situação
          <select
            value={f.status}
            onChange={(e) =>
              setF({ ...f, status: e.target.value as FiltroExecucao['status'], pagina: 1 })
            }
          >
            <option value="">Todas</option>
            {Object.entries(STATUS_EXECUCAO).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="ui-btn ui-btn-ghost ui-btn-small"
          onClick={() => {
            setSaved(false);
            setRev((v) => v + 1);
          }}
        >
          Atualizar
        </button>
      </div>
      {saved ? <Alert kind="success">Registro de execução salvo.</Alert> : null}
      <Lista
        key={path + ':' + rev}
        path={path}
        id={id}
        onPagina={(pagina) => setF({ ...f, pagina })}
        onSaved={() => {
          setSaved(true);
          setRev((v) => v + 1);
        }}
      />
    </div>
  );
}
function Lista({
  path,
  id,
  onPagina,
  onSaved,
}: Readonly<{ path: string; id: string; onPagina: (p: number) => void; onSaved: () => void }>) {
  const [value] = useResource<ResumoExecucao>(path);
  const [editing, setEditing] = useState<Registro | 'novo' | null>(null);
  if (value.state === 'loading')
    return (
      <p className="ui-loading" role="status">
        Carregando execução…
      </p>
    );
  if (value.state === 'error' || !resumoExecucaoValido(value.data, id))
    return (
      <Alert kind="info">
        O instrumento ou a execução não está disponível nesta sessão. Confira a empresa e tente
        atualizar. Os demais módulos continuam disponíveis.
      </Alert>
    );
  const { instrumento: i, totais: t, filtro: f, data, hoje } = value.data;
  return (
    <>
      <Panel title={TIPOS[i.tipo] + ' · ' + i.numero} meta={STATUS[i.status]}>
        <p>{i.objeto}</p>
        {i.orgao ? <p className="ui-meta">{i.orgao}</p> : null}
        {i.status !== 'vigente' ? (
          <Alert kind="info">
            Instrumento não registrado como vigente. Use a execução apenas para acompanhar previsão
            ou registrar fatos; não é autorização jurídica.
          </Alert>
        ) : null}
      </Panel>
      <div className="ui-kpis">
        <Kpi label="Registros previstos" value={t.previstos} />
        <Kpi label="Realizados" value={t.realizados} />
        <Kpi
          label="Data prevista ultrapassada"
          value={t.atrasados}
          tone={t.atrasados ? 'warn' : undefined}
        />
        <Kpi
          label="Previstos nos próximos 7 dias"
          value={t.proximos}
          tone={t.proximos ? 'warn' : undefined}
        />
        <Kpi label="Previstos sem data" value={t.sem_data} />
        <Kpi
          label={`Recebimentos informados (${t.recebimentos})`}
          value={t.recebimentos ? valorRecebido(t.recebido_centavos) : '—'}
        />
      </div>
      <p className="ui-meta">
        Indicadores do instrumento, sem influência dos filtros. Referência: {dataCivil(hoje)}{' '}
        (Brasília). O total monetário soma exclusivamente recebimentos marcados como realizados; não
        é conciliação bancária, faturamento nem saldo contratual.
      </p>
      <button type="button" className="ui-btn" onClick={() => setEditing('novo')}>
        Registrar execução
      </button>
      {editing ? (
        <Formulario
          key={editing === 'novo' ? 'novo' : editing.id + ':' + editing.versao}
          id={id}
          item={editing === 'novo' ? null : editing}
          hoje={hoje}
          onSaved={onSaved}
          onCancel={() => setEditing(null)}
        />
      ) : null}
      <Panel
        title="Histórico de execução"
        meta={`${f.total} registro(s) no filtro · página ${f.pagina} de ${f.paginas}`}
      >
        {data.length === 0 ? (
          <Empty>Nenhum registro de execução neste filtro.</Empty>
        ) : (
          <div className="ui-table-wrap">
            <table className="ui-table" aria-label="Registros de execução contratual">
              <thead>
                <tr>
                  <th scope="col">Tipo / descrição</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Datas</th>
                  <th scope="col">Valor informado</th>
                  <th scope="col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {data.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{TIPOS_EXECUCAO[r.tipo]}</strong>
                      <small>{r.descricao}</small>
                      {r.referencia ? <small>Ref.: {r.referencia}</small> : null}
                    </td>
                    <td>
                      <Badge tone={r.status === 'realizado' ? 'ok' : 'muted'}>
                        {STATUS_EXECUCAO[r.status]}
                      </Badge>
                      {alertaPrazo(r, hoje) ? <small>{alertaPrazo(r, hoje)}</small> : null}
                    </td>
                    <td>
                      Prevista: {dataCivil(r.data_prevista)}
                      <small>Realizada: {dataCivil(r.data_realizada)}</small>
                    </td>
                    <td>{r.valor_centavos === null ? 'Não informado' : brl(r.valor_centavos)}</td>
                    <td>
                      <button
                        type="button"
                        className="ui-btn ui-btn-ghost ui-btn-small"
                        onClick={() => setEditing(r)}
                      >
                        Editar
                      </button>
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
            className="ui-btn ui-btn-ghost ui-btn-small"
            disabled={f.pagina <= 1}
            onClick={() => onPagina(f.pagina - 1)}
          >
            Anterior
          </button>
          <button
            type="button"
            className="ui-btn ui-btn-ghost ui-btn-small"
            disabled={f.pagina >= f.paginas}
            onClick={() => onPagina(f.pagina + 1)}
          >
            Próxima
          </button>
        </div>
      </Panel>
    </>
  );
}
function Formulario({
  id,
  item,
  hoje,
  onSaved,
  onCancel,
}: Readonly<{
  id: string;
  item: Registro | null;
  hoje: string;
  onSaved: () => void;
  onCancel: () => void;
}>) {
  const [tipo, setTipo] = useState<TipoExecucao>(item?.tipo ?? 'entrega');
  const [status, setStatus] = useState<StatusExecucao>(item?.status ?? 'previsto');
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const [erro, setErro] = useState<string | null>(null);
  const recebimento = tipo === 'recebimento' && status === 'realizado';
  return (
    <Panel title={item ? 'Editar registro' : 'Registrar execução'}>
      <form
        className="ui-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy.current) return;
          const d = new FormData(e.currentTarget);
          setErro(null);
          busy.current = true;
          setPending(true);
          try {
            const data_realizada =
              status === 'realizado' ? String(d.get('data_realizada') ?? '') || null : null;
            const referencia = String(d.get('referencia') ?? '').trim() || null;
            const valor_centavos = centavosDigitados(String(d.get('valor') ?? ''));
            if (status === 'realizado' && (!data_realizada || data_realizada > hoje))
              throw new Error('Informe uma data realizada válida, não futura.');
            if (recebimento && (!referencia || valor_centavos === null || valor_centavos <= 0))
              throw new Error('Recebimento realizado exige referência e valor positivo.');
            const body = {
              tipo,
              status,
              descricao: String(d.get('descricao')).trim(),
              referencia,
              data_prevista: String(d.get('data_prevista') ?? '') || null,
              data_realizada,
              valor_centavos,
            };
            if (item)
              await send('PATCH', caminhoExecucao(id) + '/' + encodeURIComponent(item.id), {
                ...body,
                versao: item.versao,
              });
            else await send('POST', caminhoExecucao(id), body);
            onSaved();
          } catch (err) {
            setErro(errorText(err));
          } finally {
            busy.current = false;
            setPending(false);
          }
        }}
      >
        {erro ? <Alert kind="error">{erro}</Alert> : null}
        <label>
          Tipo
          <select
            name="tipo"
            value={tipo}
            onChange={(e) => setTipo(e.target.value as TipoExecucao)}
          >
            {Object.entries(TIPOS_EXECUCAO).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          Descrição
          <textarea
            name="descricao"
            rows={3}
            required
            maxLength={1000}
            defaultValue={item?.descricao ?? ''}
          />
        </label>
        <label>
          Referência {recebimento ? '(obrigatória)' : '(opcional)'}
          <input
            name="referencia"
            required={recebimento}
            maxLength={120}
            defaultValue={item?.referencia ?? ''}
          />
        </label>
        <label>
          Situação
          <select
            name="status"
            value={status}
            onChange={(e) => setStatus(e.target.value as StatusExecucao)}
          >
            {Object.entries(STATUS_EXECUCAO).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          Data prevista
          <input name="data_prevista" type="date" defaultValue={item?.data_prevista ?? ''} />
        </label>
        {status === 'realizado' ? (
          <label>
            Data realizada
            <input
              name="data_realizada"
              type="date"
              max={hoje}
              required
              defaultValue={item?.data_realizada ?? ''}
            />
          </label>
        ) : null}
        <label>
          Valor informado (R$, sem separador de milhar)
          <input
            name="valor"
            inputMode="decimal"
            required={recebimento}
            maxLength={13}
            defaultValue={
              item?.valor_centavos == null
                ? ''
                : (item.valor_centavos / 100).toFixed(2).replace('.', ',')
            }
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
