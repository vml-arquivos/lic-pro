/**
 * Conteúdo editável do site (gestor do site no Painel admin).
 *
 * A página inicial guarda um único documento (`ConteudoInicio`). O que a equipe não preencher
 * continua com o texto padrão (`INICIO_PADRAO`), que é o mesmo texto que o site já mostrava:
 * assim nenhuma seção fica vazia e o site nunca quebra por falta de conteúdo.
 *
 * O site (apps/site) tem uma cópia do texto padrão para quando a API não responde. Ao mudar o
 * padrão aqui, atualize também `apps/site/lib/inicio-padrao.ts`.
 */

export const CATEGORIAS_SITE = {
  'primeiros-passos': 'Primeiros passos',
  'lei-14133': 'Lei 14.133',
  habilitacao: 'Habilitação',
  disputa: 'Pregão e disputa',
  atualizacoes: 'Atualizações',
  noticias: 'Notícias',
} as const;
export type CategoriaSite = keyof typeof CATEGORIAS_SITE;

export const TIPOS_POST = { artigo: 'Artigo', noticia: 'Notícia' } as const;
export type TipoPost = keyof typeof TIPOS_POST;

export type BlocoSite = { h: string } | { p: string } | { ul: string[] };

export type ItemTitulado = { titulo: string; texto: string };
export type CartaoPublico = { titulo: string; texto: string; itens: string[] };
export type PerguntaFrequente = { pergunta: string; resposta: string };

export type ConteudoInicio = {
  aviso: { ativo: boolean; texto: string; link_rotulo: string; link_url: string };
  hero: {
    selo: string;
    titulo: string;
    texto: string;
    botao_principal: string;
    botao_secundario: string;
    foto_midia_id: string | null;
    foto_alt: string;
  };
  dores: { titulo: string; itens: string[]; fecho: string };
  passos: { titulo: string; texto: string; itens: ItemTitulado[] };
  ia: { titulo: string; texto: string; texto_2: string };
  publico: { titulo: string; cartoes: CartaoPublico[] };
  limites: { titulo: string; itens: ItemTitulado[] };
  destaques: { mostrar: boolean; titulo: string; texto: string };
  planos: { mostrar: boolean; titulo: string; texto: string };
  final: { titulo: string; texto_com_cadastro: string; texto_sem_cadastro: string };
  blog: { titulo: string; texto: string };
  faq: { titulo: string; perguntas: PerguntaFrequente[] };
};

/** Licitação em destaque, como o site mostra (cópia dos dados do edital no momento da escolha). */
export type DestaquePublico = {
  id: string;
  edital_id: string;
  titulo: string;
  orgao: string | null;
  uf: string | null;
  municipio_nome: string | null;
  modalidade: string | null;
  valor_estimado: string | number | null;
  data_encerramento: string | null;
  url_origem: string | null;
  ordem: number;
};

/** Limites de tamanho dos campos (o painel e a API usam os mesmos). */
export const LIMITES_SITE = {
  curto: 80,
  titulo: 160,
  texto: 600,
  item: 240,
  url: 300,
  itens: 12,
  perguntas: 20,
  post_titulo: 160,
  post_resumo: 320,
  post_corpo: 40000,
} as const;

