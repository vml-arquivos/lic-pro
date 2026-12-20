'use client';

import Link from 'next/link';
import { FormEvent, useMemo, useState } from 'react';
import { send } from '../../lib/api';
import { baixarCsv } from '../../lib/csv';
import { Empty, Resource, formatNumber, useResource } from '../components/ui';
import { PORTAIS_A_VISTA, brlCurto, nomeDoPortal, resumoDosPortais } from './portais-lib';

type Portal = {
  slug: string;
  nome: string;
  site: string | null;
  descricao: string | null;
  total: number;
  conhecido: boolean;
  abertas: number;
  encerram_3_dias: number;
  valor_abertas: number;
};
type Resposta = {
  portais: Portal[];
  total: number;
  sem_portal: number;
  fonte: { nome: string; observacao: string };
};
type Opcoes = { ufs?: string[]; modalidade?: string[] };
type Filtros = { uf: string; modalidade: string; q: string };

const ORDENS = [
  ['editais', 'Mais editais'],
  ['abertas', 'Mais abertos'],
  ['encerram', 'Encerram primeiro'],
  ['valor', 'Maior valor'],
  ['nome', 'A–Z'],
] as const;
type Ordem = (typeof ORDENS)[number][0];

const ordenar = (lista: Portal[], ordem: Ordem): Portal[] =>
  [...lista].sort((a, b) => {
    if (ordem === 'nome') return a.nome.localeCompare(b.nome, 'pt-BR');
    const chave = {
      editais: 'total',
      abertas: 'abertas',
      encerram: 'encerram_3_dias',
      valor: 'valor_abertas',
    }[ordem] as 'total' | 'abertas' | 'encerram_3_dias' | 'valor_abertas';
    return b[chave] - a[chave] || a.nome.localeCompare(b.nome, 'pt-BR');
  });

