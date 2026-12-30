'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { UFS } from '@licitecomigo/shared';
import { api, errorText } from '../../lib/api';
import { baixarCsv, estatisticaDeVariacao } from '../../lib/csv';
import { quantidade, reais } from '../../lib/money';
import { Alert, Empty, Kpi, Panel, Table, formatDate, formatNumber } from '../components/ui';
import { GuiaDeValores } from '../components/GuiaDeValores';
import { Paginado } from '../components/Pager';

type Stats = {
  amostras: number;
  minimo: number;
  maximo: number;
  media: number;
  mediana: number;
  p25: number;
  p75: number;
};
type Result = {
  catmat: string;
  descricao: string | null;
  periodo_meses: number;
  uf: string | null;
  todas: Stats | null;
  sem_extremos: Stats | null;
  extremos_removidos: number;
  itens: Array<{
    preco: number;
    quantidade: number | null;
    data: string | null;
    fornecedor: string | null;
    unidade: string | null;
    uasg: string | null;
    uf: string | null;
    municipio: string | null;
  }>;
  fonte: {
    nome: string;
    consultado_em: string;
    paginas: number;
    paginas_previstas?: number;
    parcial?: boolean;
  };
};
type ItemDoNicho = {
  catmat: string;
  descricao: string;
  unidade: string | null;
  editais: number;
  mediana_estimada: number | null;
};
type Fechados = {
  resumo: {
    pregoes: number;
    total_estimado: number | null;
    total_homologado: number | null;
    economia_pct: number | null;
  };
  itens: Array<{
    id: string;
    titulo: string | null;
    orgao: string | null;
    uf: string | null;
    valor_estimado: number | null;
    valor_homologado: number;
    economia_pct: number | null;
    data_publicacao: string | null;
  }>;
};
export type NichoOption = { code: string; label: string };

const pct = (value: number | null | undefined) =>
  typeof value === 'number' ? `${value.toLocaleString('pt-BR')}%` : '—';

/**
 * Preços pagos: o que o governo pagou por um item e como fecharam os pregões do nicho.
 * Tudo parte de listas (nicho, item, estado, período); digitar o código CATMAT é só plano B.
 */
