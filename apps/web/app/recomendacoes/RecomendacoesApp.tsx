'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GRUPOS_HABILITACAO,
  atencoesDaRecomendacao,
  conferirDocumentacao,
  lacunasDoPerfil,
  motivosDaRecomendacao,
  type DocumentoEmpresa,
  type FatoHabilitacao,
  type ItemDocumentacao,
  type SituacaoDocumento,
  type ProjecaoHistorica,
} from '@licitecomigo/shared';
import { api, errorText } from '../../lib/api';
import { Alert, Empty } from '../components/ui';
import { FaixaHistorica, type EstadoFaixaHistorica } from './FaixaHistorica';
import {
  ExperienciaEmpresa,
  type EstadoExperiencia,
  type RespostaDesempenho,
} from './ExperienciaEmpresa';
import {
  moeda,
  prazoCurto,
  tomDaNota,
  type ItemRanking,
  type RankingResposta,
} from '../analise/analise-lib';

/** Focos oferecidos aqui (os mesmos da Análise). */
const FOCOS = [
  { id: 'interessantes', rotulo: 'Melhores no geral' },
  { id: 'lucrativas', rotulo: 'Mais lucrativas' },
  { id: 'faceis', rotulo: 'Mais fáceis de ganhar' },
] as const;
type Foco = (typeof FOCOS)[number]['id'];

type RespostaProjecoes = { data: Array<{ edital_id: string; projecao: ProjecaoHistorica }> };

const LIMITE = 8;
/** As primeiras já chegam com a documentação conferida; as outras, ao pedir. */
const CONFERIR_AUTOMATICO = 3;

type PerfilRadar = {
  ufs: string[];
  palavras_interesse: string[];
  valor_min: number | null;
  valor_max: number | null;
  segmentos: string[];
  itens: string[];
};

type Leitura =
  | { estado: 'lendo' }
  | { estado: 'erro' }
  | { estado: 'pronta'; fatos: { id: string; grupo: string; valor: string; pagina: number }[] };

type EstadoDocumentacao =
  | { estado: 'parado' }
  | { estado: 'lendo' }
  | { estado: 'pronto'; fatos: FatoHabilitacao[] | null };

const SITUACAO_ROTULO: Record<SituacaoDocumento, string> = {
  ok: 'Em dia',
  vence_antes: 'Vence antes do prazo',
  vencido: 'Vencido',
  falta: 'Não cadastrado',
  nao_exigido: 'Não exigido',
};

function Nota({ valor }: Readonly<{ valor: number }>) {
  return (
    <div className={`rc-nota rc-nota-${tomDaNota(valor)}`} title="Nota de 0 a 100">
      <strong>{valor}</strong>
      <span>nota</span>
    </div>
  );
}

