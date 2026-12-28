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
  data_abertura_proposta: 'Início do recebimento de propostas',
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

const CHAVE_OCULTA =
  /(^id$|_id$|^tenant|^dados$|hash|embedding|^raw|^vetor|^chunk|^url$|_url$|created_at|updated_at|^chave$|^codigo_|^origens?$|^exemplos$)/i;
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
    // Número do banco em texto ("5414711.40", "30.000000"): vira número, para sair em reais e
    // com vírgula; sem isso "30.000000" seria lido como trinta milhões.
    if (/^-?\d+\.\d+$/.test(texto)) {
      const n = Number(texto);
      if (Number.isFinite(n)) return n;
    }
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

type Coluna = [chave: string, titulo: string];

/** Tabela só com as colunas escolhidas; linhas sem nada nessas colunas ficam de fora. */
export function tabelaEscolhida(
  nome: string,
  lista: unknown,
  colunas: readonly Coluna[],
  extra?: (registro: Record<string, unknown>) => Record<string, unknown>,
): SecaoDossie | null {
  if (!Array.isArray(lista)) return null;
  const linhas = lista
    .filter(objeto)
    .slice(0, MAX_LINHAS)
    .map((registro) => {
      const completo = extra ? { ...registro, ...extra(registro) } : registro;
      return colunas.map(([chave]) => celula(completo[chave]));
    })
    .filter((linha) => linha.some((valor) => valor !== null));
  if (linhas.length === 0) return null;
  // Colunas vazias em todas as linhas saem da tabela.
  const usadas = colunas.map((_, i) => linhas.some((linha) => linha[i] !== null));
  return {
    nome,
    cabecalho: colunas.filter((_, i) => usadas[i]).map(([, titulo]) => titulo),
    linhas: linhas.map((linha) => linha.filter((_, i) => usadas[i])),
  };
}

const CAMPOS_RESUMO: readonly Coluna[] = [
  ['titulo', 'Objeto'],
  ['orgao', 'Órgão'],
  ['municipio_nome', 'Município'],
  ['uf', 'UF'],
  ['uasg', 'UASG'],
  ['modalidade', 'Modalidade'],
  ['modo_disputa', 'Modo de disputa'],
  ['criterio_julgamento', 'Critério de julgamento'],
  ['situacao', 'Situação'],
  ['srp', 'Registro de preços'],
  ['valor_estimado', 'Valor estimado'],
  ['valor_homologado', 'Valor homologado'],
  ['orcamento_sigiloso', 'Orçamento sigiloso'],
  ['fonte_orcamentaria', 'Fonte orçamentária'],
  ['data_publicacao', 'Data de publicação'],
  ['data_abertura_proposta', 'Início do recebimento de propostas'],
  ['data_encerramento_proposta', 'Encerramento das propostas'],
  ['url_origem', 'Link do edital'],
];

function resposta(fontes: FontesDossie, nome: string): Record<string, unknown> | null {
  const achada = fontes.extras.find((extra) => extra.nome === nome)?.resposta;
  return objeto(achada) && !('error' in achada) ? achada : null;
}

function lista(valor: unknown, ...caminho: string[]): unknown {
  let atual: unknown = valor;
  for (const passo of caminho) atual = objeto(atual) ? atual[passo] : undefined;
  return atual;
}

const real = (valor: number): string =>
  valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const numero = (valor: unknown): number | null => {
  const n = typeof valor === 'number' ? valor : typeof valor === 'string' ? Number(valor) : NaN;
  return Number.isFinite(n) ? n : null;
};

const texto = (valor: unknown): string =>
  typeof valor === 'string' ? valor.trim() : typeof valor === 'number' ? String(valor) : '';

// Só compara instantes com hora e fuso informados; datas sem hora não permitem
// decidir se uma proposta ainda pode ser enviada.
const momentoInformado = (valor: unknown): Date | null => {
  if (typeof valor !== 'string' || !DATA_HORA.test(valor)) return null;
  const momento = new Date(valor);
  return Number.isFinite(momento.getTime()) ? momento : null;
};

const marcadores = (linhas: readonly string[]): string | null =>
  linhas.length ? linhas.map((linha) => `• ${linha}`).join('\n') : null;

/**
 * Análise da oportunidade feita com os próprios dados do edital (sem IA): ponto mais importante,
 * pontos fortes, o que chama atenção, o que é necessário, como agir, concorrência e onde está o
 * dinheiro. Sai sempre, igual no relatório e na planilha.
 */