export const INICIO_PADRAO: ConteudoInicio = {
  aviso: { ativo: false, texto: '', link_rotulo: '', link_url: '' },
  hero: {
    selo: 'Para empresas e licitantes',
    titulo: 'Do edital publicado ao dia da disputa, com tudo conferido.',
    texto:
      'O LicitAI Pro encontra as licitações que servem para a sua empresa, lê o edital com você e organiza documentos e prazos até a proposta. Menos tempo procurando, menos risco de ficar de fora por um detalhe.',
    botao_principal: 'Começar teste grátis',
    botao_secundario: 'Já sou cliente',
    foto_midia_id: null,
    foto_alt: '',
  },
  dores: {
    titulo: 'Licitação raramente se perde no preço. Se perde no detalhe.',
    itens: [
      'Edital de 80 páginas lido às pressas na véspera.',
      'Certidão vencida descoberta na hora da habilitação.',
      'Oportunidade boa vista só depois do prazo.',
      'Preço montado sem saber quanto o órgão costuma pagar.',
    ],
    fecho:
      'O LicitAI Pro foi feito para tirar esses detalhes da memória da equipe e colocá-los em um processo que avisa antes.',
  },
  passos: {
    titulo: 'O caminho de cada licitação, em cinco passos.',
    texto:
      'Os mesmos passos que um bom licitante já faz, agora com a plataforma trabalhando junto.',
    itens: [
      {
        titulo: 'Encontrar',
        texto:
          'O Alerta de Licitações busca no PNCP todos os dias pelo que a sua empresa vende, na sua região. Salve buscas e receba o que é novo por e-mail.',
      },
      {
        titulo: 'Entender',
        texto:
          'Envie o edital e a IA devolve o resumo: objeto, prazos, documentos de habilitação, exigências técnicas e pontos de atenção, cada um com a página de onde saiu.',
      },
      {
        titulo: 'Decidir',
        texto:
          'Veja quanto o governo já pagou por itens parecidos, quem costuma vencer e se a oportunidade combina com o perfil da sua empresa antes de investir tempo nela.',
      },
      {
        titulo: 'Preparar',
        texto:
          'Guarde certidões e documentos com data de validade, monte o checklist do edital e tenha a agenda de prazos da equipe em um só lugar.',
      },
      {
        titulo: 'Acompanhar',
        texto:
          'Cada oportunidade anda por etapas, do interesse ao resultado. Sua equipe sabe o que está em andamento e o que falta fazer.',
      },
    ],
  },
  ia: {
    titulo: 'Uma IA que mostra de onde tirou a resposta.',
    texto:
      'A Hexa, assistente do LicitAI Pro, conhece os dados da sua empresa, suas oportunidades e os editais que você enviou. Pergunte em português, do jeito que você falaria com um colega.',
    texto_2:
      'Toda resposta sobre um edital vem com a página e o trecho. Se a informação não está no documento, ela diz isso, em vez de inventar.',
  },
  publico: {
    titulo: 'Feito para quem vive de licitação.',
    cartoes: [
      {
        titulo: 'Empresas que vendem ao governo',
        texto:
          'Da pequena empresa que está começando a quem já disputa toda semana. Sua equipe trabalha no mesmo lugar, com papéis e acessos definidos.',
        itens: [
          'Alertas do que você vende, na sua região',
          'Documentos da empresa com aviso de vencimento',
          'Diagnóstico do perfil e das oportunidades que combinam com ele',
        ],
      },
      {
        titulo: 'Licitantes e assessorias',
        texto:
          'Para quem acompanha licitações de várias empresas e precisa de agilidade para ler, comparar e preparar mais editais no mesmo dia.',
        itens: [
          'Leitura de editais com IA em minutos',
          'Preços pagos e histórico de concorrentes',
          'Etapas e prazos de cada oportunidade à vista',
        ],
      },
    ],
  },
  limites: {
    titulo: 'O que o LicitAI Pro não faz, e por quê.',
    itens: [
      {
        titulo: 'Não envia lances nem propostas',
        texto:
          'Você disputa no portal oficial. Assim a sua conta no portal e a responsabilidade pelo lance continuam só com você.',
      },
      {
        titulo: 'Não promete vitória',
        texto:
          'O resultado depende do seu preço, dos seus documentos e da disputa. Nosso trabalho é você chegar nela preparado.',
      },
      {
        titulo: 'Não substitui um advogado',
        texto:
          'A leitura do edital aponta o que conferir. Dúvidas jurídicas continuam com um profissional habilitado.',
      },
    ],
  },
  destaques: {
    mostrar: true,
    titulo: 'Licitações abertas agora.',
    texto:
      'Uma amostra de editais reais publicados no PNCP. Na plataforma, a busca é pelo que a sua empresa vende.',
  },
  planos: {
    mostrar: false,
    titulo: 'Planos para cada momento da sua empresa.',
    texto: 'Preços claros, teste grátis e cancelamento quando quiser.',
  },
  final: {
    titulo: 'Comece pela próxima licitação da sua empresa.',
    texto_com_cadastro:
      'Crie sua conta, responda ao diagnóstico do perfil e veja as primeiras oportunidades ainda hoje.',
    texto_sem_cadastro:
      'Deixe seu contato e mostramos a plataforma funcionando com as licitações do seu segmento.',
  },
  blog: {
    titulo: 'Aprenda a licitar melhor.',
    texto: 'Guias práticos sobre PNCP, pregão, habilitação e prazos da Lei 14.133.',
  },
  faq: {
    titulo: 'Perguntas frequentes',
    perguntas: [
      {
        pergunta: 'Para quem é o LicitAI Pro?',
        resposta:
          'Para empresas que vendem ou querem vender ao governo e para profissionais e assessorias que cuidam das licitações de outras empresas.',
      },
      {
        pergunta: 'De onde vêm as licitações?',
        resposta:
          'Do Portal Nacional de Contratações Públicas (PNCP), a fonte oficial da Lei 14.133. Cada oportunidade mostra o link de origem para você conferir.',
      },
      {
        pergunta: 'A IA lê o edital por mim?',
        resposta:
          'Ela faz a primeira leitura: separa prazos, documentos exigidos, condições e riscos, sempre apontando a página e o trecho. A conferência final e a decisão são suas.',
      },
      {
        pergunta: 'O LicitAI Pro envia propostas ou lances?',
        resposta:
          'Não. A plataforma não entra nos portais de compras. Você prepara e envia sua proposta no portal oficial, com tudo organizado aqui.',
      },
      {
        pergunta: 'Preciso de cartão para testar?',
        resposta:
          'Não. O teste grátis começa sem cartão e termina sozinho no fim do prazo. Seus dados continuam guardados se você assinar depois.',
      },
      {
        pergunta: 'Vocês garantem que eu vou ganhar?',
        resposta:
          'Não. Ninguém pode garantir isso. O LicitAI Pro reduz erros e retrabalho para você disputar as licitações certas, mais bem preparado.',
      },
    ],
  },
};

