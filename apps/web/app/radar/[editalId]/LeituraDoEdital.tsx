'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { GRUPOS_FATO, type AlertaDoEdital, type FatoDoEdital } from '@licitecomigo/shared';
import { api, errorText } from '../../../lib/api';
import { Alert, Badge } from '../../components/ui';
import { enderecoPublicado, localizarEvidencia, type DestinoDaLeitura } from './leitura-lib';
import './leitura.css';

type DocumentoLido = {
  chave: string;
  nome: string;
  tipo: string | null;
  url: string;
  estado: 'lido' | 'formato' | 'grande' | 'sem_texto' | 'falhou';
  paginas: number;
  motivo: string | null;
};
type Dados = {
  gerado_em: string;
  completa?: boolean;
  documentos_publicados?: number | undefined;
  documentos_selecionados?: number | undefined;
  documentos: DocumentoLido[];
  fatos: FatoDoEdital[];
  alertas: AlertaDoEdital[];
};
export type EstadoDaLeitura =
  { s: 'lendo' } | { s: 'erro'; mensagem: string } | { s: 'pronta'; dados: Dados };

const ESPERA_MS = 3000;
const TENTATIVAS = 60;

/**
 * Lê os documentos do edital sozinho: pede ao servidor e confere a cada poucos segundos
 * até ficar pronto. Recomeça quando `versao` muda (itens e documentos novos).
 */
export function useLeitura(editalId: string, ativo: boolean, versao: string) {
  const [estado, setEstado] = useState<EstadoDaLeitura>({ s: 'lendo' });
  const [rodada, setRodada] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!ativo) return;
    let vivo = true;
    let tentativa = 0;
    setEstado({ s: 'lendo' });
    const consultar = async () => {
      try {
        const resposta = await api<{ estado: 'lendo' | 'erro' | 'pronta' } & Partial<Dados>>(
          `/editais/${editalId}/leitura`,
        );
        if (!vivo) return;
        if (resposta.estado === 'pronta') {
          setEstado({
            s: 'pronta',
            dados: {
              gerado_em: resposta.gerado_em ?? '',
              completa: resposta.completa === true,
              documentos_publicados: resposta.documentos_publicados,
              documentos_selecionados: resposta.documentos_selecionados,
              documentos: resposta.documentos ?? [],
              fatos: resposta.fatos ?? [],
              alertas: resposta.alertas ?? [],
            },
          });
          return;
        }
        if (resposta.estado === 'erro') {
          setEstado({ s: 'erro', mensagem: 'Não foi possível ler os documentos agora.' });
          return;
        }
        tentativa += 1;
        if (tentativa >= TENTATIVAS) {
          setEstado({ s: 'erro', mensagem: 'A leitura está demorando mais que o normal.' });
          return;
        }
        timer.current = setTimeout(() => void consultar(), ESPERA_MS);
      } catch (causa) {
        if (vivo) setEstado({ s: 'erro', mensagem: errorText(causa) });
      }
    };
    void consultar();
    return () => {
      vivo = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [editalId, ativo, versao, rodada]);

  const tentarDeNovo = useCallback(() => setRodada((valor) => valor + 1), []);
  return { estado, tentarDeNovo };
}

function Aguarde({ texto }: Readonly<{ texto: string }>) {
  return (
    <p className="lt-aguarde" role="status">
      <span className="lt-ponto" aria-hidden="true" />
      {texto}
    </p>
  );
}