export function analiseDaOportunidade(
  fontes: FontesDossie,
  agora = new Date(),
): SecaoDossie | null {
  if (!objeto(fontes.edital) || !objeto(fontes.edital.edital)) return null;
  const edital = fontes.edital.edital;
  const itens = (Array.isArray(fontes.edital.itens) ? fontes.edital.itens : []).filter(objeto);
  const leitura = resposta(fontes, 'Leitura do edital');
  const doc = lista(resposta(fontes, 'Documentação técnica'), 'documentacao');
  const concorrentes = resposta(fontes, 'Concorrentes');

  const totais = itens
    .map((item) => {
      const q = numero(item.quantidade);
      const v = numero(item.valor_unitario_estimado);
      return { item, total: q && v && q > 0 && v > 0 ? q * v : 0 };
    })
    .sort((a, b) => b.total - a.total);
  const somaItens = totais.reduce((soma, atual) => soma + atual.total, 0);
  const valor = numero(edital.valor_estimado) ?? (somaItens > 0 ? somaItens : null);

  // No PNCP a abertura das propostas é o INÍCIO do recebimento, não o fim do prazo.
  // O prazo final pode ser posterior em várias semanas. Não confundir o início passado
  // com uma licitação encerrada, nem interpretar uma data sem hora como um instante exato.
  const abertura = momentoInformado(edital.data_abertura_proposta);
  const encerramento = momentoInformado(edital.data_encerramento_proposta);
  const cronologiaInvalida =
    abertura !== null && encerramento !== null && encerramento.getTime() < abertura.getTime();
  const situacao = texto(edital.situacao);
  const situacaoImpeditiva =
    /suspens|anulad|revogad|cancelad|homologad|encerrad|fracassad|desert[ao]|finalizad|em julgamento/i.test(
      situacao,
    );
  const restante =
    encerramento && !cronologiaInvalida ? encerramento.getTime() - agora.getTime() : null;
  const encerrou = restante !== null && restante <= 0;
  const dias = restante !== null && restante > 0 ? Math.ceil(restante / 86_400_000) : null;
  const prazoCurto = dias === 1 ? 'em até 24 horas' : dias !== null ? `em até ${dias} dias` : '';
  const podePreparar = !situacaoImpeditiva && !cronologiaInvalida && !encerrou && dias !== null;
  const alertaPrazo = situacaoImpeditiva
    ? `Situação informada: ${situacao}. Confira a situação atual no portal oficial antes de preparar uma proposta.`
    : cronologiaInvalida
      ? 'Datas de recebimento inconsistentes: o encerramento é anterior ao início. Confira o portal oficial.'
      : encerrou
        ? 'O prazo informado de envio de propostas já terminou. Confira a situação e eventuais prorrogações no portal oficial.'
        : dias === null
          ? 'Prazo de encerramento das propostas não confirmado. Confira a data e a hora no portal oficial.'
          : null;
  const modo = `${texto(edital.modalidade)} ${texto(edital.modo_disputa)}`.toLowerCase();
  const presencial = modo.includes('presencial');
  const criterio = texto(edital.criterio_julgamento);
  const porItem = /\bpor item\b/i.test(criterio);
  const srp = edital.srp === true;
  const exclusivos = itens.filter(
    (item) =>
      /exclusiv|me\/epp|cota/i.test(texto(item.beneficio)) &&
      !/não|nao|sem benef[ií]cio|n[aã]o se aplica/i.test(texto(item.beneficio)),
  ).length;
  const local = [texto(edital.municipio_nome), texto(edital.uf)].filter(Boolean).join('/');

  const fatos = (
    Array.isArray(lista(leitura, 'fatos')) ? (lista(leitura, 'fatos') as unknown[]) : []
  ).filter(objeto);
  const fato = (padrao: RegExp) => fatos.find((f) => padrao.test(texto(f.rotulo)));
  const alertas = [
    ...(Array.isArray(lista(leitura, 'alertas')) ? (lista(leitura, 'alertas') as unknown[]) : [])
      .filter(objeto)
      .map((alerta) => texto(alerta.texto)),
    ...(Array.isArray(lista(doc, 'pontos_de_atencao'))
      ? (lista(doc, 'pontos_de_atencao') as unknown[]).map(texto)
      : []),
  ].filter(Boolean);
  const grupos = (
    Array.isArray(lista(doc, 'grupos')) ? (lista(doc, 'grupos') as unknown[]) : []
  ).filter(objeto);
  const exigencias = grupos
    .flatMap((grupo) =>
      (Array.isArray(grupo.exigencias) ? grupo.exigencias : [])
        .filter(objeto)
        .map((e) => texto(e.titulo)),
    )
    .filter(Boolean);
  const doOrgao = (
    Array.isArray(lista(concorrentes, 'do_orgao'))
      ? (lista(concorrentes, 'do_orgao') as unknown[])
      : []
  ).filter(objeto);

  const fortes: string[] = [];
  if (valor)
    fortes.push(`Volume de ${real(valor)}${itens.length ? ` em ${itens.length} itens` : ''}.`);
  if (porItem && itens.length > 1)
    fortes.push('Disputa por item: dá para entrar só nos itens em que a empresa é competitiva.');
  if (srp)
    fortes.push('Registro de preços: a ata vale por um período e pode gerar pedidos repetidos.');
  if (exclusivos)
    fortes.push(
      `${exclusivos} ${exclusivos === 1 ? 'item tem' : 'itens têm'} benefício para ME/EPP.`,
    );
  if (podePreparar && dias >= 10)
    fortes.push(
      `Há cerca de ${dias} dias até o encerramento informado das propostas: tempo para preparar a documentação.`,
    );
  if (!presencial && modo.includes('eletr'))
    fortes.push('Disputa eletrônica: dá para participar sem viajar.');

  const atencao: string[] = [];
  if (leitura?.completa !== true)
    atencao.push(
      'Leitura documental parcial ou não confirmada: confira o edital oficial e os anexos. Ausência de informação não significa dispensa.',
    );
  if (alertaPrazo) atencao.push(alertaPrazo);
  else if (dias !== null && dias < 10)
    atencao.push(`Prazo curto: o encerramento informado das propostas ocorre ${prazoCurto}.`);
  if (podePreparar && abertura && abertura.getTime() > agora.getTime())
    atencao.push('O início informado do recebimento de propostas ainda não chegou.');
  if (presencial)
    atencao.push(
      `Disputa presencial${local ? ` em ${local}` : ''}: exige representante na sessão.`,
    );
  if (srp) atencao.push('A ata de registro de preços não obriga o órgão a comprar tudo.');
  const assuntosVistos: RegExp[] = [];
  for (const [padrao, frase] of [
    [/amostra/i, 'Amostra'],
    [/garantia/i, 'Garantia'],
    [/entrega/i, 'Entrega'],
    [/pagamento/i, 'Pagamento'],
  ] as const) {
    const achado = fato(padrao);
    if (achado && texto(achado.valor)) {
      assuntosVistos.push(padrao);
      atencao.push(
        `${frase}: ${texto(achado.valor)}${achado.pagina ? ` (pág. ${texto(achado.pagina)})` : ''}.`,
      );
    }
  }
  // Alertas que repetem um assunto já listado (amostra, entrega…) ou outra frase ficam de fora.
  for (const alerta of alertas) {
    if (assuntosVistos.some((padrao) => padrao.test(alerta))) continue;
    if (/registro de pre[çc]os/i.test(alerta) && srp) continue;
    if (!atencao.some((a) => a.includes(alerta.slice(0, 30)))) atencao.push(alerta);
  }

  const necessario: string[] = [];
  if (exigencias.length) {
    necessario.push(
      `${exigencias.length} exigências de documentação. As principais: ${exigencias.slice(0, 5).join('; ')}.`,
    );
  }
  const validade = fato(/validade/i);
  if (validade && texto(validade.valor))
    necessario.push(`Proposta com validade de ${texto(validade.valor)}.`);
  if (presencial)
    necessario.push('Procuração ou carta de credenciamento do representante para a sessão.');
  const amostra = fato(/amostra/i);
  if (/^Exigida/i.test(texto(amostra?.valor)))
    necessario.push('Amostras prontas no prazo pedido pelo edital.');
  else if (/^Condicional/i.test(texto(amostra?.valor)))
    necessario.push('Verifique se a amostra será solicitada e em quais condições.');

  const agir: string[] = [];
  if (!podePreparar) {
    agir.push('Confirme os prazos e a situação no portal oficial antes de preparar uma proposta.');
  } else {
    if (totais.some((t) => t.total > 0)) {
      agir.push(
        'Faça a cotação dos itens que mais pesam (lista abaixo) e veja a margem antes de decidir.',
      );
    }
    if (exigencias.length)
      agir.push('Separe e confira a validade das certidões e atestados exigidos.');
    if (dias > 3) {
      agir.push(
        'Se algo estiver confuso ou restringir a disputa, confira o prazo de esclarecimento ou impugnação no edital oficial.',
      );
    }
    if (presencial) agir.push('Defina quem vai à sessão e leve os documentos de credenciamento.');
  }
  agir.push('Salve no pipeline para acompanhar prazos e tarefas.');

  const maiores = totais
    .filter((t) => t.total > 0)
    .slice(0, 5)
    .map((t) => {
      const parte = somaItens > 0 ? Math.round((t.total / somaItens) * 100) : null;
      return `Item ${texto(t.item.numero)}: ${texto(t.item.descricao).slice(0, 70)} — ${real(t.total)}${parte ? ` (${parte}%)` : ''}`;
    });

  const concorrencia = doOrgao.slice(0, 3).map((c) => {
    const contratos = numero(c.vitorias);
    const total = numero(c.valor_contratos);
    return `${texto(c.nome)}${contratos ? ` — ${contratos} contratos` : ''}${total ? `, ${real(total)}` : ''}`;
  });

  let principal: string | null = null;
  if (alertaPrazo) principal = alertaPrazo;
  else if (dias !== null && dias < 5)
    principal = `Atenção ao prazo: o encerramento informado das propostas ocorre ${prazoCurto}.`;
  else if (presencial)
    principal = `Só vale se a empresa puder estar na sessão presencial${local ? ` em ${local}` : ''}.`;
  else if (maiores.length && somaItens > 0 && totais[0]!.total / somaItens >= 0.3)
    principal = `Um item concentra boa parte do valor: ${maiores[0]}.`;
  else if (valor)
    principal = `Oportunidade de ${real(valor)}: escolha os itens com margem e confira a documentação.`;

  const linhas: (string | number | null)[][] = [
    ['Ponto mais importante', principal],
    ['Pontos fortes', marcadores(fortes)],
    ['O que chama atenção', marcadores(atencao)],
    ['O que é necessário', marcadores(necessario)],
    ['Como agir', agir.length ? agir.map((passo, i) => `${i + 1}. ${passo}`).join('\n') : null],
    ['Onde está o valor', marcadores(maiores)],
    ['Quem mais vende para o órgão', marcadores(concorrencia)],
  ].filter((linha) => linha[1] !== null && linha[1] !== '');
  return linhas.length
    ? { nome: 'Análise da oportunidade', cabecalho: ['Tópico', 'Análise'], linhas }
    : null;
}