// ---------------------------------------------------------------------------------------------
// Normalização: qualquer coisa que venha do banco ou do painel vira um ConteudoInicio completo.
// ---------------------------------------------------------------------------------------------

type Registro = Record<string, unknown>;

const registro = (valor: unknown): Registro =>
  valor && typeof valor === 'object' && !Array.isArray(valor) ? (valor as Registro) : {};

/** Texto limpo e cortado no limite; vazio volta para o padrão quando `padrao` é informado. */
function texto(valor: unknown, max: number, padrao = ''): string {
  if (typeof valor !== 'string') return padrao;
  const limpo = valor
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, max);
  return limpo || padrao;
}

/** Texto opcional: aceita vazio (o campo pode ser apagado de propósito). */
function textoLivre(valor: unknown, max: number): string {
  return typeof valor === 'string'
    ? valor
        .replace(/\u0000/g, '')
        .trim()
        .slice(0, max)
    : '';
}

function booleano(valor: unknown, padrao: boolean): boolean {
  return typeof valor === 'boolean' ? valor : padrao;
}

function listaDeTextos(valor: unknown, max: number, padrao: readonly string[]): string[] {
  if (!Array.isArray(valor)) return [...padrao];
  const itens = valor
    .map((item) => textoLivre(item, max))
    .filter(Boolean)
    .slice(0, LIMITES_SITE.itens);
  return itens.length ? itens : [...padrao];
}

function listaTitulada(valor: unknown, padrao: readonly ItemTitulado[]): ItemTitulado[] {
  if (!Array.isArray(valor)) return padrao.map((item) => ({ ...item }));
  const itens = valor
    .map((item) => {
      const r = registro(item);
      return {
        titulo: textoLivre(r.titulo, LIMITES_SITE.curto),
        texto: textoLivre(r.texto, LIMITES_SITE.texto),
      };
    })
    .filter((item) => item.titulo || item.texto)
    .slice(0, LIMITES_SITE.itens);
  return itens.length ? itens : padrao.map((item) => ({ ...item }));
}

function cartoes(valor: unknown, padrao: readonly CartaoPublico[]): CartaoPublico[] {
  if (!Array.isArray(valor)) return padrao.map((item) => ({ ...item, itens: [...item.itens] }));
  const itens = valor
    .map((item) => {
      const r = registro(item);
      return {
        titulo: textoLivre(r.titulo, LIMITES_SITE.curto),
        texto: textoLivre(r.texto, LIMITES_SITE.texto),
        itens: Array.isArray(r.itens)
          ? r.itens
              .map((linha) => textoLivre(linha, LIMITES_SITE.item))
              .filter(Boolean)
              .slice(0, LIMITES_SITE.itens)
          : [],
      };
    })
    .filter((item) => item.titulo || item.texto)
    .slice(0, 4);
  return itens.length ? itens : padrao.map((item) => ({ ...item, itens: [...item.itens] }));
}