export function PrecosApp({ nichos }: Readonly<{ nichos: readonly NichoOption[] }>) {
  const [nicho, setNicho] = useState('');
  const [filtro, setFiltro] = useState('');
  const [filtroAplicado, setFiltroAplicado] = useState('');
  const [lista, setLista] = useState<{
    state: 'loading' | 'ready' | 'error';
    itens: ItemDoNicho[];
    message?: string;
  }>({
    state: 'loading',
    itens: [],
  });
  const [catmat, setCatmat] = useState('');
  const [codigo, setCodigo] = useState('');
  const [uf, setUf] = useState('');
  const [meses, setMeses] = useState('12');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [fechados, setFechados] = useState<
    { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; data: Fechados }
  >({ state: 'loading' });

  // O filtro de texto só vale depois de uma pausa na digitação.
  useEffect(() => {
    const timer = setTimeout(() => setFiltroAplicado(filtro.trim()), 350);
    return () => clearTimeout(timer);
  }, [filtro]);

  // Lista de itens do nicho escolhido (ou de todos os nichos da conta).
  useEffect(() => {
    let active = true;
    setLista((current) => ({ ...current, state: 'loading' }));
    const query = new URLSearchParams();
    if (nicho) query.set('nicho', nicho);
    if (filtroAplicado.length >= 2) query.set('q', filtroAplicado);
    api<{ itens: ItemDoNicho[] }>(`/precos/itens?${query.toString()}`)
      .then((data) => active && setLista({ state: 'ready', itens: data.itens }))
      .catch(
        (cause: unknown) =>
          active && setLista({ state: 'error', itens: [], message: errorText(cause) }),
      );
    return () => {
      active = false;
    };
  }, [nicho, filtroAplicado]);

  // Pregões já fechados no nicho.
  useEffect(() => {
    let active = true;
    setFechados({ state: 'loading' });
    const query = new URLSearchParams({ meses });
    if (nicho) query.set('nicho', nicho);
    if (uf) query.set('uf', uf);
    api<Fechados>(`/precos/fechados?${query.toString()}`)
      .then((data) => active && setFechados({ state: 'ready', data }))
      .catch(
        (cause: unknown) => active && setFechados({ state: 'error', message: errorText(cause) }),
      );
    return () => {
      active = false;
    };
  }, [nicho, uf, meses]);

  // Ignora respostas antigas quando a empresa troca rapidamente o item ou os filtros.
  useEffect(() => {
    let ativo = true;
    setResult(null);
    setError('');
    if (!catmat) {
      setBusy(false);
      return;
    }
    setBusy(true);
    const query = new URLSearchParams({ catmat: catmat.trim(), meses });
    if (uf) query.set('uf', uf);
    api<Result>(`/precos/referencia?${query.toString()}`)
      .then((dados) => {
        if (ativo) setResult(dados);
      })
      .catch((cause: unknown) => {
        if (ativo) setError(errorText(cause));
      })
      .finally(() => {
        if (ativo) setBusy(false);
      });
    return () => {
      ativo = false;
    };
  }, [catmat, uf, meses]);

  // Vindo do detalhe do edital: /precos?catmat=460789
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('catmat');
    if (code && /^\d{4,9}$/.test(code)) setCatmat(code);
  }, []);

  const stats = result?.sem_extremos ?? result?.todas ?? null;
  const variacao = result ? estatisticaDeVariacao(result.itens.map((item) => item.preco)) : null;
  const chosen = lista.itens.find((item) => item.catmat === catmat);
  const outsideList = catmat && !chosen;

  return (
    <>
      <Panel title="Pesquisa de preços de referência">
        <p>
          O catálogo mostra valores unitários estimados. A consulta ao Compras.gov.br pesquisa
          referências de materiais; resultados de compra e valores homologados não comprovam
          pagamento.
        </p>
        <div className="ui-form precos-form">
          <label>
            Nicho
            <select
              value={nicho}
              onChange={(event) => {
                setNicho(event.target.value);
                setCatmat('');
                setResult(null);
              }}
            >
              <option value="">{nichos.length === 1 ? nichos[0]!.label : 'Todos os nichos'}</option>
              {nichos.length > 1
                ? nichos.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.label}
                    </option>
                  ))
                : null}
            </select>
          </label>
          <label>
            Filtrar a lista de itens
            <input
              value={filtro}
              onChange={(event) => setFiltro(event.target.value)}
              placeholder="Ex.: cadeira, papel, detergente"
              maxLength={80}
            />
          </label>
          <label className="precos-item">
            Item
            <select
              value={catmat}
              onChange={(event) => {
                setCatmat(event.target.value);
                setCodigo('');
              }}
              disabled={lista.state === 'loading' && !lista.itens.length}
            >
              <option value="">
                {lista.state === 'loading'
                  ? 'Carregando itens…'
                  : lista.itens.length
                    ? 'Selecione o item'
                    : 'Nenhum item encontrado'}
              </option>
              {outsideList ? <option value={catmat}>Código {catmat}</option> : null}
              {lista.itens.map((item) => (
                <option key={item.catmat} value={item.catmat}>
                  {item.descricao.length > 70 ? `${item.descricao.slice(0, 67)}…` : item.descricao}{' '}
                  · {item.catmat}
                  {item.mediana_estimada
                    ? ` · estimado (mediana) ${reais(item.mediana_estimada)}`
                    : ''}
                </option>
              ))}
            </select>
          </label>
          <label>
            Estado
            <select value={uf} onChange={(event) => setUf(event.target.value)}>
              <option value="">Todos</option>
              {UFS.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </label>
          <label>
            Período
            <select value={meses} onChange={(event) => setMeses(event.target.value)}>
              <option value="6">Últimos 6 meses</option>
              <option value="12">Últimos 12 meses</option>
              <option value="24">Últimos 24 meses</option>
              <option value="36">Últimos 36 meses</option>
            </select>
          </label>
        </div>
        {lista.state === 'error' ? <Alert kind="error">{lista.message}</Alert> : null}
        {lista.state === 'ready' && !lista.itens.length ? (
          <Alert kind="info">
            Ainda não há itens deste nicho nos editais coletados. Abra um edital no Alerta de
            Licitações e use “Buscar itens e documentos no PNCP”, ou consulte pelo código abaixo.
          </Alert>
        ) : null}
        <details className="ui-details">
          <summary>Já sabe o código CATMAT de um material? Consulte direto</summary>
          <form
            className="ui-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (/^\d{4,9}$/.test(codigo)) setCatmat(codigo);
            }}
          >
            <label>
              Código CATMAT (material)
              <input
                inputMode="numeric"
                pattern="\d{4,9}"
                title="4 a 9 números"
                value={codigo}
                onChange={(event) => setCodigo(event.target.value.replace(/\D/g, ''))}
                placeholder="Ex.: 460789"
              />
            </label>
            <div className="ui-form-actions">
              <button className="ui-btn" type="submit" disabled={busy || codigo.length < 4}>
                Consultar
              </button>
            </div>
          </form>
        </details>
        {busy ? <p className="ui-loading">Consultando o Compras.gov.br…</p> : null}
        {error ? <Alert kind="error">{error}</Alert> : null}
      </Panel>

      {result?.fonte.parcial ? (
        <Alert kind="info">
          Consulta parcial: {result.fonte.paginas} de {result.fonte.paginas_previstas ?? '—'}{' '}
          páginas. A fonte pode conter outras compras; a amostra não comprova ausência de
          resultados.
        </Alert>
      ) : null}
      {result ? (
        stats ? (
          <>
            <section className="ui-kpis" aria-label="Resumo dos preços">
              <Kpi label="Mediana" value={reais(stats.mediana)} tone="ok" />
              <Kpi label="Média" value={reais(stats.media)} />
              <Kpi label="Menor" value={reais(stats.minimo)} />
              <Kpi label="Maior" value={reais(stats.maximo)} />
              <Kpi
                label="Amostras"
                value={formatNumber(stats.amostras)}
                hint={`${result.periodo_meses} meses`}
              />
              {variacao ? (
                <Kpi
                  label="Variação dos preços"
                  value={`${variacao.coeficiente.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%`}
                  hint={
                    variacao.coeficiente > 25
                      ? 'Preços muito espalhados: use a mediana, não a média'
                      : 'Preços pouco dispersos na amostra; confira unidades e comparabilidade'
                  }
                  tone={variacao.coeficiente > 25 ? 'warn' : 'ok'}
                />
              ) : null}
            </section>
            <Panel
              title={result.descricao ?? chosen?.descricao ?? `CATMAT ${result.catmat}`}
              meta={`${result.extremos_removidos ? `${result.extremos_removidos} valor(es) muito fora da curva foram desconsiderados no resumo. ` : ''}Faixa comum (25% a 75%): ${reais(stats.p25)} a ${reais(stats.p75)}.`}
            >
              <p>
                <button
                  type="button"
                  className="ui-btn ui-btn-ghost ui-btn-small"
                  onClick={() =>
                    baixarCsv(
                      `precos-${result.catmat}.csv`,
                      [
                        'Data',
                        'Preço unitário',
                        'Quantidade',
                        'Unidade',
                        'UASG',
                        'UF',
                        'Fornecedor',
                      ],
                      result.itens.map((item) => [
                        item.data ? formatDate(item.data) : null,
                        item.preco,
                        item.quantidade,
                        item.unidade,
                        item.uasg,
                        item.uf,
                        item.fornecedor,
                      ]),
                    )
                  }
                >
                  Baixar planilha (CSV)
                </button>
              </p>
              <Paginado itens={result.itens}>
                {(visiveis) => (
                  <Table
                    label="Preços praticados"
                    head={['Data', 'Preço unitário', 'Qtd.', 'Órgão (UASG)', 'UF', 'Fornecedor']}
                  >
                    {visiveis.map((item, index) => (
                      <tr key={`${item.data}-${index}`}>
                        <td>{formatDate(item.data)}</td>
                        <td>
                          <strong>{reais(item.preco)}</strong>
                          {item.unidade ? <small>{item.unidade}</small> : null}
                        </td>
                        <td>{quantidade(item.quantidade)}</td>
                        <td>{item.uasg ?? '—'}</td>
                        <td>{item.uf ?? '—'}</td>
                        <td>{item.fornecedor ?? '—'}</td>
                      </tr>
                    ))}
                  </Table>
                )}
              </Paginado>
            </Panel>
          </>
        ) : (
          <Panel title="Sem resultados">
            <Empty>
              Nenhuma referência encontrada na amostra consultada para o código {result.catmat}.
              Confira se é um CATMAT de material, amplie o período ou retire o filtro de estado.
            </Empty>
          </Panel>
        )
      ) : null}

      <Panel title="Resultados homologados no nicho">
        <p>
          Os valores homologados representam resultados das compras, não valores efetivamente pagos.
        </p>
        {fechados.state === 'loading' ? <p className="ui-loading">Carregando…</p> : null}
        {fechados.state === 'error' ? <Alert kind="error">{fechados.message}</Alert> : null}
        {fechados.state === 'ready' ? (
          fechados.data.itens.length ? (
            <>
              <section className="ui-kpis" aria-label="Resumo dos pregões fechados">
                <Kpi label="Pregões fechados" value={formatNumber(fechados.data.resumo.pregoes)} />
                <Kpi label="Estimado" value={reais(fechados.data.resumo.total_estimado)} />
                <Kpi label="Homologado" value={reais(fechados.data.resumo.total_homologado)} />
                <Kpi
                  label="Diferença estimado × homologado"
                  value={pct(fechados.data.resumo.economia_pct)}
                  tone="ok"
                />
              </section>
              <p>
                <button
                  type="button"
                  className="ui-btn ui-btn-ghost ui-btn-small"
                  onClick={() =>
                    baixarCsv(
                      'pregoes-fechados.csv',
                      [
                        'Licitação',
                        'Órgão',
                        'UF',
                        'Publicação',
                        'Estimado',
                        'Homologado',
                        'Economia %',
                      ],
                      fechados.data.itens.map((item) => [
                        item.titulo,
                        item.orgao,
                        item.uf,
                        item.data_publicacao ? formatDate(item.data_publicacao) : null,
                        item.valor_estimado,
                        item.valor_homologado,
                        item.economia_pct,
                      ]),
                    )
                  }
                >
                  Baixar planilha (CSV)
                </button>
              </p>
              <Paginado itens={fechados.data.itens}>
                {(visiveis) => (
                  <Table
                    label="Pregões fechados"
                    head={['Licitação', 'Órgão', 'UF', 'Estimado', 'Homologado', 'Economia']}
                  >
                    {visiveis.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <Link href={`/radar/${item.id}`}>{item.titulo ?? 'Sem título'}</Link>
                          <small>{formatDate(item.data_publicacao)}</small>
                        </td>
                        <td>{item.orgao ?? '—'}</td>
                        <td>{item.uf ?? '—'}</td>
                        <td>{reais(item.valor_estimado)}</td>
                        <td>
                          <strong>{reais(item.valor_homologado)}</strong>
                        </td>
                        <td>{pct(item.economia_pct)}</td>
                      </tr>
                    ))}
                  </Table>
                )}
              </Paginado>
            </>
          ) : (
            <Empty>
              Nenhum pregão fechado encontrado neste nicho e período. Amplie o período ou tire o
              filtro de estado.
            </Empty>
          )
        ) : null}
      </Panel>
      <GuiaDeValores />
    </>
  );
}