function ListaDocumentos({
  itens,
  mostrarSituacao,
}: Readonly<{ itens: ItemDocumentacao[]; mostrarSituacao: boolean }>) {
  const grupos = Object.keys(GRUPOS_HABILITACAO) as (keyof typeof GRUPOS_HABILITACAO)[];
  return (
    <div className="rc-docs">
      {grupos.map((grupo) => {
        const doGrupo = itens.filter((item) => item.grupo === grupo);
        if (!doGrupo.length) return null;
        return (
          <div key={grupo} className="rc-docs-grupo">
            <span className="rc-docs-titulo">{GRUPOS_HABILITACAO[grupo]}</span>
            <ul>
              {doGrupo.map((item) => (
                <li key={item.tipo}>
                  <span className="rc-docs-nome">
                    {item.rotulo}
                    <small>
                      {item.origem.tipo === 'edital'
                        ? `Edital, pág. ${item.origem.pagina}: ${item.origem.detalhe}`
                        : 'Costuma ser exigido (Lei 14.133)'}
                      {mostrarSituacao && item.valido_ate
                        ? ` · válido até ${new Date(`${item.valido_ate}T12:00:00`).toLocaleDateString('pt-BR')}`
                        : ''}
                    </small>
                  </span>
                  {mostrarSituacao || item.situacao === 'nao_exigido' ? (
                    <span className={`rc-chip rc-chip-${item.situacao}`}>
                      {SITUACAO_ROTULO[item.situacao]}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

function Documentacao({
  item,
  estado,
  documentos,
  onConferir,
}: Readonly<{
  item: ItemRanking;
  estado: EstadoDocumentacao;
  documentos: DocumentoEmpresa[] | null;
  onConferir: () => void;
}>) {
  if (estado.estado === 'parado') {
    return (
      <button type="button" className="ui-btn ui-btn-ghost ui-btn-small" onClick={onConferir}>
        Conferir documentação
      </button>
    );
  }
  if (estado.estado === 'lendo') {
    return <p className="rc-lendo">O Hexa está lendo o edital para conferir a habilitação…</p>;
  }
  const resumo = conferirDocumentacao({
    documentos: documentos ?? [],
    encerramento: item.data_encerramento_proposta,
    fatos: estado.fatos,
    hoje: new Date(),
  });
  return (
    <details className="rc-docs-caixa">
      <summary>
        <strong>Documentação de habilitação</strong>
        {documentos ? (
          <span className={resumo.pendentes ? 'rc-resumo-pendente' : 'rc-resumo-ok'}>
            {resumo.pendentes
              ? `${resumo.prontos} em dia · ${resumo.pendentes} a conferir ou providenciar`
              : 'Tudo em dia'}
          </span>
        ) : (
          <span>O que o edital costuma pedir</span>
        )}
      </summary>
      <ListaDocumentos itens={resumo.itens} mostrarSituacao={documentos !== null} />
      <p className="rc-dica">
        {estado.fatos === null
          ? 'Não foi possível ler os arquivos deste edital; a lista mostra o que a lei costuma exigir. '
          : ''}
        Confira sempre no edital oficial.{' '}
        {documentos !== null ? <Link href="/documentos">Atualizar meus documentos</Link> : null}
      </p>
    </details>
  );
}

function Cartao({
  item,
  faixa,
  experiencia,
  estado,
  documentos,
  onConferir,
}: Readonly<{
  item: ItemRanking;
  faixa: EstadoFaixaHistorica;
  experiencia: EstadoExperiencia | null;
  estado: EstadoDocumentacao;
  documentos: DocumentoEmpresa[] | null;
  onConferir: () => void;
}>) {
  const motivos = motivosDaRecomendacao(item.analise);
  const atencoes = atencoesDaRecomendacao(item.analise);
  const local = [item.municipio_nome, item.uf].filter(Boolean).join('/');
  return (
    <li className="rc-cartao">
      <div className="rc-topo">
        <span className="rc-posicao" aria-label={`Posição ${item.posicao}`}>
          {item.posicao}
        </span>
        <div className="rc-titulo">
          <Link href={`/radar/${item.id}`}>{item.titulo ?? 'Edital sem título'}</Link>
          <small>{[item.orgao, local, item.modalidade].filter(Boolean).join(' · ')}</small>
        </div>
        <Nota valor={item.analise.nota} />
      </div>

      <dl className="rc-numeros">
        <div>
          <dt>Valor estimado</dt>
          <dd>{moeda(item.valor_estimado)}</dd>
        </div>
        <div>
          <dt>Valor provável</dt>
          <dd>{moeda(item.analise.valor_provavel)}</dd>
        </div>
        <div>
          <dt>Lucro estimado</dt>
          <dd>{moeda(item.analise.lucro_estimado)}</dd>
        </div>
        <div>
          <dt>Propostas</dt>
          <dd>{prazoCurto(item.data_encerramento_proposta)}</dd>
        </div>
      </dl>

      <FaixaHistorica faixa={faixa} />
      {experiencia ? <ExperienciaEmpresa experiencia={experiencia} /> : null}

      <div className="rc-motivos">
        {motivos.length ? (
          <div>
            <span className="rc-rotulo">Por que o Hexa indica</span>
            <ul>
              {motivos.map((motivo) => (
                <li key={motivo}>{motivo}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {atencoes.length ? (
          <div className="rc-atencao">
            <span className="rc-rotulo">Atenção</span>
            <ul>
              {atencoes.map((texto) => (
                <li key={texto}>{texto}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <Documentacao item={item} estado={estado} documentos={documentos} onConferir={onConferir} />

      <div className="rc-acoes">
        <Link className="ui-btn ui-btn-small" href={`/radar/${item.id}#analise-ia`}>
          Análise completa do Hexa
        </Link>
        <Link className="ui-btn ui-btn-ghost ui-btn-small" href={`/radar/${item.id}`}>
          Abrir edital
        </Link>
        {item.url_origem && /^https?:\/\//.test(item.url_origem) ? (
          <a
            className="ui-btn ui-btn-ghost ui-btn-small"
            href={item.url_origem}
            target="_blank"
            rel="noreferrer"
          >
            Fonte oficial ↗
          </a>
        ) : null}
      </div>
    </li>
  );
}

/** O que do perfil entrou na escolha, para a pessoa conferir a base das indicações. */
function baseDoPerfil(ranking: RankingResposta): string {
  const perfil = ranking.perfil_aplicado;
  const partes: string[] = [];
  const temas = [...(perfil.segmentos ?? []), ...(perfil.itens ?? []), ...perfil.palavras];
  if (temas.length) {
    partes.push(
      `${temas.slice(0, 6).join(', ')}${temas.length > 6 ? ` e mais ${temas.length - 6}` : ''}`,
    );
  }
  if (perfil.ufs.length) partes.push(`estados ${perfil.ufs.join(', ')}`);
  if (perfil.valor_min !== null || perfil.valor_max !== null) {
    partes.push(
      `valor ${perfil.valor_min !== null ? `de ${moeda(perfil.valor_min)}` : ''}${
        perfil.valor_max !== null ? ` até ${moeda(perfil.valor_max)}` : ''
      }`.replace('valor  até', 'valor até'),
    );
  }
  return partes.length ? partes.join('; ') : 'o seu perfil';
}

/** Lê o edital (a leitura roda no servidor e pode levar alguns segundos) e devolve os fatos. */
async function lerHabilitacao(id: string): Promise<FatoHabilitacao[] | null> {
  for (let tentativa = 0; tentativa < 15; tentativa += 1) {
    const leitura = await api<Leitura>(`/editais/${id}/leitura`).catch(() => null);
    if (!leitura || leitura.estado === 'erro') return null;
    if (leitura.estado === 'pronta') {
      return leitura.fatos
        .filter((fato) => fato.grupo === 'habilitacao')
        .map((fato) => ({ id: fato.id, valor: fato.valor, pagina: fato.pagina }));
    }
    await new Promise((resolve) => setTimeout(resolve, 6000));
  }
  return null;
}

export function RecomendacoesApp({
  comDocumentos,
  comExperiencia,
}: Readonly<{ comDocumentos: boolean; comExperiencia: boolean }>) {
  const [foco, setFoco] = useState<Foco>('interessantes');
  const [ranking, setRanking] = useState<RankingResposta | null>(null);
  const [faixas, setFaixas] = useState<{
    ranking: RankingResposta;
    porId: Record<string, ProjecaoHistorica>;
  } | null>(null);
  const [desempenho, setDesempenho] = useState<{
    ranking: RankingResposta;
    resposta: RespostaDesempenho | null;
  } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [perfil, setPerfil] = useState<PerfilRadar | null>(null);
  const [documentos, setDocumentos] = useState<DocumentoEmpresa[] | null>(null);
  const [docs, setDocs] = useState<Record<string, EstadoDocumentacao>>({});

  // Cada edital é lido uma vez só (trocar o foco não lê de novo).
  const iniciados = useRef(new Set<string>());
  const conferir = useCallback((id: string) => {
    if (iniciados.current.has(id)) return;
    iniciados.current.add(id);
    setDocs((atual) => ({ ...atual, [id]: { estado: 'lendo' } }));
    void lerHabilitacao(id).then((fatos) =>
      setDocs((atual) => ({ ...atual, [id]: { estado: 'pronto', fatos } })),
    );
  }, []);

  useEffect(() => {
    void api<{ perfil: PerfilRadar }>('/radar/perfil')
      .then((resposta) => setPerfil(resposta.perfil))
      .catch(() => undefined);
    if (comDocumentos) {
      void api<{ data: DocumentoEmpresa[] }>('/empresa/documentos')
        .then((resposta) => setDocumentos(resposta.data))
        .catch(() => setDocumentos(null));
    }
  }, [comDocumentos]);

  useEffect(() => {
    let ativo = true;
    setCarregando(true);
    setErro(null);
    const consulta = new URLSearchParams({
      foco,
      usar_perfil: 'true',
      limite: String(LIMITE),
      situacao_prazo: 'abertas',
    });
    api<RankingResposta>(`/analise/ranking?${consulta.toString()}`)
      .then((resposta) => {
        if (!ativo) return;
        setRanking(resposta);
        for (const item of resposta.itens.slice(0, CONFERIR_AUTOMATICO)) conferir(item.id);
      })
      .catch((cause: unknown) => {
        if (ativo) setErro(errorText(cause));
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [foco, conferir]);

  // A consulta histórica é independente da nota. Falhas não bloqueiam a lista,
  // e o vínculo com a resposta evita exibir dados de uma consulta anterior.
  useEffect(() => {
    if (!ranking?.itens.length) return;
    let ativo = true;
    const controller = new AbortController();
    const params = new URLSearchParams({ ids: ranking.itens.map((item) => item.id).join(',') });
    void api<RespostaProjecoes>(`/analise/projecoes?${params.toString()}`, {
      signal: controller.signal,
    })
      .then(({ data }) => {
        if (ativo)
          setFaixas({
            ranking,
            porId: Object.fromEntries(data.map((item) => [item.edital_id, item.projecao])),
          });
      })
      .catch(() => {
        if (ativo) setFaixas({ ranking, porId: {} });
      });
    return () => {
      ativo = false;
      controller.abort();
    };
  }, [ranking]);

  function faixaDoEdital(id: string): EstadoFaixaHistorica {
    if (!faixas || faixas.ranking !== ranking) return { estado: 'carregando' };
    const projecao = faixas.porId[id];
    return projecao ? { estado: 'pronto', projecao } : { estado: 'indisponivel' };
  }

  // Consulta independente, apenas na área empresarial. Não muda a análise nem a ordenação.
  useEffect(() => {
    if (!comExperiencia || !ranking?.itens.length) return;
    let ativo = true;
    const controller = new AbortController();
    const params = new URLSearchParams({ ids: ranking.itens.map((item) => item.id).join(',') });
    void api<RespostaDesempenho>(`/analise/desempenho-empresa?${params.toString()}`, {
      signal: controller.signal,
    })
      .then((resposta) => {
        if (ativo) setDesempenho({ ranking, resposta });
      })
      .catch(() => {
        if (ativo) setDesempenho({ ranking, resposta: null });
      });
    return () => {
      ativo = false;
      controller.abort();
    };
  }, [ranking, comExperiencia]);

  function experienciaDoEdital(id: string): EstadoExperiencia | null {
    if (!comExperiencia) return null;
    if (!desempenho || desempenho.ranking !== ranking) return { estado: 'carregando' };
    const resposta = desempenho.resposta;
    if (resposta?.estado === 'sem_empresa') return { estado: 'sem_empresa' };
    const resultado = resposta?.data.find((item) => item.edital_id === id);
    return resultado ? { estado: 'pronto', resultado } : { estado: 'indisponivel' };
  }

  // Só depois do ranking, que traz os nichos liberados para a pessoa.
  const lacunas =
    perfil && ranking
      ? lacunasDoPerfil({
          ufs: perfil.ufs,
          palavras: perfil.palavras_interesse,
          segmentos: perfil.segmentos,
          itens: perfil.itens,
          valor_min: perfil.valor_min,
          valor_max: perfil.valor_max,
          nichos: ranking.nichos,
        })
      : [];

  return (
    <div className="rc-pagina">
      {lacunas.length ? (
        <Alert kind="info">
          Para o Hexa acertar mais, complete no perfil: {lacunas.join('; ')}.{' '}
          <Link href="/radar">Completar o perfil</Link>
          {comDocumentos ? (
            <>
              {' '}
              ou <Link href="/perfil-empresa">responder o questionário da empresa</Link>
            </>
          ) : null}
          .
        </Alert>
      ) : null}

      <div className="rc-barra">
        <div className="rc-focos" role="group" aria-label="O que priorizar">
          {FOCOS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={foco === item.id}
              className={foco === item.id ? 'is-ativo' : ''}
              onClick={() => setFoco(item.id)}
            >
              {item.rotulo}
            </button>
          ))}
        </div>
        <Link className="ui-btn ui-btn-ghost ui-btn-small" href="/radar">
          Buscar manualmente
        </Link>
      </div>

      {erro ? <Alert kind="error">{erro}</Alert> : null}

      {carregando && !ranking ? (
        <p className="rc-lendo">O Hexa está separando as melhores licitações para o seu perfil…</p>
      ) : null}

      {ranking && !ranking.perfil_aplicado.usado ? (
        <Alert kind="info">
          Sem perfil preenchido, o Hexa ainda não personaliza: estas são as melhores licitações
          abertas no geral. <Link href="/radar">Preencher o perfil</Link>
        </Alert>
      ) : null}

      {ranking?.perfil_aplicado.usado ? (
        <p className="rc-dica">Indicações feitas com: {baseDoPerfil(ranking)}.</p>
      ) : null}

      {ranking ? (
        <>
          {ranking.itens.length ? (
            <p className="rc-dica">
              {`${ranking.itens.length} melhores entre ${ranking.total_candidatos} licitações abertas do seu perfil.`}
            </p>
          ) : null}
          {ranking.aviso ? (
            <details className="rc-como">
              <summary>Como o Hexa calcula a nota e o lucro</summary>
              <p>{ranking.aviso}</p>
            </details>
          ) : null}
          {ranking.itens.length ? (
            <ol className={`rc-lista${carregando ? ' is-carregando' : ''}`}>
              {ranking.itens.map((item) => (
                <Cartao
                  key={item.id}
                  item={item}
                  faixa={faixaDoEdital(item.id)}
                  experiencia={experienciaDoEdital(item.id)}
                  estado={docs[item.id] ?? { estado: 'parado' }}
                  documentos={comDocumentos ? documentos : null}
                  onConferir={() => conferir(item.id)}
                />
              ))}
            </ol>
          ) : (
            <Empty>
              Nenhuma licitação aberta combina com o seu perfil agora. Amplie os estados ou as
              palavras no <Link href="/radar">perfil</Link>, ou busque manualmente no Alerta de
              Licitações.
            </Empty>
          )}
        </>
      ) : null}
    </div>
  );
}
