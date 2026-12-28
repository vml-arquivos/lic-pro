'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Area } from '@licitecomigo/shared';
import { api, errorText, send } from '../../lib/api';
import { DadosAtualizados } from '../components/DadosAtualizados';
import {
  EVENTO_DADOS_ATUALIZADOS,
  EVENTO_SYNC_PROGRESSO,
} from '../components/SincronizarAoAcessar';
import { LicitacoesNav } from '../components/LicitacoesNav';
import { Alert, Empty, PageHeader } from '../components/ui';
import { RadarFilters, type RadarCatalog, type PortalOpcao } from './RadarFilters';
import { RadarPainel } from './RadarPainel';
import { PerfilRadar } from './PerfilRadar';
import { FacetPanel, ResultList } from './RadarResults';
import {
  FRESCO_MS,
  chaveDaLista,
  esquecerListas,
  guardarLista,
  guardarScroll,
  lembrarBusca,
  lerLista,
} from './radar-cache';
import { SEM_PERFIL, comPerfil, usePerfil } from './perfil-lib';
import {
  ATALHOS,
  ORDENS,
  activeFilterCount,
  aplicarAtalho,
  atalhoAtivo,
  paramsParaRanking,
  manterModoDaBusca,
  filtrosParaSalvar,
  type ListResponse,
  type Facets,
} from './radar-lib';

type LoadState = 'loading' | 'ready' | 'anonymous' | 'niche_required' | 'error';

