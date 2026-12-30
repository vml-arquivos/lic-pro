import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import {
  alertasDosFatos,
  extrairFatos,
  type AlertaDoEdital,
  type FatoDoEdital,
  type PaginaLida,
} from '@licitecomigo/shared';
import { PublicRateLimiter } from './auth-public.js';
import type { CacheCompartilhado } from './cache-compartilhado.js';
import { withTenant } from './db.js';
import { authContext, sendDatabaseUnavailable } from './request-context.js';
import { limparPagina, semMarcas } from './texto-legivel.js';
import { ehZip, pdfsDoZip } from './zip-leitura.js';

/**
 * Leitura dos documentos do edital (PDF publicado no PNCP).
 *
 * O servidor baixa os arquivos, tira o texto e extrai prazos, garantia, amostra, visita e
 * habilitação. O resultado fica em memória (poucas horas) e a tela consulta até ficar pronto.
 * Só baixa de endereços do PNCP. Arquivo que não é PDF ou não tem texto é listado como não lido.
 */

export type DocumentoParaLer = {
  tipo: string | null;
  nome: string | null;
  url: string;
  /** Data de publicação ou versão informada pela fonte: muda quando o anexo é substituído. */
  versao?: string | null;
};

export type EstadoDoDocumento = 'lido' | 'formato' | 'grande' | 'sem_texto' | 'falhou';

export type DocumentoLido = {
  chave: string;
  nome: string;
  tipo: string | null;
  url: string;
  estado: EstadoDoDocumento;
  paginas: number;
  motivo: string | null;
};

export type Leitura = {
  gerado_em: string;
  documentos: DocumentoLido[];
  fatos: FatoDoEdital[];
  alertas: AlertaDoEdital[];
};

type Guardado = Leitura & {
  textos: Map<string, string[]>;
  assinatura: string;
  /** Toda a seleção pôde ser lida, sem páginas omitidas. */
  completa: boolean;
  /** Só falhas transitórias merecem nova tentativa em poucos minutos. */
  falha_transitoria?: boolean;
};

export type LeitorDePdf = (bytes: Uint8Array) => Promise<string[]>;

const MAX_DOCUMENTOS = 5;
const MAX_BYTES = 15 * 1024 * 1024;
const MAX_PAGINAS = 300;
const MAX_CARACTERES_POR_DOCUMENTO = 120_000;
const VALIDADE_MS = 6 * 60 * 60_000;
const ESPERA_APOS_ERRO_MS = 2 * 60_000;
/** Leitura com algum documento que não baixou: tenta de novo logo. */
const VALIDADE_INCOMPLETA_MS = 3 * 60_000;
const RETENCAO_COMPARTILHADA_MS = 24 * 60 * 60_000;
const MAX_NA_MEMORIA = 30;

export const chaveDoDocumento = (url: string): string =>
  createHash('sha256').update(url).digest('hex').slice(0, 12);

/** Sobe quando a forma de ler muda, para as leituras guardadas antes serem refeitas. */
const VERSAO_DA_LEITURA = 'v3-evidencias-zip';

const assinaturaDe = (documentos: readonly DocumentoParaLer[]): string =>
  createHash('sha256')
    .update(
      VERSAO_DA_LEITURA +
        '|' +
        documentos.map((doc) => `${doc.url}#${doc.versao ?? ''}#${doc.nome ?? ''}`).join('|'),
    )
    .digest('hex')
    .slice(0, 16);

/** Só baixa do PNCP. */
export function urlDoPncp(url: string): boolean {
  try {
    const endereco = new URL(url);
    return (
      endereco.protocol === 'https:' &&
      (endereco.hostname === 'pncp.gov.br' || endereco.hostname.endsWith('.pncp.gov.br'))
    );
  } catch {
    return false;
  }
}

/**
 * Endereço do PNCP para baixar arquivos. Desde dez/2026 o certificado do PNCP só vale para
 * `www.pncp.gov.br`; os links que a própria API devolve vêm sem o `www` e falhariam no servidor.
 */