/** Avisos e dados que o edital traz, com a página de onde saíram. */
export function DadosDoEdital({
  estado,
  buscando,
  tentarDeNovo,
  abrirEvidencia,
}: Readonly<{
  estado: EstadoDaLeitura;
  buscando: boolean;
  tentarDeNovo: () => void;
  abrirEvidencia?: (destino: DestinoDaLeitura) => void;
}>) {
  if (buscando) return <Aguarde texto="Buscando os documentos do edital…" />;
  if (estado.s === 'lendo') return <Aguarde texto="Lendo os documentos do edital…" />;
  if (estado.s === 'erro') {
    return (
      <div className="lt-erro">
        <Alert kind="error">{estado.mensagem}</Alert>
        <button type="button" className="ui-btn ui-btn-ghost ui-btn-small" onClick={tentarDeNovo}>
          Tentar de novo
        </button>
      </div>
    );
  }
  const { fatos, alertas, documentos, completa, documentos_publicados, documentos_selecionados } =
    estado.dados;
  const parcial =
    completa !== true || documentos.some((doc) => doc.estado !== 'lido' || doc.motivo);
  const aviso = parcial ? (
    <div className="lt-cobertura">
      <Alert kind="info">
        Leitura parcial ou não confirmada.{' '}
        {documentos_selecionados !== undefined && documentos_publicados !== undefined
          ? `${documentos_selecionados} de ${documentos_publicados} documentos selecionados. `
          : ''}
        A ausência de uma exigência aqui não significa dispensa. Confira os documentos oficiais e
        anexos antes de decidir.
      </Alert>
    </div>
  ) : null;
  if (!fatos.length) {
    return (
      <div className="lt">
        {aviso}
        <p className="lt-vazio">
          {documentos.some((doc) => doc.estado === 'lido')
            ? 'Nenhuma exigência foi identificada automaticamente no texto analisado.'
            : 'Nenhum documento do edital pôde ser lido.'}
        </p>
      </div>
    );
  }
  const grupos = Object.entries(GRUPOS_FATO)
    .map(([grupo, info]) => ({
      grupo,
      titulo: info.titulo,
      ordem: info.ordem,
      fatos: fatos.filter((fato) => fato.grupo === grupo),
    }))
    .filter((grupo) => grupo.fatos.length)
    .sort((a, b) => a.ordem - b.ordem);

  return (
    <div className="lt">
      {aviso}
      {alertas.length ? (
        <ul className="lt-atencao" aria-label="Atenção">
          {alertas.map((alerta) => (
            <li key={alerta.id}>{alerta.texto}</li>
          ))}
        </ul>
      ) : null}
      {grupos.map((grupo) => (
        <section key={grupo.grupo} className="lt-grupo">
          <h3>{grupo.titulo}</h3>
          <ul>
            {grupo.fatos.map((fato) => (
              <li key={fato.id} className="lt-fato">
                <div className="lt-fato-topo">
                  <span>{fato.rotulo}</span>
                  <strong>{fato.valor}</strong>
                </div>
                <details>
                  <summary>
                    {fato.documento} · pág. {fato.pagina}
                  </summary>
                  <blockquote>{fato.trecho}</blockquote>
                  {abrirEvidencia ? (
                    <AbrirEvidencia fato={fato} documentos={documentos} abrir={abrirEvidencia} />
                  ) : null}
                </details>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function AbrirEvidencia({
  fato,
  documentos,
  abrir,
}: Readonly<{
  fato: FatoDoEdital;
  documentos: DocumentoLido[];
  abrir: (destino: DestinoDaLeitura) => void;
}>) {
  const destino = localizarEvidencia(documentos, fato);
  if (!destino) return null;
  return (
    <button
      type="button"
      className="ui-btn ui-btn-ghost ui-btn-small lt-abrir-evidencia"
      onClick={() => abrir(destino)}
    >
      Conferir página {destino.pagina} no documento
    </button>
  );
}

function TextoDoDocumento({
  editalId,
  chave,
  destino,
}: Readonly<{
  editalId: string;
  chave: string;
  destino?: DestinoDaLeitura | null;
}>) {
  const [paginas, setPaginas] = useState<Array<{ numero: number; texto: string }> | null>(null);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [pularPara, setPularPara] = useState(0);
  const [rodada, setRodada] = useState(0);
  const paginaRef = useRef<HTMLDivElement>(null);
  const alvoRef = useRef<number | null>(null);

  useEffect(() => {
    let vivo = true;
    setErro('');
    setPaginas(null);
    api<{ paginas: Array<{ numero: number; texto: string }> }>(
      `/editais/${editalId}/leitura/${chave}`,
    )
      .then((resposta) => vivo && setPaginas(resposta.paginas))
      .catch((causa: unknown) => vivo && setErro(errorText(causa)));
    return () => {
      vivo = false;
    };
  }, [editalId, chave, rodada]);

  useEffect(() => {
    if (!destino || destino.chave !== chave) return;
    alvoRef.current = destino.pagina;
    setBusca('');
    setPularPara(destino.pagina);
  }, [destino, chave]);

  const termo = busca.trim().toLowerCase();
  // A página referenciada só é uma evidência quando o próprio arquivo a contém.
  useEffect(() => {
    if (!paginas || termo || alvoRef.current === null) return;
    const numero = alvoRef.current;
    const alvo = paginaRef.current?.querySelector<HTMLHeadingElement>(`[data-pagina="${numero}"]`);
    if (alvo) {
      alvoRef.current = null;
      alvo.focus({ preventScroll: true });
      alvo.scrollIntoView({ block: 'nearest' });
    }
  }, [paginas, termo, pularPara, destino]);

  if (erro) {
    return (
      <div className="lt-erro">
        <Alert kind="error">{erro}</Alert>
        <button
          type="button"
          className="ui-btn ui-btn-ghost ui-btn-small"
          onClick={() => setRodada((n) => n + 1)}
        >
          Tentar abrir de novo
        </button>
      </div>
    );
  }
  if (!paginas) return <Aguarde texto="Abrindo…" />;
  const visiveis = termo
    ? paginas.filter((pagina) => pagina.texto.toLowerCase().includes(termo))
    : paginas;

  const irPara = (numero: number) => {
    if (!numero) return;
    alvoRef.current = numero;
    setPularPara(numero);
    setBusca('');
    // O mesmo número pode ser selecionado novamente após rolar manualmente.
    if (!termo) {
      const alvo = paginaRef.current?.querySelector<HTMLHeadingElement>(
        `[data-pagina="${numero}"]`,
      );
      if (alvo) {
        alvoRef.current = null;
        alvo.focus({ preventScroll: true });
        alvo.scrollIntoView({ block: 'nearest' });
      }
    }
  };

  return (
    <div className="lt-texto">
      <div className="lt-navegacao">
        <input
          type="search"
          value={busca}
          onChange={(evento) => {
            setBusca(evento.target.value);
            alvoRef.current = null;
            setPularPara(0);
          }}
          placeholder="Procurar no documento"
          aria-label="Procurar no documento"
        />
        <label>
          Ir para a página
          <select
            aria-label="Ir para a página"
            value={pularPara}
            onChange={(evento) => irPara(Number(evento.target.value))}
          >
            <option value={0}>Escolher</option>
            {paginas.map((pagina) => (
              <option key={pagina.numero} value={pagina.numero}>
                {pagina.numero}
              </option>
            ))}
          </select>
        </label>
      </div>
      {termo ? (
        <small role="status">
          {visiveis.length} {visiveis.length === 1 ? 'página encontrada' : 'páginas encontradas'}
        </small>
      ) : null}
      {termo && !visiveis.length ? (
        <p className="lt-vazio">
          Nenhum resultado no texto disponível. Confira o documento original.
        </p>
      ) : null}
      <div className="lt-paginas" ref={paginaRef}>
        {visiveis.map((pagina) => (
          <section key={pagina.numero}>
            <h4 data-pagina={pagina.numero} tabIndex={-1}>
              Página {pagina.numero}
            </h4>
            <p>{realcar(pagina.texto, termo)}</p>
          </section>
        ))}
      </div>
    </div>
  );
}

function realcar(texto: string, termo: string) {
  if (!termo) return texto;
  const partes: Array<string | { marca: string }> = [];
  const minusculo = texto.toLowerCase();
  let inicio = 0;
  for (
    let achou = minusculo.indexOf(termo);
    achou !== -1;
    achou = minusculo.indexOf(termo, inicio)
  ) {
    if (achou > inicio) partes.push(texto.slice(inicio, achou));
    partes.push({ marca: texto.slice(achou, achou + termo.length) });
    inicio = achou + termo.length;
  }
  partes.push(texto.slice(inicio));
  return partes.map((parte, indice) =>
    typeof parte === 'string' ? parte : <mark key={indice}>{parte.marca}</mark>,
  );
}

type DocumentoPublicado = {
  id: string;
  tipo?: string | null;
  nome_arquivo?: string | null;
  url?: string | null;
};

/** Documentos do edital: o texto abre aqui mesmo. */
export function DocumentosDoEdital({
  editalId,
  estado,
  publicados,
  destino,
}: Readonly<{
  editalId: string;
  estado: EstadoDaLeitura;
  publicados: DocumentoPublicado[];
  destino?: DestinoDaLeitura | null;
}>) {
  const [aberto, setAberto] = useState<string | null>(null);
  useEffect(() => {
    if (destino) setAberto(destino.chave);
  }, [destino]);

  if (!publicados.length) return <p className="lt-vazio">Nenhum documento publicado.</p>;
  const lidos = estado.s === 'pronta' ? estado.dados.documentos : [];

  return (
    <ul className="lt-docs">
      {lidos.map((doc) => (
        <li key={doc.chave} className="lt-doc">
          <div className="lt-doc-topo">
            <strong>{doc.nome}</strong>
            <div className="lt-doc-acoes">
              <LinkPublicado url={doc.url} />
              {doc.estado === 'lido' ? (
                <button
                  type="button"
                  className="ui-btn ui-btn-ghost ui-btn-small"
                  aria-expanded={aberto === doc.chave}
                  onClick={() => setAberto(aberto === doc.chave ? null : doc.chave)}
                >
                  {aberto === doc.chave ? 'Fechar' : 'Ler aqui'}
                </button>
              ) : (
                <Badge tone="warn">Não lido</Badge>
              )}
            </div>
          </div>
          <small>
            {doc.tipo ?? 'Documento'}
            {doc.estado === 'lido'
              ? ` · ${doc.paginas} ${doc.paginas === 1 ? 'página' : 'páginas'}`
              : ''}
            {doc.motivo ? ` · ${doc.motivo}` : ''}
          </small>
          {aberto === doc.chave ? (
            <TextoDoDocumento
              key={`${editalId}-${doc.chave}`}
              editalId={editalId}
              chave={doc.chave}
              destino={destino?.chave === doc.chave ? destino : null}
            />
          ) : null}
        </li>
      ))}
      {estado.s !== 'pronta' ? (
        <li className="lt-doc">
          {estado.s === 'lendo' ? (
            <Aguarde texto={`Lendo ${publicados.length} documento(s)…`} />
          ) : (
            <Alert kind="info">
              A leitura automática não está disponível. Os arquivos de origem continuam acessíveis
              abaixo.
            </Alert>
          )}
        </li>
      ) : null}
      {outrosPublicados(publicados, lidos).map((doc) => (
        <li key={doc.id} className="lt-doc lt-doc-fora">
          <div className="lt-doc-topo">
            <strong>{doc.nome_arquivo ?? doc.tipo ?? 'Documento'}</strong>
            <LinkPublicado url={doc.url} />
          </div>
          <small>
            {doc.tipo ?? 'Anexo'} ·{' '}
            {estado.s === 'pronta'
              ? 'Não selecionado para leitura automática'
              : 'Leitura ainda não disponível'}
          </small>
        </li>
      ))}
    </ul>
  );
}

function LinkPublicado({ url }: Readonly<{ url: string | null | undefined }>) {
  const href = enderecoPublicado(url);
  return href ? (
    <a
      className="ui-btn ui-btn-ghost ui-btn-small"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      Abrir arquivo original ↗
    </a>
  ) : (
    <small>Link indisponível</small>
  );
}

/** Publicados que a leitura não pegou (comprovantes, avisos): ficam só com o link. */
function outrosPublicados(publicados: DocumentoPublicado[], lidos: DocumentoLido[]) {
  const urls = new Set(lidos.map((doc) => doc.url));
  return publicados.filter((doc) => !doc.url || !urls.has(doc.url));
}