export function RadarApp({
  signedIn,
  canExport,
  canSave,
  nichosTravados = false,
  area,
  usuario = 'anonimo',
  escopoComparacao = null,
}: Readonly<{
  signedIn: boolean;
  canExport: boolean;
  canSave: boolean;
  /** Colaborador: os nichos são definidos pelo Painel admin. */
  nichosTravados?: boolean;
  area?: Area | null;
  /** Identifica a conta nas listas guardadas neste navegador. */
  usuario?: string;
  escopoComparacao?: string | null;
}>) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const params = useMemo(() => new URLSearchParams(searchParams.toString()), [searchParams]);
  const { dados: perfilDados, recarregar: recarregarPerfil } = usePerfil(usuario);
  const usandoPerfil = params.get(SEM_PERFIL) !== '1';
  const efetivos = useMemo(() => {
    const final = comPerfil(params, usandoPerfil && perfilDados ? perfilDados.perfil : null);
    if (!final.get('page_size')) final.set('page_size', '10');
    return final;
  }, [params, usandoPerfil, perfilDados]);
  const chave = useMemo(() => chaveDaLista(usuario, efetivos), [usuario, efetivos]);
  const chaveAtual = useRef(chave);
  chaveAtual.current = chave;
  const forcar = useRef(false);
  const primeiraVez = useRef(true);
  // Só no celular: perfil e filtros ficam recolhidos atrás de um botão (no computador, sempre abertos).
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [versaoDados, setVersaoDados] = useState(0);
  const [atualizando, setAtualizando] = useState(false);
  const [loaded, setLoaded] = useState<{ chave: string; dados: ListResponse } | null>(null);
  const result = loaded?.chave === chave ? loaded.dados : null;
  const [facetasState, setFacetasState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [falhaAtualizacao, setFalhaAtualizacao] = useState(false);
  const [lento, setLento] = useState(false);
  const consultaEmCurso = useRef(false);
  const revalidarPendente = useRef(false);
  const ultimoProgresso = useRef(0);
  const revalidar = useCallback(() => {
    forcar.current = true;
    setVersaoDados((valor) => valor + 1);
  }, []);
  const [load, setLoad] = useState<{ chave: string; state: LoadState }>({
    chave,
    state: 'loading',
  });
  const state = load.chave === chave ? load.state : 'loading';
  const [hasProfile, setHasProfile] = useState(false);
  const [profileVersion, setProfileVersion] = useState(0);
  const [catalog, setCatalog] = useState<RadarCatalog>({});
  const [portais, setPortais] = useState<PortalOpcao[]>([]);
  const [catalogoFalhou, setCatalogoFalhou] = useState(false);
  const [catalogoVersao, setCatalogoVersao] = useState(0);
  const [saveName, setSaveName] = useState('');
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const apply = useCallback(
    (next: URLSearchParams) => {
      next.delete('page');
      const query = next.toString();
      router.replace(query ? `/radar?${query}` : '/radar', { scroll: false });
    },
    [router],
  );

  const pick = useCallback(
    (filters: Record<string, string>) =>
      apply(new URLSearchParams({ ...filters, [SEM_PERFIL]: '1' })),
    [apply],
  );

  useEffect(() => {
    if (signedIn && !perfilDados) return;
    const controller = new AbortController();
    const setState = (state: LoadState) => setLoad({ chave, state });
    const vigente = () => !controller.signal.aborted && chaveAtual.current === chave;
    const guardada = signedIn ? lerLista(chave) : null;
    const forcada = forcar.current;
    forcar.current = false;
    setFalhaAtualizacao(false);
    setLento(false);
    if (guardada) {
      setLoaded({ chave, dados: guardada.dados });
      setState('ready');
      setFacetasState('ready');
      if (primeiraVez.current && guardada.scroll > 0) {
        const alvo = guardada.scroll;
        requestAnimationFrame(() => vigente() && window.scrollTo(0, alvo));
      }
      primeiraVez.current = false;
      if (!forcada && guardada.idade < FRESCO_MS) {
        setAtualizando(false);
        return () => controller.abort();
      }
      setAtualizando(true);
    } else {
      primeiraVez.current = false;
      setLoaded((atual) => (atual?.chave === chave ? atual : null));
      setState('loading');
      setFacetasState('loading');
    }

    const query = new URLSearchParams(efetivos);
    query.set('facetas', 'false');
    consultaEmCurso.current = true;
    const demora = setTimeout(() => vigente() && setLento(true), 8000);
    void (async () => {
      let listaPronta = false;
      try {
        const response = await fetch(`/api/core/editais?${query}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!vigente()) return;
        if (response.status === 401) {
          setLoaded(null);
          setState('anonymous');
          return;
        }
        if (response.status === 409) {
          const body = (await response.json().catch(() => ({}))) as { error?: string };
          if (!vigente()) return;
          if (body.error === 'niche_preferences_required') {
            setLoaded(null);
            setState('niche_required');
            return;
          }
        }
        if (!response.ok) throw new Error('radar_failed');
        const dados = (await response.json()) as ListResponse;
        if (!vigente()) return;
        listaPronta = true;
        clearTimeout(demora);
        setLento(false);
        setLoaded({ chave, dados: { ...dados, facetas: guardada?.dados.facetas ?? {} } });
        setState('ready');
        setAtualizando(false);
        setFacetasState('loading');

        // As contagens são úteis, mas não devem impedir a pessoa de abrir um edital.
        query.delete('facetas');
        const refinamento = await fetch(`/api/core/editais/facetas?${query}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!refinamento.ok) throw new Error('facetas_failed');
        const { facetas } = (await refinamento.json()) as { facetas: Facets };
        if (!vigente()) return;
        const completa = { ...dados, facetas };
        guardarLista(chave, completa);
        setLoaded({ chave, dados: completa });
        setFacetasState('ready');
      } catch {
        if (!vigente()) return;
        if (listaPronta) setFacetasState('error');
        else if (guardada) setFalhaAtualizacao(true);
        else setState('error');
      } finally {
        clearTimeout(demora);
        if (vigente()) {
          setAtualizando(false);
          setLento(false);
          consultaEmCurso.current = false;
          if (revalidarPendente.current) {
            revalidarPendente.current = false;
            revalidar();
          }
        }
      }
    })();
    return () => {
      controller.abort();
      clearTimeout(demora);
      consultaEmCurso.current = false;
      setAtualizando(false);
    };
  }, [chave, efetivos, profileVersion, signedIn, perfilDados, versaoDados, revalidar]);

  // Lembra a busca (para o "Voltar à busca") e a posição da lista ao sair da tela.
  const buscaDaUrl = params.toString();
  useEffect(() => {
    if (signedIn) lembrarBusca(usuario, buscaDaUrl);
  }, [signedIn, usuario, buscaDaUrl]);
  useEffect(() => {
    const salvar = () => guardarScroll(chaveAtual.current, window.scrollY);
    window.addEventListener('pagehide', salvar);
    return () => {
      window.removeEventListener('pagehide', salvar);
      salvar();
    };
  }, []);

  // Uma rodada de coleta terminou, ou a aba voltou depois de um tempo: atualiza por baixo.
  useEffect(() => {
    if (!signedIn) return;
    const aoFinalizar = () => {
      if (consultaEmCurso.current) revalidarPendente.current = true;
      else revalidar();
    };
    const aoProgredir = () => {
      const agora = Date.now();
      if (consultaEmCurso.current || agora - ultimoProgresso.current < 15_000) return;
      ultimoProgresso.current = agora;
      revalidar();
    };
    const aoVoltar = () => {
      if (document.visibilityState !== 'visible') return;
      const guardada = lerLista(chaveAtual.current);
      if (!guardada || guardada.idade >= FRESCO_MS) aoFinalizar();
    };
    window.addEventListener(EVENTO_DADOS_ATUALIZADOS, aoFinalizar);
    // A rodada ainda corre, mas já entraram editais: mostra sem esperar o fim.
    window.addEventListener(EVENTO_SYNC_PROGRESSO, aoProgredir);
    document.addEventListener('visibilitychange', aoVoltar);
    return () => {
      window.removeEventListener(EVENTO_DADOS_ATUALIZADOS, aoFinalizar);
      window.removeEventListener(EVENTO_SYNC_PROGRESSO, aoProgredir);
      document.removeEventListener('visibilitychange', aoVoltar);
    };
  }, [signedIn, revalidar]);

  // Deixa pronto, por baixo, o que a tela do edital vai pedir (concorrentes e preços pagos) para
  // os primeiros da lista; ao abrir um deles, o dado já está guardado.
  const aquecidos = useRef(new Set<string>());
  const itensVisiveis = result?.data;
  useEffect(() => {
    if (!signedIn || !itensVisiveis?.length) return;
    const ids = itensVisiveis
      .slice(0, 6)
      .map((edital) => edital.id)
      .filter((id) => !aquecidos.current.has(id));
    if (!ids.length) return;
    const espera = setTimeout(() => {
      ids.forEach((id) => aquecidos.current.add(id));
      void send('POST', '/editais/aquecer', { ids }).catch(() => undefined);
    }, 1500);
    return () => clearTimeout(espera);
  }, [signedIn, itensVisiveis]);

  // Um único catálogo por sessão da página, não a cada mudança dos filtros. Uma
  // pequena espera dá prioridade à lista sem bloquear os filtros se a pesquisa demorar.
  useEffect(() => {
    if (!signedIn) return;
    let ativo = true;
    setCatalogoFalhou(false);
    const espera = setTimeout(() => {
      void api<RadarCatalog>('/catalog/filters')
        .then((opcoes) => {
          if (ativo) setCatalog(opcoes);
        })
        .catch(() => {
          if (ativo) setCatalogoFalhou(true);
        });
      void api<{ portais: PortalOpcao[] }>('/portais')
        .then((fontes) => {
          if (ativo) setPortais(fontes.portais);
        })
        .catch(() => {
          if (ativo) setCatalogoFalhou(true);
        });
    }, 1200);
    return () => {
      ativo = false;
      clearTimeout(espera);
    };
  }, [signedIn, usuario, catalogoVersao]);

  function goToPage(page: number) {
    const next = new URLSearchParams(params);
    next.set('page', String(page));
    router.replace(`/radar?${next.toString()}`, { scroll: true });
  }

  function exportHref(format: 'xlsx' | 'csv') {
    const next = new URLSearchParams(efetivos);
    next.delete('page');
    next.delete('page_size');
    next.set('formato', format);
    return `/api/core/editais/export?${next.toString()}`;
  }

  async function saveSearch() {
    const name = saveName.trim();
    if (!name) return setNotice({ kind: 'error', text: 'Dê um nome para a busca.' });
    const filtros = filtrosParaSalvar(efetivos);
    try {
      await send('POST', '/saved-searches', { nome: name, filtros });
      setSaveName('');
      setNotice({
        kind: 'success',
        text: 'Busca salva, com aviso diário no sino. Em Buscas salvas você muda horário, tipos e e-mail.',
      });
    } catch (error) {
      setNotice({ kind: 'error', text: errorText(error) });
    }
  }

  const filterCount = activeFilterCount(
    new URLSearchParams([...params].filter(([key]) => key !== SEM_PERFIL)),
  );

  return (
    <div className="ui-page rd-page">
      <PageHeader eyebrow="Alerta de Licitações" title="Alerta de Licitações" />
      <LicitacoesNav atual="/radar" area={area} />
      {signedIn ? <DadosAtualizados /> : null}
      {signedIn ? (
        <RadarPainel onPick={pick} refreshKey={profileVersion} onProfile={setHasProfile} />
      ) : null}
      <button
        type="button"
        className="rd-filtros-toggle"
        aria-expanded={filtrosAbertos}
        aria-controls="rd-filtros-corpo"
        onClick={() => setFiltrosAbertos((valor) => !valor)}
      >
        <span>Filtros e perfil</span>
        <small>{filterCount ? `${filterCount} ativo(s)` : 'Nenhum'}</small>
      </button>
      <div
        id="rd-filtros-corpo"
        className="rd-filtros-corpo"
        data-aberto={filtrosAbertos ? 'sim' : 'nao'}
      >
        {signedIn && perfilDados ? (
          <PerfilRadar
            key={JSON.stringify(perfilDados)}
            dados={perfilDados}
            modalidades={catalog.modalidade ?? []}
            nichosTravados={nichosTravados}
            usando={usandoPerfil}
            onUsar={(usar) => {
              const next = new URLSearchParams(params);
              if (usar) next.delete(SEM_PERFIL);
              else next.set(SEM_PERFIL, '1');
              apply(next);
            }}
            onSaved={() => {
              esquecerListas();
              recarregarPerfil();
              setProfileVersion((value) => value + 1);
            }}
          />
        ) : null}
        {catalogoFalhou ? (
          <Alert kind="info">
            Algumas opções avançadas não carregaram.{' '}
            <button
              className="ui-btn ui-btn-small ui-btn-ghost"
              type="button"
              onClick={() => setCatalogoVersao((v) => v + 1)}
            >
              Recarregar opções
            </button>
          </Alert>
        ) : null}
        <RadarFilters
          key={params.toString()}
          params={params}
          onApply={(next) => {
            apply(manterModoDaBusca(params, next));
            setFiltrosAbertos(false);
          }}
          signedIn={signedIn}
          hasProfile={hasProfile}
          catalog={catalog}
          portais={portais}
          meusNichos={usandoPerfil || nichosTravados ? (perfilDados?.nichos ?? []) : []}
        />
      </div>

      {signedIn ? (
        <nav className="rd-atalhos" aria-label="Busca rápida">
          <span className="rd-atalhos-rotulo">Busca rápida</span>
          {ATALHOS.map((atalho) => {
            const ativo = atalhoAtivo(params) === atalho.id;
            const bloqueado = atalho.exige === 'perfil' && !hasProfile;
            return (
              <button
                key={atalho.id}
                type="button"
                className={ativo ? 'rd-atalho rd-atalho-on' : 'rd-atalho'}
                aria-pressed={ativo}
                disabled={bloqueado}
                title={
                  bloqueado
                    ? 'Preencha o perfil do Alerta de Licitações para usar este atalho.'
                    : atalho.dica
                }
                onClick={() => {
                  if (ativo) {
                    const next = new URLSearchParams(params);
                    for (const chave of Object.keys(atalho.params)) next.delete(chave);
                    apply(next);
                  } else apply(aplicarAtalho(params, atalho));
                }}
              >
                {atalho.rotulo}
              </button>
            );
          })}
        </nav>
      ) : null}

      {state === 'anonymous' ? (
        <section className="ui-panel">
          <h2>Entre para usar o Alerta de Licitações</h2>
          <Link className="ui-btn" href="/login">
            Entrar
          </Link>
        </section>
      ) : null}
      {state === 'niche_required' ? (
        <section className="ui-panel">
          {nichosTravados ? (
            <>
              <h2>Seus nichos ainda não foram liberados</h2>
              <p>Peça a liberação à equipe.</p>
            </>
          ) : (
            <>
              <h2>Escolha seus nichos para usar o Alerta de Licitações</h2>
              <p>Escolha de um a três nichos no perfil acima.</p>
            </>
          )}
        </section>
      ) : null}
      {state === 'error' ? (
        <Alert kind="error">
          Não foi possível carregar o Alerta de Licitações agora.{' '}
          <button type="button" className="ui-btn ui-btn-small ui-btn-ghost" onClick={revalidar}>
            Tentar novamente
          </button>
        </Alert>
      ) : null}
      {!result && (state === 'loading' || state === 'ready') ? (
        <p className="ui-loading" role="status">
          {lento
            ? 'A pesquisa está demorando mais que o habitual. Continue aguardando ou refine os filtros.'
            : 'Consultando editais…'}
        </p>
      ) : null}
      {falhaAtualizacao && result ? (
        <Alert kind="info">
          Não foi possível atualizar. Exibindo a última consulta desta busca.{' '}
          <button type="button" className="ui-btn ui-btn-small ui-btn-ghost" onClick={revalidar}>
            Atualizar novamente
          </button>
        </Alert>
      ) : null}

      {result && (state === 'ready' || state === 'loading') ? (
        <section
          className={
            Object.values(result.facetas).some((items) => items?.length)
              ? 'rd-layout'
              : 'rd-layout rd-layout-sem-facetas'
          }
          aria-busy={state === 'loading' || atualizando}
          aria-live="polite"
        >
          <FacetPanel facets={result.facetas} params={params} onChange={apply} />
          <div className="rd-main">
            <div className="rd-toolbar">
              <strong>
                {result.total.toLocaleString('pt-BR')} edital(is)
                {filterCount ? ` com ${filterCount} filtro(s)` : ''}
              </strong>
              <div className="rd-toolbar-actions">
                <label className="rd-order">
                  Ordenar
                  <select
                    value={params.get('ordem') ?? 'recentes'}
                    onChange={(event) => {
                      const next = new URLSearchParams(params);
                      next.set('ordem', event.target.value);
                      apply(next);
                    }}
                  >
                    {ORDENS.filter(([code]) => code !== 'compat' || hasProfile).map(
                      ([code, label]) => (
                        <option key={code} value={code}>
                          {label}
                        </option>
                      ),
                    )}
                  </select>
                </label>
                {canExport ? (
                  <>
                    <a className="ui-btn ui-btn-ghost ui-btn-small" href={exportHref('xlsx')}>
                      Exportar Excel
                    </a>
                    <a className="ui-btn ui-btn-ghost ui-btn-small" href={exportHref('csv')}>
                      Exportar CSV
                    </a>
                  </>
                ) : null}
              </div>
            </div>
            {facetasState === 'loading' ? (
              <p className="ui-loading" role="status">
                Calculando filtros de refinamento…
              </p>
            ) : null}
            {facetasState === 'error' ? (
              <Alert kind="info">
                Resultados disponíveis; não foi possível atualizar os filtros de refinamento.{' '}
                <button
                  type="button"
                  className="ui-btn ui-btn-small ui-btn-ghost"
                  onClick={revalidar}
                >
                  Tentar novamente
                </button>
              </Alert>
            ) : null}
            {canSave ? (
              <div className="rd-save">
                <input
                  aria-label="Nome da busca"
                  placeholder="Nome para salvar esta busca"
                  value={saveName}
                  maxLength={160}
                  onChange={(event) => setSaveName(event.target.value)}
                />
                <button
                  type="button"
                  className="ui-btn ui-btn-small"
                  onClick={() => void saveSearch()}
                >
                  Salvar esta busca
                </button>
              </div>
            ) : null}
            {notice ? <Alert kind={notice.kind}>{notice.text}</Alert> : null}
            {canExport && result.total > 5000 ? (
              <Alert kind="info">A exportação leva até 5.000 editais.</Alert>
            ) : null}
            {result.data.length === 0 ? (
              <Empty>Nenhum edital com esses filtros. Tire algum filtro ou amplie o prazo.</Empty>
            ) : (
              <ResultList
                key={JSON.stringify([escopoComparacao, params.toString()])}
                escopoComparacao={escopoComparacao}
                items={result.data}
                signedIn={signedIn}
                rankingParams={paramsParaRanking(efetivos, !usandoPerfil)}
              />
            )}
            {result.total_pages > 1 ? (
              <nav className="rd-pager" aria-label="Páginas de resultados">
                <button
                  type="button"
                  className="ui-btn ui-btn-ghost ui-btn-small"
                  disabled={result.page <= 1}
                  onClick={() => goToPage(result.page - 1)}
                >
                  ← Anterior
                </button>
                <span>
                  Página {result.page} de {result.total_pages}
                </span>
                <button
                  type="button"
                  className="ui-btn ui-btn-ghost ui-btn-small"
                  disabled={result.page >= result.total_pages}
                  onClick={() => goToPage(result.page + 1)}
                >
                  Próxima →
                </button>
              </nav>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}