export function enderecoParaBaixar(url: string): string {
  try {
    const endereco = new URL(url);
    if (endereco.hostname === 'pncp.gov.br') endereco.hostname = 'www.pncp.gov.br';
    return endereco.toString();
  } catch {
    return url;
  }
}

/** Edital e termo de referência primeiro; comprovantes e avisos ficam de fora. */
export function escolherParaLer(documentos: readonly DocumentoParaLer[]): DocumentoParaLer[] {
  const pontos = (doc: DocumentoParaLer): number => {
    const texto = `${doc.tipo ?? ''} ${doc.nome ?? ''}`.toLowerCase();
    if (/comprovante|publica[çc][ãa]o|aviso de|cota[çc][ãa]o|estudo t[ée]cnico/.test(texto))
      return 9;
    if (/^edital|\bedital\b/.test(texto)) return 0;
    if (/termo de refer|projeto b[aá]sico/.test(texto)) return 1;
    if (/minuta|contrato|ata de registro/.test(texto)) return 2;
    if (/anexo|planilha|modelo/.test(texto)) return 4;
    return 5;
  };
  return documentos
    .filter((doc) => urlDoPncp(doc.url))
    .map((doc, ordem) => ({ doc, ordem, pontos: pontos(doc) }))
    .filter((item) => item.pontos < 9)
    .sort((a, b) => a.pontos - b.pontos || a.ordem - b.ordem)
    .slice(0, MAX_DOCUMENTOS)
    .map((item) => item.doc);
}

/** Lê o texto de cada página de um PDF. */
export const lerPdfComUnpdf: LeitorDePdf = async (bytes) => {
  const { extractText, getDocumentProxy } = await import('unpdf');
  const pdf = await getDocumentProxy(bytes);
  if (pdf.numPages > MAX_PAGINAS) throw new Error('muitas_paginas');
  const { text } = await extractText(pdf, { mergePages: false });
  return Array.isArray(text) ? text : [text];
};

type FalhaDownload = {
  erro: 'grande' | 'falhou';
  motivo: string;
  transitoria: boolean;
  repetir?: boolean;
};
type Download = { bytes: Uint8Array } | FalhaDownload;

async function baixarUmaVez(
  fetchImpl: typeof fetch,
  url: string,
  signal: AbortSignal,
): Promise<Download> {
  const falha = (motivo: string, transitoria = false, repetir = false): FalhaDownload => ({
    erro: 'falhou',
    motivo,
    transitoria,
    repetir,
  });
  const grande: FalhaDownload = {
    erro: 'grande',
    motivo: 'Arquivo superior ao limite de 15 MB.',
    transitoria: false,
  };
  try {
    let destino = enderecoParaBaixar(url);
    let resposta: Response | undefined;
    for (let saltos = 0; saltos <= 3; saltos++) {
      if (!urlDoPncp(destino)) return falha('Redirecionamento para endereço não autorizado.');
      resposta = await fetchImpl(destino, {
        headers: { accept: 'application/pdf,application/zip,*/*', 'user-agent': 'LicitAIPro/1.0' },
        signal,
        redirect: 'manual',
      });
      if (![301, 302, 303, 307, 308].includes(resposta.status)) break;
      const location = resposta.headers.get('location');
      await resposta.body?.cancel().catch(() => undefined);
      if (!location || saltos === 3) return falha('Redirecionamento inválido no PNCP.');
      destino = enderecoParaBaixar(new URL(location, destino).toString());
    }
    if (!resposta) return falha('O PNCP não respondeu.', true, true);
    if (!resposta.ok) {
      const status = resposta.status;
      await resposta.body?.cancel().catch(() => undefined);
      if (status === 404 || status === 410)
        return falha(`Arquivo indisponível na origem (HTTP ${status}).`);
      if (status === 401 || status === 403)
        return falha(`Acesso ao arquivo recusado pela origem (HTTP ${status}).`);
      if (status === 429)
        return falha('O PNCP limitou as consultas (HTTP 429). Tente mais tarde.', true);
      if (status === 408 || status >= 500)
        return falha(
          `Falha temporária no PNCP (HTTP ${status}).`,
          true,
          !resposta.headers.has('retry-after'),
        );
      return falha(`Não foi possível baixar da origem (HTTP ${status}).`);
    }
    if (!resposta.body) return falha('O PNCP retornou um arquivo vazio.', true, true);
    const declarado = Number(resposta.headers.get('content-length') ?? 0);
    if (declarado > MAX_BYTES) {
      await resposta.body.cancel().catch(() => undefined);
      return grande;
    }
    const partes: Uint8Array[] = [];
    let total = 0;
    const leitor = resposta.body.getReader();
    for (let lido = await leitor.read(); !lido.done; lido = await leitor.read()) {
      total += lido.value.byteLength;
      if (total > MAX_BYTES) {
        await leitor.cancel().catch(() => undefined);
        return grande;
      }
      partes.push(lido.value);
    }
    if (total === 0) return falha('O PNCP retornou um arquivo vazio.', true, true);
    const bytes = new Uint8Array(total);
    let posicao = 0;
    for (const parte of partes) {
      bytes.set(parte, posicao);
      posicao += parte.byteLength;
    }
    return { bytes };
  } catch {
    return signal.aborted
      ? falha('Tempo limite excedido ao baixar do PNCP.', true)
      : falha('Falha de conexão com o PNCP.', true, true);
  }
}

