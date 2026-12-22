/**
 * Indicações do Hexa (a IA do sistema): as melhores licitações abertas para o perfil de quem
 * está logado, com o motivo de cada uma e a documentação de habilitação já conferida contra os
 * documentos da empresa.
 *
 * A escolha usa a mesma nota da Análise (aderência ao perfil, prazo, valor, facilidade e folga de
 * preço). A conferência de documentos usa a leitura do edital (quando já existe) e a lista de
 * documentos cadastrados pela empresa, com a validade que ela informou.
 */

import type { ComponenteAnalise, ResultadoAnalise } from './analise.js';

/** Tipos de documento da empresa (os mesmos do cadastro em Documentos). */
export type TipoDocumentoEmpresa =
  | 'contrato_social'
  | 'certidao_federal'
  | 'certidao_fgts'
  | 'certidao_trabalhista'
  | 'certidao_estadual'
  | 'certidao_municipal'
  | 'certidao_falencia'
  | 'balanco'
  | 'atestado_capacidade'
  | 'declaracao'
  | 'outro';

export type DocumentoEmpresa = {
  tipo: string;
  nome: string;
  valido_ate: string | null;
};

/** Fato de habilitação lido do edital (subconjunto de FatoDoEdital). */
export type FatoHabilitacao = { id: string; valor: string; pagina: number };

export type GrupoHabilitacao = 'juridica' | 'fiscal' | 'economica' | 'tecnica';

export const GRUPOS_HABILITACAO: Record<GrupoHabilitacao, string> = {
  juridica: 'Habilitação jurídica',
  fiscal: 'Regularidade fiscal e trabalhista',
  economica: 'Qualificação econômico-financeira',
  tecnica: 'Qualificação técnica',
};

type ItemBase = {
  tipo: TipoDocumentoEmpresa;
  rotulo: string;
  grupo: GrupoHabilitacao;
  /** Fato da leitura do edital que diz se o item é exigido (sem ele, é exigência usual). */
  fato?: string;
};

/**
 * Documentos de habilitação usuais na Lei 14.133 (arts. 66 a 69). Jurídica e fiscal costumam
 * ser pedidas sempre; balanço e atestado dependem do edital.
 */
export const CHECKLIST_HABILITACAO: readonly ItemBase[] = [
  { tipo: 'contrato_social', rotulo: 'Contrato social e alterações', grupo: 'juridica' },
  { tipo: 'certidao_federal', rotulo: 'CND federal (Receita e PGFN)', grupo: 'fiscal' },
  { tipo: 'certidao_fgts', rotulo: 'Certificado de regularidade do FGTS', grupo: 'fiscal' },
  { tipo: 'certidao_trabalhista', rotulo: 'Certidão negativa trabalhista (CNDT)', grupo: 'fiscal' },
  { tipo: 'certidao_estadual', rotulo: 'Certidão estadual', grupo: 'fiscal' },
  { tipo: 'certidao_municipal', rotulo: 'Certidão municipal', grupo: 'fiscal' },
  {
    tipo: 'certidao_falencia',
    rotulo: 'Certidão negativa de falência',
    grupo: 'economica',
  },
  {
    tipo: 'balanco',
    rotulo: 'Balanço patrimonial e índices',
    grupo: 'economica',
    fato: 'balanco',
  },
  {
    tipo: 'atestado_capacidade',
    rotulo: 'Atestado de capacidade técnica',
    grupo: 'tecnica',
    fato: 'atestado',
  },
];

export type SituacaoDocumento =
  /** A empresa tem e vale até depois do prazo de propostas. */
  | 'ok'
  /** A empresa tem, mas vence antes do prazo de propostas: renovar. */
  | 'vence_antes'
  /** A empresa tem, mas já está vencido. */
  | 'vencido'
  /** Não está cadastrado. */
  | 'falta'
  /** O edital diz que não exige. */
  | 'nao_exigido';

export type ItemDocumentacao = {
  tipo: TipoDocumentoEmpresa;
  rotulo: string;
  grupo: GrupoHabilitacao;
  situacao: SituacaoDocumento;
  /** Exigência confirmada na leitura do edital (página), ou usual da lei. */
  origem: { tipo: 'edital'; pagina: number; detalhe: string } | { tipo: 'usual' };
  /** Validade do documento cadastrado (AAAA-MM-DD), quando há. */
  valido_ate: string | null;
};

export type ResumoDocumentacao = {
  itens: ItemDocumentacao[];
  prontos: number;
  pendentes: number;
};

/** Data AAAA-MM-DD (fuso de Brasília) de um instante ISO. */
function dia(iso: string): string | null {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return null;
  return data.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}

