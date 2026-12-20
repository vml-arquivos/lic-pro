import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { buildWorkbook, type WorkbookSheet } from './xlsx.js';

/**
 * Dossiê do edital: tudo o que o sistema sabe de um edital em seções (tabelas), para planilha
 * (.xlsx com uma aba por seção) e para o relatório em PDF do painel. Os dados vêm das rotas que já
 * existem, chamadas por dentro com o mesmo login de quem pediu: valem as mesmas permissões e o
 * mesmo isolamento por empresa. Só leitura.
 */

export type SecaoDossie = {
  nome: string;
  cabecalho: string[];
  linhas: (string | number | null)[][];
};

export type Dossie = {
  edital_id: string;
  titulo: string;
  gerado_em: string;
  secoes: SecaoDossie[];
};

/** Fontes consultadas, na ordem em que viram seções. */
const FONTES = [
  { caminho: 'documentacao-tecnica', nome: 'Documentação técnica' },
  { caminho: 'leitura', nome: 'Leitura do edital' },
  { caminho: 'historico-precos', nome: 'Preços pagos' },
  { caminho: 'concorrentes', nome: 'Concorrentes' },
  { caminho: 'resultados', nome: 'Resultados' },
] as const;

const MAX_SECOES = 12;
const MAX_LINHAS = 2000;
const MAX_COLUNAS = 14;
const MAX_TEXTO = 2000;

const ROTULOS: Record<string, string> = {
  titulo: 'Título',
  objeto: 'Objeto',
  orgao: 'Órgão',
  orgao_nome: 'Órgão',
  unidade_compradora: 'Unidade compradora',
  municipio: 'Município',
  uf: 'UF',
  modalidade: 'Modalidade',
  situacao: 'Situação',
  numero: 'Número',
  numero_compra: 'Número da compra',
  numero_controle_pncp: 'Número de controle PNCP',
  processo: 'Processo',
  descricao: 'Descrição',
  quantidade: 'Quantidade',
  unidade: 'Unidade',
  unidade_medida: 'Unidade',
  valor: 'Valor',
  valor_unitario: 'Valor unitário',
  valor_unitario_estimado: 'Valor unitário estimado',
  valor_total: 'Valor total',
  valor_total_estimado: 'Valor total estimado',
  valor_estimado: 'Valor estimado',
  valor_homologado: 'Valor homologado',
  preco: 'Preço',
  preco_medio: 'Preço médio',
  preco_minimo: 'Preço mínimo',
  preco_maximo: 'Preço máximo',
  catmat_catser: 'CATMAT/CATSER',
  beneficio: 'Benefício',
  situacao_item: 'Situação do item',
  criterio_julgamento: 'Critério de julgamento',
  data_publicacao: 'Data de publicação',
  data_abertura_proposta: 'Abertura das propostas',
  data_encerramento_proposta: 'Encerramento das propostas',
  cnpj: 'CNPJ',
  nome: 'Nome',
  razao_social: 'Razão social',
  vitorias: 'Vitórias',
  compras: 'Compras',
  pagina: 'Página',
  tipo: 'Tipo',
  link: 'Link',
  fonte_orcamentaria: 'Fonte orçamentária',
  portal: 'Portal',
  do_orgao: 'Do órgão',
  orcamento_sigiloso: 'Orçamento sigiloso',
  fornecedor: 'Fornecedor',
  vencedor: 'Vencedor',
  exigencia: 'Exigência',
};

const CHAVE_OCULTA = /(^id$|_id$|^tenant|^dados$|hash|embedding|^raw|^vetor|^chunk)/i;
const DATA_HORA = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;
const SO_DATA = /^(\d{4})-(\d{2})-(\d{2})$/;