export function PortaisApp({ podeAvisar = true }: Readonly<{ podeAvisar?: boolean }>) {
  const [abertas, setAbertas] = useState(true);
  const [filtros, setFiltros] = useState<Filtros>({ uf: '', modalidade: '', q: '' });
  const [rascunho, setRascunho] = useState<Filtros>(filtros);
  const [ordem, setOrdem] = useState<Ordem>('editais');
  const [nomeBusca, setNomeBusca] = useState('');
  const [avisos, setAvisos] = useState<Record<string, 'salvando' | 'ok' | string>>({});
  const [todos, setTodos] = useState(false);
  const [opcoes] = useResource<Opcoes>('/catalog/filters');

  const parametros = useMemo(() => {
    const p = new URLSearchParams();
    if (abertas) p.set('situacao_prazo', 'abertas');
    if (filtros.uf) p.set('uf', filtros.uf);
    if (filtros.modalidade) p.set('modalidade', filtros.modalidade);
    if (filtros.q) p.set('q', filtros.q);
    return p;
  }, [abertas, filtros]);
  const texto = parametros.toString();
  const [valor] = useResource<Resposta>(`/portais${texto ? `?${texto}` : ''}`);

  const naBusca = (slug: string) => {
    const p = new URLSearchParams(parametros);
    p.set('portal', slug);
    return `/radar?${p.toString()}`;
  };
  const aplicar = (evento: FormEvent) => {
    evento.preventDefault();
    setFiltros(rascunho);
  };
  const limpar = () => {
    const vazio = { uf: '', modalidade: '', q: '' };
    setRascunho(vazio);
    setFiltros(vazio);
    setNomeBusca('');
  };
  const avisar = async (portal: Portal) => {
    setAvisos((atual) => ({ ...atual, [portal.slug]: 'salvando' }));
    const filtrosDaBusca: Record<string, string> = {
      portal: portal.slug,
      situacao_prazo: 'abertas',
    };
    if (filtros.uf) filtrosDaBusca.uf = filtros.uf;
    if (filtros.modalidade) filtrosDaBusca.modalidade = filtros.modalidade;
    if (filtros.q) filtrosDaBusca.q = filtros.q;
    try {
      await send('POST', '/saved-searches', {
        nome: `Portal ${portal.nome}`,
        filtros: filtrosDaBusca,
      });
      setAvisos((atual) => ({ ...atual, [portal.slug]: 'ok' }));
    } catch (erro) {
      setAvisos((atual) => ({
        ...atual,
        [portal.slug]: erro instanceof Error ? erro.message : 'Não foi possível salvar.',
      }));
    }
  };

  const ufs = opcoes.state === 'ready' ? (opcoes.data.ufs ?? []) : [];
  const modalidades = opcoes.state === 'ready' ? (opcoes.data.modalidade ?? []) : [];
  const temFiltro = Boolean(filtros.uf || filtros.modalidade || filtros.q || nomeBusca);

  return (
    <div className="pt-pagina">
      <form className="pt-filtros" onSubmit={aplicar}>
        <label>
          Palavra-chave
          <input
            value={rascunho.q}
            maxLength={200}
            onChange={(e) => setRascunho({ ...rascunho, q: e.target.value })}
          />
        </label>
        <label>
          Estado
          <select
            value={rascunho.uf}
            onChange={(e) => setRascunho({ ...rascunho, uf: e.target.value })}
          >
            <option value="">Todos</option>
            {ufs.map((uf) => (
              <option key={uf} value={uf}>
                {uf}
              </option>
            ))}
          </select>
        </label>
        <label>
          Modalidade
          <select
            value={rascunho.modalidade}
            onChange={(e) => setRascunho({ ...rascunho, modalidade: e.target.value })}
          >
            <option value="">Todas</option>
            {modalidades.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <label>
          Buscar portal
          <input value={nomeBusca} onChange={(e) => setNomeBusca(e.target.value)} />
        </label>
        <label>
          Ordenar por
          <select value={ordem} onChange={(e) => setOrdem(e.target.value as Ordem)}>
            {ORDENS.map(([codigo, rotulo]) => (
              <option key={codigo} value={codigo}>
                {rotulo}
              </option>
            ))}
          </select>
        </label>
        <div className="pt-filtros-acoes">
          <button type="submit" className="ui-btn ui-btn-small">
            Aplicar
          </button>
          {temFiltro ? (
            <button type="button" className="ui-btn ui-btn-ghost ui-btn-small" onClick={limpar}>
              Limpar
            </button>
          ) : null}
        </div>
      </form>

      <div className="pt-filtro" role="group" aria-label="Quais editais contar">
        <button
          type="button"
          className={`ui-btn ui-btn-small ${abertas ? '' : 'ui-btn-ghost'}`}
          aria-pressed={abertas}
          onClick={() => setAbertas(true)}
        >
          Só com propostas abertas
        </button>
        <button
          type="button"
          className={`ui-btn ui-btn-small ${abertas ? 'ui-btn-ghost' : ''}`}
          aria-pressed={!abertas}
          onClick={() => setAbertas(false)}
        >
          Todos os editais
        </button>
      </div>

      <Resource value={valor}>
        {(dados) => {
          const busca = nomeBusca.trim().toLocaleLowerCase('pt-BR');
          const visiveis = dados.portais.filter(
            (portal) => !busca || portal.nome.toLocaleLowerCase('pt-BR').includes(busca),
          );
          const comEditais = ordenar(
            visiveis.filter((portal) => portal.total > 0),
            ordem,
          );
          const semEditais = visiveis.filter((portal) => portal.total === 0);
          const resumo = resumoDosPortais(dados.portais, abertas);
          const mostrar = todos || busca ? comEditais : comEditais.slice(0, PORTAIS_A_VISTA);
          return (
            <>
              <dl className="pt-kpis">
                <div>
                  <dt>{abertas ? 'Editais abertos' : 'Editais'}</dt>
                  <dd>{formatNumber(resumo.editais)}</dd>
                </div>
                <div>
                  <dt>Portais com editais</dt>
                  <dd>{formatNumber(resumo.portais)}</dd>
                </div>
                <div className={resumo.encerram ? 'pt-kpi-alerta' : undefined}>
                  <dt>Encerram em 3 dias</dt>
                  <dd>{formatNumber(resumo.encerram)}</dd>
                </div>
                <div>
                  <dt>Valor em disputa</dt>
                  <dd>{brlCurto(resumo.valor)}</dd>
                </div>
              </dl>
              {dados.sem_portal > 0 ? (
                <p className="pt-resumo">
                  {formatNumber(dados.sem_portal)} editais sem portal informado não entram nesta
                  lista.
                </p>
              ) : null}

              {comEditais.length ? (
                <>
                  <div className="pt-tabela" role="table" aria-label="Portais de compras">
                    <div className="pt-linha pt-cabeca" role="row">
                      {(
                        [
                          ['nome', 'Portal', ''],
                          [
                            abertas ? 'abertas' : 'editais',
                            abertas ? 'Abertos' : 'Editais',
                            'pt-num',
                          ],
                          ['encerram', 'Encerram em 3 dias', 'pt-num'],
                          ['valor', 'Valor', 'pt-num'],
                        ] as const
                      ).map(([codigo, rotulo, classe]) => (
                        <span
                          key={codigo}
                          role="columnheader"
                          className={classe}
                          aria-sort={
                            ordem === codigo
                              ? codigo === 'nome'
                                ? 'ascending'
                                : 'descending'
                              : 'none'
                          }
                        >
                          <button
                            type="button"
                            className={`pt-ordenar${ordem === codigo ? ' ativa' : ''}`}
                            onClick={() => setOrdem(codigo)}
                          >
                            {rotulo}
                            <span aria-hidden="true">
                              {ordem === codigo ? (codigo === 'nome' ? ' ↑' : ' ↓') : ''}
                            </span>
                          </button>
                        </span>
                      ))}
                      <span role="columnheader" className="pt-sr">
                        Ações
                      </span>
                    </div>
                    {mostrar.map((portal) => {
                      const aviso = avisos[portal.slug];
                      return (
                        <div key={portal.slug} className="pt-linha" role="row">
                          <span role="cell" className="pt-nome">
                            <span className="pt-nome-linha">
                              <Link href={naBusca(portal.slug)}>{nomeDoPortal(portal.nome)}</Link>
                              {portal.site ? (
                                <a
                                  className="pt-site"
                                  href={portal.site}
                                  target="_blank"
                                  rel="noreferrer noopener"
                                  title="Abrir o site do portal"
                                  aria-label={`Abrir o site de ${nomeDoPortal(portal.nome)}`}
                                >
                                  ↗
                                </a>
                              ) : null}
                            </span>
                            {aviso && aviso !== 'ok' && aviso !== 'salvando' ? (
                              <small className="pt-erro" role="alert">
                                {aviso}
                              </small>
                            ) : null}
                          </span>
                          <span
                            role="cell"
                            className="pt-num"
                            data-rotulo={abertas ? 'Abertos' : 'Editais'}
                          >
                            {formatNumber(abertas ? portal.abertas : portal.total)}
                          </span>
                          <span
                            role="cell"
                            className={`pt-num${portal.encerram_3_dias ? ' pt-urgente' : ''}`}
                            data-rotulo="Encerram em 3 dias"
                          >
                            {portal.encerram_3_dias ? formatNumber(portal.encerram_3_dias) : '—'}
                          </span>
                          <span
                            role="cell"
                            className="pt-num"
                            data-rotulo="Valor"
                            title={
                              portal.valor_abertas > 0
                                ? portal.valor_abertas.toLocaleString('pt-BR', {
                                    style: 'currency',
                                    currency: 'BRL',
                                  })
                                : undefined
                            }
                          >
                            {brlCurto(portal.valor_abertas)}
                          </span>
                          <span role="cell" className="pt-acoes">
                            <Link className="ui-btn ui-btn-small" href={naBusca(portal.slug)}>
                              Ver editais
                            </Link>
                            {podeAvisar ? (
                              <button
                                type="button"
                                className="ui-btn ui-btn-ghost ui-btn-small"
                                disabled={aviso === 'salvando' || aviso === 'ok'}
                                onClick={() => void avisar(portal)}
                              >
                                {aviso === 'ok' ? 'Alerta criado' : 'Avisar'}
                              </button>
                            ) : null}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="pt-rodape-lista">
                    <button
                      type="button"
                      className="ui-btn ui-btn-ghost ui-btn-small"
                      onClick={() =>
                        baixarCsv(
                          `portais-de-compras-${new Date().toISOString().slice(0, 10)}.csv`,
                          [
                            'Portal',
                            abertas ? 'Abertos' : 'Editais',
                            'Encerram em 3 dias',
                            'Valor (R$)',
                            'Site',
                          ],
                          comEditais.map((portal) => [
                            nomeDoPortal(portal.nome),
                            abertas ? portal.abertas : portal.total,
                            portal.encerram_3_dias,
                            portal.valor_abertas > 0
                              ? portal.valor_abertas.toFixed(2).replace('.', ',')
                              : '',
                            portal.site ?? '',
                          ]),
                        )
                      }
                    >
                      Baixar planilha (Excel)
                    </button>
                  </div>
                  {!busca && comEditais.length > PORTAIS_A_VISTA ? (
                    <button
                      type="button"
                      className="ui-btn ui-btn-ghost pt-ver-todos"
                      aria-expanded={todos}
                      onClick={() => setTodos((atual) => !atual)}
                    >
                      {todos
                        ? 'Mostrar só os principais'
                        : `Ver todos os ${formatNumber(comEditais.length)} portais`}
                    </button>
                  ) : null}
                </>
              ) : (
                <Empty>Nenhum edital com esses filtros.</Empty>
              )}

              {semEditais.length ? (
                <details className="pt-sem-editais">
                  <summary>
                    {formatNumber(semEditais.length)} portais sem editais com estes filtros
                  </summary>
                  <ul className="pt-outros">
                    {semEditais.map((portal) => (
                      <li key={portal.slug}>
                        {portal.site ? (
                          <a href={portal.site} target="_blank" rel="noreferrer noopener">
                            {portal.nome}
                          </a>
                        ) : (
                          portal.nome
                        )}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}

              <p className="pt-fonte">{dados.fonte.observacao}</p>
            </>
          );
        }}
      </Resource>
    </div>
  );
}