/** No máximo duas tentativas dentro do mesmo orçamento de 45 segundos; nunca repete 429. */
async function baixar(fetchImpl: typeof fetch, url: string): Promise<Download> {
  const controller = new AbortController();
  const inicio = Date.now();
  const timer = setTimeout(() => controller.abort(), 45_000);
  try {
    const primeira = await baixarUmaVez(fetchImpl, url, controller.signal);
    if (
      'erro' in primeira &&
      primeira.repetir &&
      Date.now() - inicio < 40_000 &&
      !controller.signal.aborted
    ) {
      await new Promise((resolve) => setTimeout(resolve, 350));
      if (!controller.signal.aborted) return await baixarUmaVez(fetchImpl, url, controller.signal);
    }
    return primeira;
  } finally {
    clearTimeout(timer);
  }
}

const ehPdf = (bytes: Uint8Array): boolean =>
  bytes.length > 4 &&
  bytes[0] === 0x25 &&
  bytes[1] === 0x50 &&
  bytes[2] === 0x44 &&
  bytes[3] === 0x46;

const nomeDe = (doc: DocumentoParaLer): string =>
  doc.nome?.trim() || doc.tipo?.trim() || 'Documento';

function limitar(paginas: string[]): string[] {
  let usado = 0;
  const saida: string[] = [];
  for (const pagina of paginas) {
    const restante = MAX_CARACTERES_POR_DOCUMENTO - usado;
    if (restante <= 0) break;
    const texto = pagina.length > restante ? pagina.slice(0, restante) : pagina;
    saida.push(texto);
    usado += texto.length;
  }
  return saida;
}