/** snake_case em rótulo legível; termina em "cao"/"coes" ganha o acento. */
export function rotulo(chave: string): string {
  const conhecido = ROTULOS[chave];
  if (conhecido) return conhecido;
  const texto = chave
    .replace(/_/g, ' ')
    .replace(/coes\b/g, 'ções')
    .replace(/cao\b/g, 'ção')
    .trim();
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Datas no formato brasileiro; data e hora com fuso vão para o horário de Brasília (UTC-3). */
export function celula(valor: unknown): string | number | null {
  if (valor === null || valor === undefined || valor === '') return null;
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : null;
  if (typeof valor === 'boolean') return valor ? 'Sim' : 'Não';
  if (typeof valor === 'string') {
    const texto = valor.trim();
    const soData = SO_DATA.exec(texto);
    if (soData) return `${soData[3]}/${soData[2]}/${soData[1]}`;
    if (DATA_HORA.test(texto)) {
      const momento = new Date(texto);
      if (!Number.isNaN(momento.getTime())) {
        const local = new Date(momento.getTime() - 3 * 60 * 60 * 1000);
        const p = (n: number) => String(n).padStart(2, '0');
        return `${p(local.getUTCDate())}/${p(local.getUTCMonth() + 1)}/${local.getUTCFullYear()} ${p(local.getUTCHours())}:${p(local.getUTCMinutes())}`;
      }
    }
    return texto.length > MAX_TEXTO ? `${texto.slice(0, MAX_TEXTO)}…` : texto;
  }
  return null;
}

function simples(valor: unknown): boolean {
  return valor === null || ['string', 'number', 'boolean'].includes(typeof valor);
}

function objeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

/** Uma lista de objetos vira tabela: colunas são os campos simples mais comuns. */
export function tabela(nome: string, lista: readonly unknown[]): SecaoDossie | null {
  const registros = lista.filter(objeto).slice(0, MAX_LINHAS);
  if (registros.length === 0) return null;
  const contagem = new Map<string, number>();
  for (const registro of registros) {
    for (const [chave, valor] of Object.entries(registro)) {
      if (CHAVE_OCULTA.test(chave) || !simples(valor) || valor === null || valor === '') continue;
      contagem.set(chave, (contagem.get(chave) ?? 0) + 1);
    }
  }
  const chaves = [...contagem.keys()].slice(0, MAX_COLUNAS);
  if (chaves.length === 0) return null;
  return {
    nome,
    cabecalho: chaves.map(rotulo),
    linhas: registros.map((registro) => chaves.map((chave) => celula(registro[chave]))),
  };
}

/** Campos simples de um objeto, como pares Campo / Valor. */
export function ficha(nome: string, registro: Record<string, unknown>): SecaoDossie | null {
  const linhas = Object.entries(registro)
    .filter(([chave, valor]) => !CHAVE_OCULTA.test(chave) && simples(valor))
    .map(([chave, valor]) => [rotulo(chave), celula(valor)] as (string | number | null)[])
    .filter((linha) => linha[1] !== null);
  return linhas.length ? { nome, cabecalho: ['Campo', 'Valor'], linhas } : null;
}

/** Todas as listas de objetos de uma resposta (até dois níveis), cada uma em uma seção. */
export function secoesDe(nome: string, resposta: unknown): SecaoDossie[] {
  if (Array.isArray(resposta)) {
    const unica = tabela(nome, resposta);
    return unica ? [unica] : [];
  }
  if (!objeto(resposta)) return [];
  const secoes: SecaoDossie[] = [];
  const visitar = (valor: Record<string, unknown>, prefixo: string, nivel: number) => {
    for (const [chave, item] of Object.entries(valor)) {
      if (CHAVE_OCULTA.test(chave)) continue;
      if (Array.isArray(item)) {
        const secao = tabela(prefixo ? `${prefixo} · ${rotulo(chave)}` : rotulo(chave), item);
        if (secao) secoes.push(secao);
      } else if (objeto(item) && nivel < 2) {
        visitar(item, prefixo ? `${prefixo} · ${rotulo(chave)}` : rotulo(chave), nivel + 1);
      }
    }
  };
  visitar(resposta, '', 0);
  // Uma só lista: a seção leva o nome da fonte; várias: "Fonte · lista".
  if (secoes.length === 1) return [{ ...secoes[0]!, nome }];
  return secoes.map((secao) => ({ ...secao, nome: `${nome} · ${secao.nome}` }));
}

export type FontesDossie = {
  edital: unknown;
  extras: { nome: string; resposta: unknown }[];
};

/** Monta o dossiê a partir das respostas das rotas do edital. */
export function montarDossie(
  editalId: string,
  fontes: FontesDossie,
  agora = new Date(),
): Dossie | null {
  if (!objeto(fontes.edital) || !objeto(fontes.edital.edital)) return null;
  const edital = fontes.edital.edital;
  const secoes: SecaoDossie[] = [];
  const resumo = ficha('Resumo', edital);
  if (resumo) secoes.push(resumo);
  const itens = tabela('Itens', Array.isArray(fontes.edital.itens) ? fontes.edital.itens : []);
  if (itens) secoes.push(itens);
  const documentos = tabela(
    'Documentos publicados',
    Array.isArray(fontes.edital.documentos) ? fontes.edital.documentos : [],
  );
  if (documentos) secoes.push(documentos);
  for (const extra of fontes.extras) {
    if (objeto(extra.resposta) && 'error' in extra.resposta) continue;
    secoes.push(...secoesDe(extra.nome, extra.resposta));
  }
  const titulo =
    typeof edital.titulo === 'string' && edital.titulo.trim()
      ? edital.titulo.trim()
      : typeof edital.objeto === 'string' && edital.objeto.trim()
        ? edital.objeto.trim()
        : 'Edital';
  return {
    edital_id: editalId,
    titulo: titulo.length > 300 ? `${titulo.slice(0, 300)}…` : titulo,
    gerado_em: agora.toISOString(),
    secoes: secoes.slice(0, MAX_SECOES),
  };
}

/** Abas da planilha: a primeira traz o título e a data de geração. */
export function planilhaDoDossie(dossie: Dossie): WorkbookSheet[] {
  return dossie.secoes.map((secao, indice) => ({
    nome: secao.nome,
    cabecalho: secao.cabecalho,
    linhas:
      indice === 0
        ? [['Edital', dossie.titulo], ['Gerado em', celula(dossie.gerado_em)], ...secao.linhas]
        : secao.linhas,
    larguras: secao.cabecalho.map((_, coluna) => (indice === 0 && coluna === 1 ? 90 : 22)),
  }));
}

export function nomeDoArquivo(dossie: Dossie): string {
  const base =
    dossie.titulo
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50)
      .toLowerCase() || 'edital';
  return `dossie-${base}-${dossie.gerado_em.slice(0, 10)}.xlsx`;
}