/** O melhor documento de um tipo: o de validade mais longa (sem validade conta como válido). */
function melhorDocumento(
  documentos: readonly DocumentoEmpresa[],
  tipo: string,
): DocumentoEmpresa | null {
  const doTipo = documentos.filter((doc) => doc.tipo === tipo);
  if (!doTipo.length) return null;
  return [...doTipo].sort((a, b) => {
    if (a.valido_ate === null) return -1;
    if (b.valido_ate === null) return 1;
    return b.valido_ate.localeCompare(a.valido_ate);
  })[0]!;
}

/**
 * Confere a documentação de habilitação de um edital contra os documentos da empresa.
 * `fatos` é null quando a leitura do edital ainda não ficou pronta: aí balanço e atestado
 * entram como exigência usual (a conferir no edital).
 */
export function conferirDocumentacao(entrada: {
  documentos: readonly DocumentoEmpresa[];
  encerramento: string | null;
  fatos: readonly FatoHabilitacao[] | null;
  hoje: Date;
}): ResumoDocumentacao {
  const hoje = dia(entrada.hoje.toISOString()) ?? '';
  const prazo = entrada.encerramento ? dia(entrada.encerramento) : null;
  const itens: ItemDocumentacao[] = CHECKLIST_HABILITACAO.map((base) => {
    const fato = base.fato ? entrada.fatos?.find((item) => item.id === base.fato) : undefined;
    const naoExigido = fato ? /^n[aã]o exigid/i.test(fato.valor) : false;
    const origem: ItemDocumentacao['origem'] = fato
      ? { tipo: 'edital', pagina: fato.pagina, detalhe: fato.valor }
      : { tipo: 'usual' };
    const doc = melhorDocumento(entrada.documentos, base.tipo);
    let situacao: SituacaoDocumento;
    if (naoExigido) situacao = 'nao_exigido';
    else if (!doc) situacao = 'falta';
    else if (doc.valido_ate === null) situacao = 'ok';
    else if (doc.valido_ate < hoje) situacao = 'vencido';
    else if (prazo && doc.valido_ate < prazo) situacao = 'vence_antes';
    else situacao = 'ok';
    return {
      tipo: base.tipo,
      rotulo: base.rotulo,
      grupo: base.grupo,
      situacao,
      origem,
      valido_ate: doc?.valido_ate ?? null,
    };
  });
  const exigidos = itens.filter((item) => item.situacao !== 'nao_exigido');
  const prontos = exigidos.filter((item) => item.situacao === 'ok').length;
  return { itens, prontos, pendentes: exigidos.length - prontos };
}

/**
 * Por que a licitação foi recomendada: os critérios mais fortes da nota, em frases curtas,
 * mais os sinais positivos da análise (até 4 motivos).
 */
export function motivosDaRecomendacao(analise: ResultadoAnalise): string[] {
  const fortes = [...analise.componentes]
    .filter((componente: ComponenteAnalise) => componente.pontos >= 60 && componente.detalhe)
    .sort((a, b) => b.pontos - a.pontos)
    .map((componente) => componente.detalhe);
  const sinais = analise.sinais
    .filter((sinal) => sinal.tipo === 'positivo')
    .map((sinal) => sinal.texto);
  const motivos: string[] = [];
  for (const texto of [...fortes, ...sinais]) {
    if (!motivos.includes(texto)) motivos.push(texto);
    if (motivos.length === 4) break;
  }
  return motivos;
}

/** Pontos de atenção da análise (até 3). */
export function atencoesDaRecomendacao(analise: ResultadoAnalise): string[] {
  const fracos = analise.componentes
    .filter((componente) => componente.pontos < 40 && componente.detalhe)
    .map((componente) => componente.detalhe);
  const sinais = analise.sinais.filter((sinal) => sinal.tipo === 'atencao').map((s) => s.texto);
  return [...new Set([...sinais, ...fracos])].slice(0, 3);
}

/** O que falta no perfil para as recomendações ficarem precisas. */
export function lacunasDoPerfil(perfil: {
  ufs: readonly string[];
  palavras: readonly string[];
  segmentos: readonly string[];
  itens: readonly string[];
  valor_min: number | null;
  valor_max: number | null;
  /** Nichos liberados para a pessoa (também dizem o que ela vende). */
  nichos?: readonly string[];
}): string[] {
  const lacunas: string[] = [];
  const temOQueVende =
    perfil.segmentos.length > 0 ||
    perfil.itens.length > 0 ||
    perfil.palavras.length > 0 ||
    (perfil.nichos?.length ?? 0) > 0;
  if (!temOQueVende) {
    lacunas.push('o que a empresa vende (segmentos, itens ou palavras de interesse)');
  }
  if (!perfil.ufs.length) lacunas.push('os estados onde atende');
  if (perfil.valor_min === null && perfil.valor_max === null) {
    lacunas.push('a faixa de valor que consegue atender');
  }
  return lacunas;
}