/** Baixa e lê os documentos escolhidos. Um por vez, para não pesar na memória. */
export async function lerDocumentos(
  documentos: readonly DocumentoParaLer[],
  {
    fetchImpl = fetch,
    lerPdf = lerPdfComUnpdf,
  }: { fetchImpl?: typeof fetch; lerPdf?: LeitorDePdf } = {},
): Promise<Guardado> {
  const lidos: DocumentoLido[] = [];
  const textos = new Map<string, string[]>();
  const paginasParaFatos: PaginaLida[] = [];
  let falhaTransitoria = false;

  const lerUmPdf = async (
    base: Pick<DocumentoLido, 'chave' | 'nome' | 'tipo' | 'url'>,
    bytes: Uint8Array,
  ) => {
    try {
      const originais = await lerPdf(bytes);
      const limpas = limitar(originais).map(limparPagina);
      const paginas = limpas.map((pagina) => pagina.texto);
      if (!limpas.some((pagina) => semMarcas(pagina.texto).trim().length > 20)) {
        lidos.push({ ...base, estado: 'sem_texto', paginas: 0, motivo: 'PDF sem texto (imagem).' });
        return;
      }
      textos.set(base.chave, paginas);
      limpas.forEach((pagina, indice) => {
        if (pagina.ilegivel) return;
        paginasParaFatos.push({
          documento: base.nome,
          pagina: indice + 1,
          texto: semMarcas(pagina.texto),
        });
      });
      const parcial =
        originais.reduce((total, pagina) => total + pagina.length, 0) >
          MAX_CARACTERES_POR_DOCUMENTO || limpas.some((pagina) => pagina.ilegivel);
      lidos.push({
        ...base,
        estado: 'lido',
        paginas: paginas.length,
        motivo: parcial
          ? 'Leitura parcial: há páginas ilegíveis ou limite de texto atingido.'
          : null,
      });
    } catch (error) {
      if (!(error instanceof Error && error.message === 'muitas_paginas')) falhaTransitoria = true;
      lidos.push({
        ...base,
        estado: error instanceof Error && error.message === 'muitas_paginas' ? 'grande' : 'falhou',
        paginas: 0,
        motivo:
          error instanceof Error && error.message === 'muitas_paginas'
            ? 'Documento muito longo.'
            : 'Não foi possível ler.',
      });
    }
  };
  for (const doc of documentos) {
    const chave = chaveDoDocumento(doc.url);
    const base = { chave, nome: nomeDe(doc), tipo: doc.tipo, url: doc.url };
    const baixado = await baixar(fetchImpl, doc.url);
    if ('erro' in baixado) {
      falhaTransitoria ||= baixado.transitoria;
      lidos.push({
        ...base,
        estado: baixado.erro === 'grande' ? 'grande' : 'falhou',
        paginas: 0,
        motivo: baixado.motivo,
      });
      continue;
    }
    if (ehPdf(baixado.bytes)) {
      await lerUmPdf(base, baixado.bytes);
    } else if (ehZip(baixado.bytes)) {
      try {
        const zip = pdfsDoZip(baixado.bytes);
        for (const pdf of zip.pdfs) {
          await lerUmPdf(
            {
              ...base,
              chave: chaveDoDocumento(`${doc.url}#zip-${pdf.indice}`),
              nome: `${base.nome} / ${pdf.nome}`,
            },
            pdf.bytes,
          );
        }
        if (!zip.pdfs.length || zip.omitidos) {
          lidos.push({
            ...base,
            estado: 'formato',
            paginas: 0,
            motivo: zip.pdfs.length
              ? `ZIP: ${zip.omitidos} arquivo(s) não processado(s) por formato ou limite de segurança.`
              : 'ZIP sem PDF legível dentro dos limites de segurança.',
          });
        }
      } catch {
        lidos.push({
          ...base,
          estado: 'formato',
          paginas: 0,
          motivo: 'ZIP inválido ou fora dos limites de segurança.',
        });
      }
    } else {
      lidos.push({
        ...base,
        estado: 'formato',
        paginas: 0,
        motivo: 'Formato não suportado (PDF ou ZIP com PDF).',
      });
    }
  }

  const fatos = extrairFatos(paginasParaFatos);
  return {
    gerado_em: new Date().toISOString(),
    documentos: lidos,
    fatos,
    alertas: alertasDosFatos(fatos),
    textos,
    assinatura: assinaturaDe(documentos),
    completa: lidos.length > 0 && lidos.every((doc) => doc.estado === 'lido' && !doc.motivo),
    falha_transitoria: falhaTransitoria,
  };
}

type Entrada =
  | { estado: 'lendo'; assinatura: string; inicio: number }
  | {
      estado: 'pronta';
      assinatura: string;
      em: number;
      leitura: Guardado;
      /** Depois de uma releitura pior que a anterior, só tenta de novo a partir daqui. */
      tentarDepoisDe?: number;
      /** Está sendo lida de novo por baixo; esta continua valendo para a tela. */
      atualizando?: boolean;
    }
  | { estado: 'erro'; assinatura: string; em: number };

export type Prioridade = 'alta' | 'baixa';

type Serializado = Omit<Guardado, 'textos'> & { textos: Record<string, string[]> };
const lidosDe = (leitura: Guardado): number =>
  leitura.documentos.filter((doc) => doc.estado === 'lido').length;