const params = z.object({ id: z.string().uuid() });

export function registerDossieRoutes(app: FastifyInstance): void {
  const carregar = async (
    request: { headers: Record<string, unknown> },
    id: string,
  ): Promise<Dossie | null> => {
    const headers: Record<string, string> = {};
    const { authorization } = request.headers;
    const acting = request.headers['x-acting-as'];
    if (typeof authorization === 'string') headers.authorization = authorization;
    if (typeof acting === 'string') headers['x-acting-as'] = acting;
    const get = async (url: string): Promise<unknown> => {
      try {
        const resposta = await app.inject({ method: 'GET', url, headers });
        return resposta.statusCode === 200 ? resposta.json() : null;
      } catch {
        return null;
      }
    };
    const base = `/editais/${id}`;
    const edital = await get(base);
    if (!edital) return null;
    const extras: FontesDossie['extras'] = [];
    for (const fonte of FONTES)
      extras.push({ nome: fonte.nome, resposta: await get(`${base}/${fonte.caminho}`) });
    return montarDossie(id, { edital, extras });
  };

  app.get('/editais/:id/dossie', async (request, reply) => {
    const parsed = params.safeParse(request.params);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_edital_id' });
    const dossie = await carregar(request, parsed.data.id);
    if (!dossie) return reply.code(404).send({ error: 'edital_not_found' });
    reply.header('Cache-Control', 'no-store');
    return reply.send(dossie);
  });

  app.get('/editais/:id/dossie.xlsx', async (request, reply) => {
    const parsed = params.safeParse(request.params);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_edital_id' });
    const dossie = await carregar(request, parsed.data.id);
    if (!dossie) return reply.code(404).send({ error: 'edital_not_found' });
    reply.header(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    reply.header('Content-Disposition', `attachment; filename="${nomeDoArquivo(dossie)}"`);
    reply.header('Cache-Control', 'no-store');
    return reply.send(buildWorkbook(planilhaDoDossie(dossie)));
  });
}
