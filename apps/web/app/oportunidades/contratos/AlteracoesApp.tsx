'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { errorText, send } from '../../../lib/api';
import { brl } from '../../../lib/money';
import { Alert, Badge, Empty, Kpi, PageHeader, Panel, useResource } from '../../components/ui';
import { centavosDigitados, dataCivil, TIPOS, STATUS } from './contratos-lib';
import {
  cancelavel,
  caminhoAlteracoes,
  diferencaValor,
  dataHoraCancelamento,
  editavel,
  prazoAlteracao,
  resumoAlteracoesValido,
  STATUS_ALTERACAO,
  TIPOS_ALTERACAO,
  type Alteracao,
  type FiltroAlteracao,
  type ResumoAlteracoes,
  type TipoAlteracao,
} from './alteracoes-lib';
const dinheiro = (v: number | null) => (v === null ? 'Não informado' : brl(v));
const inputDinheiro = (v: number | null | undefined) =>
  v == null ? '' : (v / 100).toFixed(2).replace('.', ',');
export function AlteracoesApp({ id }: Readonly<{ id: string }>) {
  const [f, setF] = useState<FiltroAlteracao>({ tipo: '', status: '', pagina: 1 });
  const [rev, setRev] = useState(0);
  const [saved, setSaved] = useState(false);
  const path = caminhoAlteracoes(id, f);
  return (
    <div className="ui-page">
      <PageHeader
        eyebrow="Pós-vitória"
        title="Aditivos e renovações"
        actions={
          <>
            <Link className="ui-btn ui-btn-ghost" href="/oportunidades/contratos">
              Voltar aos instrumentos
            </Link>
            <Link className="ui-btn ui-btn-ghost" href={`/oportunidades/contratos/${id}/execucao`}>
              Execução
            </Link>
          </>
        }
      />
      <p className="ui-meta">
        Histórico documental informado pela empresa. Registros formalizados preservam os termos;
        nenhuma alteração modifica automaticamente o cadastro do instrumento, gera receita ou
        comprova validade jurídica.
      </p>
      <div className="op-toolbar">
        <label>
          Tipo
          <select
            value={f.tipo}
            onChange={(e) =>
              setF({ ...f, tipo: e.target.value as FiltroAlteracao['tipo'], pagina: 1 })
            }
          >
            <option value="">Todos</option>
            {Object.entries(TIPOS_ALTERACAO).map(([v, l]) => (
              <option value={v} key={v}>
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
              setF({ ...f, status: e.target.value as FiltroAlteracao['status'], pagina: 1 })
            }
          >
            <option value="">Todas</option>
            {Object.entries(STATUS_ALTERACAO).map(([v, l]) => (
              <option value={v} key={v}>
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
      {saved ? <Alert kind="success">Registro documental salvo.</Alert> : null}
      <Lista
        key={path + ':' + rev}
        id={id}
        path={path}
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
  id,
  path,
  onPagina,
  onSaved,
}: Readonly<{ id: string; path: string; onPagina: (p: number) => void; onSaved: () => void }>) {
  const [value] = useResource<ResumoAlteracoes>(path);
  const [editing, setEditing] = useState<Alteracao | 'novo' | null>(null);
  const [cancelando, setCancelando] = useState<Alteracao | null>(null);
  if (value.state === 'loading')
    return (
      <p role="status" className="ui-loading">
        Carregando histórico…
      </p>
    );
  if (value.state === 'error' || !resumoAlteracoesValido(value.data, id))
    return (
      <Alert kind="info">
        Histórico indisponível neste escopo. Confira a empresa da sessão e atualize. O instrumento e
        os demais módulos continuam disponíveis.
      </Alert>
    );
  const { instrumento: i, totais: t, filtro: f, data, hoje } = value.data;
  return (
    <>
      <Panel title={TIPOS[i.tipo] + ' · ' + i.numero} meta={STATUS[i.status]}>
        <p>{i.objeto}</p>
        <p className="ui-meta">
          Cadastro atual do instrumento: fim {dataCivil(i.fim)} · valor {dinheiro(i.valor_centavos)}
          . A comparação abaixo usa os termos informados em cada alteração, não uma soma acumulada.
        </p>
      </Panel>
      <div className="ui-kpis">
        <Kpi label="Em análise" value={t.em_analise} />
        <Kpi label="Formalizados (registro)" value={t.formalizados} />
        <Kpi label="Cancelados" value={t.cancelados} />
        <Kpi
          label="Data prevista ultrapassada"
          value={t.atrasados}
          tone={t.atrasados ? 'warn' : undefined}
        />
        <Kpi
          label="Previstos nos próximos 30 dias"
          value={t.proximos}
          tone={t.proximos ? 'warn' : undefined}
        />
        <Kpi label="Em análise sem data" value={t.sem_data} />
      </div>
      <p className="ui-meta">
        Indicadores de todo o instrumento, independentes dos filtros. Referência: {dataCivil(hoje)}{' '}
        (Brasília).
      </p>
      <button
        type="button"
        className="ui-btn"
        onClick={() => {
          setCancelando(null);
          setEditing('novo');
        }}
      >
        Registrar alteração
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
      {cancelando ? (
        <Cancelar
          key={cancelando.id + ':' + cancelando.versao}
          id={id}
          item={cancelando}
          onSaved={onSaved}
          onCancel={() => setCancelando(null)}
        />
      ) : null}
      <Panel
        title="Histórico documental"
        meta={`${f.total} registro(s) no filtro · página ${f.pagina} de ${f.paginas}`}
      >
        {data.length === 0 ? (
          <Empty>Nenhuma alteração contratual registrada neste filtro.</Empty>
        ) : (
          <div className="ui-table-wrap">
            <table className="ui-table" aria-label="Alterações contratuais">
              <thead>
                <tr>
                  <th scope="col">Tipo / referência</th>
                  <th scope="col">Situação / datas</th>
                  <th scope="col">Fim informado</th>
                  <th scope="col">Comparação de valor</th>
                  <th scope="col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {data.map((r) => {
                  const delta = diferencaValor(r);
                  return (
                    <tr key={r.id}>
                      <td>
                        <strong>
                          {TIPOS_ALTERACAO[r.tipo]} · {r.referencia}
                        </strong>
                        <small>{r.descricao}</small>
                        {r.motivo_cancelamento ? (
                          <small>Motivo do cancelamento: {r.motivo_cancelamento}</small>
                        ) : null}
                        {r.cancelado_em ? (
                          <small>
                            Cancelamento registrado: {dataHoraCancelamento(r.cancelado_em)}{' '}
                            (Brasília)
                          </small>
                        ) : null}
                      </td>
                      <td>
                        <Badge tone={r.status === 'formalizado' ? 'ok' : 'muted'}>
                          {STATUS_ALTERACAO[r.status]}
                        </Badge>
                        <small>Prevista: {dataCivil(r.data_prevista)}</small>
                        <small>Formalização: {dataCivil(r.data_formalizacao)}</small>
                        {prazoAlteracao(r, hoje) ? <small>{prazoAlteracao(r, hoje)}</small> : null}
                      </td>
                      <td>
                        Anterior: {dataCivil(r.fim_anterior)}
                        <small>Novo: {dataCivil(r.fim_novo)}</small>
                      </td>
                      <td>
                        Anterior: {dinheiro(r.valor_anterior_centavos)}
                        <small>Novo: {dinheiro(r.valor_novo_centavos)}</small>
                        {delta !== null ? (
                          <small>
                            Diferença informada: {delta > 0 ? '+' : ''}
                            {brl(delta)}
                          </small>
                        ) : null}
                      </td>
                      <td>
                        {editavel(r) ? (
                          <button
                            type="button"
                            className="ui-btn ui-btn-ghost ui-btn-small"
                            onClick={() => {
                              setCancelando(null);
                              setEditing(r);
                            }}
                          >
                            Editar / formalizar
                          </button>
                        ) : null}
                        {cancelavel(r) ? (
                          <button
                            type="button"
                            className="ui-btn ui-btn-ghost ui-btn-small"
                            onClick={() => {
                              setEditing(null);
                              setCancelando(r);
                            }}
                          >
                            Registrar cancelamento
                          </button>
                        ) : (
                          <span className="ui-meta">Preservado</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="ui-table-actions">
          <button
            type="button"
            className="ui-btn ui-btn-small ui-btn-ghost"
            disabled={f.pagina <= 1}
            onClick={() => onPagina(f.pagina - 1)}
          >
            Anterior
          </button>
          <button
            type="button"
            className="ui-btn ui-btn-small ui-btn-ghost"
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
  item: Alteracao | null;
  hoje: string;
  onSaved: () => void;
  onCancel: () => void;
}>) {
  const [tipo, setTipo] = useState<TipoAlteracao>(item?.tipo ?? 'aditivo');
  const [status, setStatus] = useState<'em_analise' | 'formalizado'>('em_analise');
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  return (
    <Panel title={item ? 'Editar alteração em análise' : 'Registrar alteração'}>
      <form
        className="ui-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy.current) return;
          const d = new FormData(e.currentTarget);
          busy.current = true;
          setPending(true);
          setErro(null);
          try {
            const fim_anterior = String(d.get('fim_anterior') ?? '') || null,
              fim_novo = String(d.get('fim_novo') ?? '') || null;
            const valor_anterior_centavos = centavosDigitados(
                String(d.get('valor_anterior') ?? ''),
              ),
              valor_novo_centavos = centavosDigitados(String(d.get('valor_novo') ?? ''));
            const data_formalizacao =
              status === 'formalizado' ? String(d.get('data_formalizacao') ?? '') || null : null;
            if ((fim_anterior === null) !== (fim_novo === null))
              throw new Error('Preencha ambas as datas ou nenhuma.');
            if ((valor_anterior_centavos === null) !== (valor_novo_centavos === null))
              throw new Error('Preencha ambos os valores ou nenhum.');
            if (tipo === 'prorrogacao' && (!fim_anterior || !fim_novo || fim_novo <= fim_anterior))
              throw new Error('Informe o fim anterior e um novo fim posterior.');
            if (status === 'formalizado' && (!data_formalizacao || data_formalizacao > hoje))
              throw new Error('Informe a data documental de formalização, não futura.');
            const b = {
              tipo,
              referencia: String(d.get('referencia') ?? '').trim(),
              descricao: String(d.get('descricao') ?? '').trim(),
              status,
              data_prevista: String(d.get('data_prevista') ?? '') || null,
              data_formalizacao,
              fim_anterior,
              fim_novo,
              valor_anterior_centavos,
              valor_novo_centavos,
            };
            if (item)
              await send('PATCH', caminhoAlteracoes(id) + '/' + encodeURIComponent(item.id), {
                ...b,
                versao: item.versao,
              });
            else await send('POST', caminhoAlteracoes(id), b);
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
            onChange={(e) => setTipo(e.target.value as TipoAlteracao)}
          >
            {Object.entries(TIPOS_ALTERACAO).map(([v, l]) => (
              <option value={v} key={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          Referência documental ou interna
          <input name="referencia" required maxLength={120} defaultValue={item?.referencia ?? ''} />
        </label>
        <label>
          Descrição / termos
          <textarea
            name="descricao"
            rows={3}
            maxLength={2000}
            required
            defaultValue={item?.descricao ?? ''}
          />
        </label>
        <label>
          Situação
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as 'em_analise' | 'formalizado')}
          >
            <option value="em_analise">Em análise</option>
            <option value="formalizado">Formalizado (registro de documento)</option>
          </select>
        </label>
        <label>
          Data prevista
          <input name="data_prevista" type="date" defaultValue={item?.data_prevista ?? ''} />
        </label>
        {status === 'formalizado' ? (
          <>
            <Alert kind="info">
              Após salvar como formalizado, os termos não poderão ser editados. Para corrigir,
              registre cancelamento com motivo e crie outra referência.
            </Alert>
            <label>
              Data documental de formalização
              <input name="data_formalizacao" type="date" required max={hoje} />
            </label>
          </>
        ) : null}
        <label>
          Fim anterior informado
          <input
            name="fim_anterior"
            type="date"
            required={tipo === 'prorrogacao'}
            defaultValue={item?.fim_anterior ?? ''}
          />
        </label>
        <label>
          Novo fim informado
          <input
            name="fim_novo"
            type="date"
            required={tipo === 'prorrogacao'}
            defaultValue={item?.fim_novo ?? ''}
          />
        </label>
        <label>
          Valor anterior informado (R$, sem separador de milhar)
          <input
            name="valor_anterior"
            inputMode="decimal"
            maxLength={13}
            defaultValue={inputDinheiro(item?.valor_anterior_centavos)}
          />
        </label>
        <label>
          Novo valor informado (R$, sem separador de milhar)
          <input
            name="valor_novo"
            inputMode="decimal"
            maxLength={13}
            defaultValue={inputDinheiro(item?.valor_novo_centavos)}
          />
        </label>
        <div className="ui-form-actions">
          <button type="submit" className="ui-btn" disabled={pending}>
            {pending
              ? 'Salvando…'
              : status === 'formalizado'
                ? 'Registrar como formalizado'
                : 'Salvar em análise'}
          </button>
          <button
            type="button"
            className="ui-btn ui-btn-ghost"
            disabled={pending}
            onClick={onCancel}
          >
            Voltar
          </button>
        </div>
      </form>
    </Panel>
  );
}
function Cancelar({
  id,
  item,
  onSaved,
  onCancel,
}: Readonly<{ id: string; item: Alteracao; onSaved: () => void; onCancel: () => void }>) {
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  return (
    <Panel title={'Registrar cancelamento · ' + item.referencia}>
      <Alert kind="info">
        Esta ação grava o cancelamento no histórico e preserva os termos e a formalização anterior.
        Não cancela juridicamente o documento, não altera o instrumento nem movimenta dinheiro.
      </Alert>
      <form
        className="ui-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy.current) return;
          const d = new FormData(e.currentTarget);
          busy.current = true;
          setPending(true);
          setErro(null);
          try {
            await send(
              'POST',
              caminhoAlteracoes(id) + '/' + encodeURIComponent(item.id) + '/cancelar',
              { versao: item.versao, motivo: String(d.get('motivo') ?? '').trim() },
            );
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
          Motivo do cancelamento
          <textarea name="motivo" required maxLength={1000} rows={3} />
        </label>
        <div className="ui-form-actions">
          <button type="submit" className="ui-btn" disabled={pending}>
            {pending ? 'Salvando…' : 'Confirmar registro de cancelamento'}
          </button>
          <button
            type="button"
            className="ui-btn ui-btn-ghost"
            disabled={pending}
            onClick={onCancel}
          >
            Voltar
          </button>
        </div>
      </form>
    </Panel>
  );
}