/**
 * Guarda as leituras (memória e, se houver, o cache compartilhado) e evita ler o mesmo edital
 * duas vezes ao mesmo tempo. A fila é única, para pesar pouco na memória: quem abriu o edital
 * (prioridade alta) passa na frente do preparo antecipado (prioridade baixa).
 */
export class CacheDeLeitura {
  private readonly entradas = new Map<string, Entrada>();
  private readonly pendentes: Array<{ prioridade: Prioridade; executar: () => Promise<void> }> = [];
  private rodando = false;
  private compartilhado: CacheCompartilhado | null = null;

  constructor(
    private readonly ler: (documentos: readonly DocumentoParaLer[]) => Promise<Guardado>,
    private readonly agora: () => number = Date.now,
  ) {}

  /** Leituras prontas ficam também no cache compartilhado e sobrevivem a um reinício. */
  usarCompartilhado(cache: CacheCompartilhado): void {
    this.compartilhado = cache;
  }

  /** Quantas leituras esperam a vez. */
  get naFila(): number {
    return this.pendentes.length;
  }

  consultar(
    editalId: string,
    documentos: readonly DocumentoParaLer[],
    prioridade: Prioridade = 'alta',
  ): { estado: 'lendo' } | { estado: 'erro' } | { estado: 'pronta'; leitura: Guardado } {
    const assinatura = assinaturaDe(documentos);
    const atual = this.entradas.get(editalId);
    if (atual && atual.assinatura === assinatura) {
      if (atual.estado === 'pronta') {
        const validade =
          (atual.leitura.falha_transitoria ?? !atual.leitura.completa)
            ? VALIDADE_INCOMPLETA_MS
            : VALIDADE_MS;
        if (
          atual.atualizando ||
          this.agora() - atual.em < validade ||
          this.agora() < (atual.tentarDepoisDe ?? 0)
        ) {
          return { estado: 'pronta', leitura: atual.leitura };
        }
      }
      if (atual.estado === 'lendo') {
        if (prioridade === 'alta') this.subir(editalId);
        return { estado: 'lendo' };
      }
      if (atual.estado === 'erro' && this.agora() - atual.em < ESPERA_APOS_ERRO_MS)
        return { estado: 'erro' };
    }
    // Releitura (vencida): a leitura anterior continua valendo se a nova ficar pior.
    const anterior = atual?.estado === 'pronta' && atual.assinatura === assinatura ? atual : null;
    // Com leitura anterior, a tela continua vendo ela enquanto a nova é feita por baixo.
    const trabalho: Entrada = anterior
      ? { ...anterior, atualizando: true }
      : { estado: 'lendo', assinatura, inicio: this.agora() };
    this.entradas.set(editalId, trabalho);
    this.limpar();
    this.empurrar(editalId, prioridade, async () => {
      try {
        const leitura = await this.lerOuReaproveitar(editalId, assinatura, documentos, anterior);
        // Se os anexos mudaram durante a fila (ou a entrada foi removida), ignore esta versão.
        if (this.entradas.get(editalId) !== trabalho) return;
        if (anterior && lidosDe(leitura) < lidosDe(anterior.leitura)) {
          this.entradas.set(editalId, {
            ...anterior,
            atualizando: false,
            tentarDepoisDe: this.agora() + VALIDADE_INCOMPLETA_MS,
          });
          return;
        }
        this.entradas.set(editalId, { estado: 'pronta', assinatura, em: this.agora(), leitura });
      } catch {
        if (this.entradas.get(editalId) !== trabalho) return;
        if (anterior) {
          this.entradas.set(editalId, {
            ...anterior,
            atualizando: false,
            tentarDepoisDe: this.agora() + ESPERA_APOS_ERRO_MS,
          });
          return;
        }
        this.entradas.set(editalId, { estado: 'erro', assinatura, em: this.agora() });
      }
    });
    return anterior ? { estado: 'pronta', leitura: anterior.leitura } : { estado: 'lendo' };
  }