function perguntas(valor: unknown, padrao: readonly PerguntaFrequente[]): PerguntaFrequente[] {
  if (!Array.isArray(valor)) return padrao.map((item) => ({ ...item }));
  const itens = valor
    .map((item) => {
      const r = registro(item);
      return {
        pergunta: textoLivre(r.pergunta, LIMITES_SITE.titulo),
        resposta: textoLivre(r.resposta, LIMITES_SITE.texto),
      };
    })
    .filter((item) => item.pergunta && item.resposta)
    .slice(0, LIMITES_SITE.perguntas);
  return itens.length ? itens : padrao.map((item) => ({ ...item }));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Link do aviso: só endereço http(s) ou caminho do próprio site. */
export function linkSeguro(valor: unknown): string {
  const limpo = textoLivre(valor, LIMITES_SITE.url);
  if (!limpo) return '';
  if (limpo.startsWith('/') && !limpo.startsWith('//')) return limpo;
  return /^https?:\/\/[^\s]+$/i.test(limpo) ? limpo : '';
}

/** Junta o que foi salvo com o padrão: devolve sempre um conteúdo completo e seguro. */
export function normalizarInicio(bruto: unknown): ConteudoInicio {
  const d = INICIO_PADRAO;
  const r = registro(bruto);
  const aviso = registro(r.aviso);
  const hero = registro(r.hero);
  const dores = registro(r.dores);
  const passos = registro(r.passos);
  const ia = registro(r.ia);
  const publico = registro(r.publico);
  const limites = registro(r.limites);
  const destaques = registro(r.destaques);
  const planos = registro(r.planos);
  const final = registro(r.final);
  const blog = registro(r.blog);
  const faq = registro(r.faq);
  const foto = typeof hero.foto_midia_id === 'string' ? hero.foto_midia_id : '';
  const avisoTexto = textoLivre(aviso.texto, LIMITES_SITE.texto);
  return {
    aviso: {
      ativo: booleano(aviso.ativo, d.aviso.ativo) && Boolean(avisoTexto),
      texto: avisoTexto,
      link_rotulo: textoLivre(aviso.link_rotulo, LIMITES_SITE.curto),
      link_url: linkSeguro(aviso.link_url),
    },
    hero: {
      selo: texto(hero.selo, LIMITES_SITE.curto, d.hero.selo),
      titulo: texto(hero.titulo, LIMITES_SITE.titulo, d.hero.titulo),
      texto: texto(hero.texto, LIMITES_SITE.texto, d.hero.texto),
      botao_principal: texto(hero.botao_principal, 40, d.hero.botao_principal),
      botao_secundario: texto(hero.botao_secundario, 40, d.hero.botao_secundario),
      foto_midia_id: UUID.test(foto) ? foto.toLowerCase() : null,
      foto_alt: textoLivre(hero.foto_alt, LIMITES_SITE.item),
    },
    dores: {
      titulo: texto(dores.titulo, LIMITES_SITE.titulo, d.dores.titulo),
      itens: listaDeTextos(dores.itens, LIMITES_SITE.item, d.dores.itens),
      fecho: texto(dores.fecho, LIMITES_SITE.texto, d.dores.fecho),
    },
    passos: {
      titulo: texto(passos.titulo, LIMITES_SITE.titulo, d.passos.titulo),
      texto: texto(passos.texto, LIMITES_SITE.texto, d.passos.texto),
      itens: listaTitulada(passos.itens, d.passos.itens),
    },
    ia: {
      titulo: texto(ia.titulo, LIMITES_SITE.titulo, d.ia.titulo),
      texto: texto(ia.texto, LIMITES_SITE.texto, d.ia.texto),
      texto_2: texto(ia.texto_2, LIMITES_SITE.texto, d.ia.texto_2),
    },
    publico: {
      titulo: texto(publico.titulo, LIMITES_SITE.titulo, d.publico.titulo),
      cartoes: cartoes(publico.cartoes, d.publico.cartoes),
    },
    limites: {
      titulo: texto(limites.titulo, LIMITES_SITE.titulo, d.limites.titulo),
      itens: listaTitulada(limites.itens, d.limites.itens),
    },
    destaques: {
      mostrar: booleano(destaques.mostrar, d.destaques.mostrar),
      titulo: texto(destaques.titulo, LIMITES_SITE.titulo, d.destaques.titulo),
      texto: texto(destaques.texto, LIMITES_SITE.texto, d.destaques.texto),
    },
    planos: {
      mostrar: booleano(planos.mostrar, d.planos.mostrar),
      titulo: texto(planos.titulo, LIMITES_SITE.titulo, d.planos.titulo),
      texto: texto(planos.texto, LIMITES_SITE.texto, d.planos.texto),
    },
    final: {
      titulo: texto(final.titulo, LIMITES_SITE.titulo, d.final.titulo),
      texto_com_cadastro: texto(
        final.texto_com_cadastro,
        LIMITES_SITE.texto,
        d.final.texto_com_cadastro,
      ),
      texto_sem_cadastro: texto(
        final.texto_sem_cadastro,
        LIMITES_SITE.texto,
        d.final.texto_sem_cadastro,
      ),
    },
    blog: {
      titulo: texto(blog.titulo, LIMITES_SITE.titulo, d.blog.titulo),
      texto: texto(blog.texto, LIMITES_SITE.texto, d.blog.texto),
    },
    faq: {
      titulo: texto(faq.titulo, LIMITES_SITE.titulo, d.faq.titulo),
      perguntas: perguntas(faq.perguntas, d.faq.perguntas),
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Blog: texto simples <-> blocos.
// ---------------------------------------------------------------------------------------------

/**
 * Converte o texto digitado no painel em blocos:
 * - linha que começa com "## " vira subtítulo;
 * - linhas seguidas que começam com "- " viram uma lista;
 * - o resto vira parágrafo (linhas em branco separam parágrafos).
 */
export function textoParaBlocos(entrada: string): BlocoSite[] {
  const blocos: BlocoSite[] = [];
  let paragrafo: string[] = [];
  let lista: string[] = [];
  const fecharParagrafo = () => {
    const p = paragrafo.join(' ').replace(/\s+/g, ' ').trim();
    if (p) blocos.push({ p });
    paragrafo = [];
  };
  const fecharLista = () => {
    if (lista.length) blocos.push({ ul: lista });
    lista = [];
  };
  for (const bruta of entrada.replace(/\r\n?/g, '\n').split('\n')) {
    const linha = bruta.trim();
    if (!linha) {
      fecharParagrafo();
      fecharLista();
      continue;
    }
    if (linha.startsWith('## ')) {
      fecharParagrafo();
      fecharLista();
      const h = linha.slice(3).trim();
      if (h) blocos.push({ h });
      continue;
    }
    if (/^[-•*]\s+/.test(linha)) {
      fecharParagrafo();
      const item = linha.replace(/^[-•*]\s+/, '').trim();
      if (item) lista.push(item);
      continue;
    }
    fecharLista();
    paragrafo.push(linha);
  }
  fecharParagrafo();
  fecharLista();
  return blocos;
}

/** Caminho inverso, para editar um post salvo. */
export function blocosParaTexto(blocos: readonly BlocoSite[]): string {
  return blocos
    .map((bloco) => {
      if ('h' in bloco) return `## ${bloco.h}`;
      if ('ul' in bloco) return bloco.ul.map((item) => `- ${item}`).join('\n');
      return bloco.p;
    })
    .join('\n\n');
}

/** Blocos válidos vindos do banco (ignora o que não for subtítulo, parágrafo ou lista). */
export function blocosValidos(valor: unknown): BlocoSite[] {
  if (!Array.isArray(valor)) return [];
  const blocos: BlocoSite[] = [];
  for (const item of valor) {
    const r = registro(item);
    if (typeof r.h === 'string' && r.h.trim()) blocos.push({ h: r.h.trim() });
    else if (typeof r.p === 'string' && r.p.trim()) blocos.push({ p: r.p.trim() });
    else if (Array.isArray(r.ul)) {
      const ul = r.ul.filter((x): x is string => typeof x === 'string' && Boolean(x.trim()));
      if (ul.length) blocos.push({ ul: ul.map((x) => x.trim()) });
    }
  }
  return blocos;
}

/** Endereço amigável a partir do título: "Lei 14.133: prazos" -> "lei-14-133-prazos". */
export function slugDoTitulo(titulo: string): string {
  return titulo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
}

export function slugValido(slug: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 80;
}

/** Minutos de leitura (cerca de 200 palavras por minuto, no mínimo 1). */
export function leituraEstimada(blocos: readonly BlocoSite[]): number {
  const palavras = blocos
    .map((bloco) => ('h' in bloco ? bloco.h : 'ul' in bloco ? bloco.ul.join(' ') : bloco.p))
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(palavras / 200));
}