/** Monta o dossiê a partir das respostas das rotas do edital, só com o que ajuda a decidir. */
export function montarDossie(
  editalId: string,
  fontes: FontesDossie,
  agora = new Date(),
): Dossie | null {
  if (!objeto(fontes.edital) || !objeto(fontes.edital.edital)) return null;
  const edital = fontes.edital.edital;
  const secoes: SecaoDossie[] = [];
  const add = (secao: SecaoDossie | null) => {
    if (secao) secoes.push(secao);
  };

  add(analiseDaOportunidade(fontes, agora));

  const resumo = CAMPOS_RESUMO.map(([chave, titulo]) => [titulo, celula(edital[chave])]).filter(
    (linha) => linha[1] !== null,
  ) as (string | number | null)[][];
  if (resumo.length) secoes.push({ nome: 'Resumo', cabecalho: ['Campo', 'Valor'], linhas: resumo });

  add(
    tabelaEscolhida(
      'Itens',
      fontes.edital.itens,
      [
        ['numero', 'Item'],
        ['descricao', 'Descrição'],
        ['unidade', 'Unidade'],
        ['quantidade', 'Quantidade'],
        ['valor_unitario_estimado', 'Valor unitário estimado'],
        ['valor_total_item', 'Valor total estimado'],
        ['beneficio', 'Benefício'],
        ['situacao_item', 'Situação'],
      ],
      (item) => {
        const q = typeof item.quantidade === 'number' ? item.quantidade : Number(item.quantidade);
        const v =
          typeof item.valor_unitario_estimado === 'number'
            ? item.valor_unitario_estimado
            : Number(item.valor_unitario_estimado);
        return Number.isFinite(q) && Number.isFinite(v) && q > 0 && v > 0
          ? { valor_total_item: Math.round(q * v * 100) / 100 }
          : {};
      },
    ),
  );

  add(
    tabelaEscolhida('Documentos publicados', fontes.edital.documentos, [
      ['tipo', 'Tipo'],
      ['nome_arquivo', 'Documento'],
      ['titulo', 'Documento'],
      ['url', 'Link'],
    ]),
  );

  const doc = lista(resposta(fontes, 'Documentação técnica'), 'documentacao');
  const grupos = lista(doc, 'grupos');
  const exigencias = Array.isArray(grupos)
    ? grupos
        .filter(objeto)
        .flatMap((grupo) =>
          (Array.isArray(grupo.exigencias) ? grupo.exigencias : [])
            .filter(objeto)
            .map((exigencia) => ({ ...exigencia, grupo_titulo: grupo.titulo })),
        )
    : [];
  add(
    tabelaEscolhida('Documentação exigida', exigencias, [
      ['grupo_titulo', 'Etapa'],
      ['titulo', 'Exigência'],
      ['detalhe', 'O que fazer'],
      ['base', 'Base'],
    ]),
  );

  const leitura = resposta(fontes, 'Leitura do edital');
  add(
    tabelaEscolhida('Pontos do edital', lista(leitura, 'fatos'), [
      ['rotulo', 'Assunto'],
      ['valor', 'O que diz'],
      ['pagina', 'Página'],
      ['documento', 'Documento'],
    ]),
  );

  const alertas = [
    ...(Array.isArray(lista(leitura, 'alertas')) ? (lista(leitura, 'alertas') as unknown[]) : [])
      .filter(objeto)
      .map((alerta) => alerta.texto),
    ...(Array.isArray(lista(doc, 'pontos_de_atencao'))
      ? (lista(doc, 'pontos_de_atencao') as unknown[])
      : []),
  ]
    .filter((texto): texto is string => typeof texto === 'string' && texto.trim() !== '')
    .map((texto) => ({ texto }));
  add(tabelaEscolhida('Alertas e pontos de atenção', alertas, [['texto', 'Atenção']]));

  const precos = resposta(fontes, 'Preços pagos');
  const itensComPreco = lista(precos, 'itens');
  if (Array.isArray(itensComPreco) && itensComPreco.length) {
    add(secoesDe('Preços pagos', itensComPreco)[0] ?? null);
  }

  const concorrentes = resposta(fontes, 'Concorrentes');
  add(
    tabelaEscolhida('Vencedores neste edital', lista(concorrentes, 'neste_edital', 'vencedores'), [
      ['nome', 'Empresa'],
      ['cnpj', 'CNPJ'],
      ['itens', 'Itens'],
      ['valor', 'Valor'],
    ]),
  );
  add(
    tabelaEscolhida('Quem mais vende para este órgão', lista(concorrentes, 'do_orgao'), [
      ['nome', 'Empresa'],
      ['cnpj', 'CNPJ'],
      ['vitorias', 'Contratos'],
      ['valor_contratos', 'Valor contratado'],
      ['ultima_data', 'Último contrato'],
    ]),
  );
  for (const [chave, nome] of [
    ['similares', 'Quem vence compras parecidas'],
    ['dos_itens', 'Quem vende estes itens'],
  ] as const) {
    const encontrada = lista(concorrentes, chave);
    if (Array.isArray(encontrada) && encontrada.length) add(secoesDe(nome, encontrada)[0] ?? null);
  }

  const resultados = lista(resposta(fontes, 'Resultados'), 'itens');
  add(
    tabelaEscolhida(
      'Resultados por item',
      Array.isArray(resultados) ? resultados.filter((item) => objeto(item) && item.resultado) : [],
      [
        ['numero', 'Item'],
        ['descricao', 'Descrição'],
        ['vencedor', 'Vencedor'],
        ['valor_homologado', 'Valor homologado'],
        ['estado_resultado', 'Situação'],
      ],
      (item) => {
        const r = objeto(item.resultado) ? item.resultado : {};
        return {
          vencedor: r.fornecedor ?? r.nome_fornecedor ?? r.vencedor ?? null,
          valor_homologado: r.valor_unitario_homologado ?? r.valor_homologado ?? r.valor ?? null,
        };
      },
    ),
  );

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
    larguras: secao.cabecalho.map((_, coluna) =>
      secao.cabecalho.length === 2 ? (coluna === 1 ? 100 : 28) : 22,
    ),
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