  private async lerOuReaproveitar(
    editalId: string,
    assinatura: string,
    documentos: readonly DocumentoParaLer[],
    anterior: { em: number } | null,
  ): Promise<Guardado> {
    const chave = `leitura:${editalId}:${assinatura}`;
    if (this.compartilhado && !anterior) {
      const salva = await this.compartilhado.ler<Serializado>(chave);
      if (
        salva &&
        !(salva.valor.falha_transitoria ?? !salva.valor.completa) &&
        this.agora() - salva.em < VALIDADE_MS
      ) {
        return { ...salva.valor, textos: new Map(Object.entries(salva.valor.textos)) };
      }
    }
    const leitura = await this.ler(documentos);
    if (this.compartilhado && !(leitura.falha_transitoria ?? !leitura.completa)) {
      const { textos, ...resto } = leitura;
      await this.compartilhado
        .gravar<Serializado>(
          chave,
          {
            valor: { ...resto, textos: Object.fromEntries(textos) },
            em: this.agora(),
            parcial: !leitura.completa,
            tentarDepoisDe: 0,
          },
          RETENCAO_COMPARTILHADA_MS,
        )
        .catch(() => undefined);
    }
    return leitura;
  }

  private empurrar(editalId: string, prioridade: Prioridade, executar: () => Promise<void>): void {
    const tarefa = { prioridade, executar, editalId } as {
      prioridade: Prioridade;
      executar: () => Promise<void>;
      editalId: string;
    };
    if (prioridade === 'alta') {
      const primeiraBaixa = this.pendentes.findIndex((item) => item.prioridade === 'baixa');
      if (primeiraBaixa === -1) this.pendentes.push(tarefa);
      else this.pendentes.splice(primeiraBaixa, 0, tarefa);
    } else this.pendentes.push(tarefa);
    void this.bombear();
  }

  /** Quem abriu o edital agora passa na frente do preparo antecipado. */
  private subir(editalId: string): void {
    const indice = this.pendentes.findIndex(
      (item) =>
        (item as { editalId?: string }).editalId === editalId && item.prioridade === 'baixa',
    );
    if (indice === -1) return;
    const [tarefa] = this.pendentes.splice(indice, 1);
    if (!tarefa) return;
    tarefa.prioridade = 'alta';
    const primeiraBaixa = this.pendentes.findIndex((item) => item.prioridade === 'baixa');
    if (primeiraBaixa === -1) this.pendentes.push(tarefa);
    else this.pendentes.splice(primeiraBaixa, 0, tarefa);
  }

  private async bombear(): Promise<void> {
    if (this.rodando) return;
    this.rodando = true;
    try {
      for (let proxima = this.pendentes.shift(); proxima; proxima = this.pendentes.shift()) {
        await proxima.executar().catch(() => undefined);
      }
    } finally {
      this.rodando = false;
    }
  }

  /** Texto já lido de um edital (vazio se ainda não ficou pronto). */
  textoLido(editalId: string): string {
    const atual = this.entradas.get(editalId);
    if (atual?.estado !== 'pronta') return '';
    return [...atual.leitura.textos.values()].map((paginas) => paginas.join('\n')).join('\n\n');
  }

  paginasLidas(editalId: string, documentos: readonly DocumentoParaLer[]) {
    const atual = this.entradas.get(editalId);
    if (atual?.estado !== 'pronta' || atual.assinatura !== assinaturaDe(documentos)) return [];
    return atual.leitura.documentos.flatMap((doc) =>
      (atual.leitura.textos.get(doc.chave) ?? []).flatMap((texto, indice) =>
        texto.trim() ? [{ documento: doc.nome, pagina: indice + 1, texto }] : [],
      ),
    );
  }

  paginas(
    editalId: string,
    chave: string,
    documentos?: readonly DocumentoParaLer[],
  ): string[] | null {
    const atual = this.entradas.get(editalId);
    return atual?.estado === 'pronta' &&
      (!documentos || atual.assinatura === assinaturaDe(documentos))
      ? (atual.leitura.textos.get(chave) ?? null)
      : null;
  }

  private limpar(): void {
    while (this.entradas.size > MAX_NA_MEMORIA) {
      const mais_antiga = this.entradas.keys().next().value as string | undefined;
      if (mais_antiga === undefined) break;
      this.entradas.delete(mais_antiga);
    }
  }
}

/** Mesma memória usada pela rota de leitura e pela documentação técnica. */
export const leituras = new CacheDeLeitura((documentos) => lerDocumentos(documentos));

type Deps = {
  pool: Pool | undefined;
  cache?: CacheDeLeitura;
};

/** Documentos visíveis ao cliente já submetido ao contexto RLS. */
export async function documentosDoEdital(
  client: PoolClient,
  id: string,
): Promise<{ fonte: string; documentos: DocumentoParaLer[]; total: number } | null> {
  const edital = (
    await client.query<{ fonte: string }>('SELECT fonte FROM editais WHERE id = $1', [id])
  ).rows[0];
  if (!edital) return null;
  const docs = await client.query<
    Omit<DocumentoParaLer, 'url'> & { url: string | null; total: number }
  >(
    `SELECT tipo, nome_arquivo AS nome, url, estado AS versao, count(*) OVER()::int AS total
       FROM edital_documentos WHERE edital_id = $1
      ORDER BY (url IS NULL), created_at LIMIT 100`,
    [id],
  );
  return {
    fonte: edital.fonte,
    total: docs.rows[0]?.total ?? 0,
    documentos: docs.rows.flatMap(({ tipo, nome, versao, url }) =>
      typeof url === 'string' && url ? [{ tipo, nome, versao: versao ?? null, url }] : [],
    ),
  };
}

export function registerLeituraRoutes(
  app: FastifyInstance,
  { pool, cache = leituras }: Deps,
): void {
  const limiter = new PublicRateLimiter(60);

  /** Leitura pronta (ou em andamento) dos documentos do edital. */
  app.get('/editais/:id/leitura', async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    limiter.check(`leitura:${request.user.sub}`);
    if (!pool) return sendDatabaseUnavailable(reply);
    const carregado = await withTenant(pool, authContext(request), (client) =>
      documentosDoEdital(client, id),
    );
    if (!carregado) return reply.code(404).send({ error: 'edital_not_found' });

    const escolhidos = escolherParaLer(carregado.documentos);
    if (!escolhidos.length) {
      return reply.send({
        estado: 'pronta',
        documentos: [],
        fatos: [],
        alertas: [],
        completa: false,
        documentos_publicados: carregado.total,
        documentos_selecionados: 0,
        gerado_em: new Date().toISOString(),
      });
    }
    const consulta = cache.consultar(id, escolhidos);
    if (consulta.estado === 'lendo') return reply.send({ estado: 'lendo' });
    if (consulta.estado === 'erro') return reply.send({ estado: 'erro' });
    const {
      textos: _textos,
      assinatura: _assinatura,
      falha_transitoria: _falha,
      ...leitura
    } = consulta.leitura;
    void _textos;
    void _assinatura;
    void _falha;
    return reply.send({
      estado: 'pronta',
      ...leitura,
      completa: leitura.completa && escolhidos.length === carregado.total,
      documentos_publicados: carregado.total,
      documentos_selecionados: escolhidos.length,
    });
  });

  /** Texto de um documento já lido, página por página. */
  app.get('/editais/:id/leitura/:chave', async (request, reply) => {
    const { id, chave } = z
      .object({ id: z.string().uuid(), chave: z.string().regex(/^[0-9a-f]{12}$/) })
      .parse(request.params);
    limiter.check(`leitura:${request.user.sub}`);
    if (!pool) return sendDatabaseUnavailable(reply);
    const carregado = await withTenant(pool, authContext(request), (client) =>
      documentosDoEdital(client, id),
    );
    if (!carregado) return reply.code(404).send({ error: 'edital_not_found' });
    const paginas = cache.paginas(id, chave, escolherParaLer(carregado.documentos));
    if (!paginas) return reply.code(404).send({ error: 'texto_indisponivel' });
    return reply.send({
      paginas: paginas.map((texto, indice) => ({ numero: indice + 1, texto })),
    });
  });
}
