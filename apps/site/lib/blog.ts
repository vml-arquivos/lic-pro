import { lerDaApi } from './conteudo';

/**
 * Artigos do blog. Cada artigo é uma lista de blocos simples (subtítulo, parágrafo, lista).
 *
 * Duas origens, juntas: os artigos fixos abaixo (POSTS, no código) e os posts escritos no
 * Painel admin (Blog e notícias), lidos do core-api. Um post do painel com o mesmo endereço
 * (slug) de um artigo fixo substitui o fixo. Sem a API, o blog mostra só os fixos.
 */
export type Bloco = { h: string } | { p: string } | { ul: string[] };

export type Post = {
  slug: string;
  titulo: string;
  resumo: string;
  categoria: Categoria;
  publicado: string; // AAAA-MM-DD
  atualizado?: string;
  leituraMin: number;
  corpo: Bloco[];
  /** Foto de capa (posts do painel). */
  capa?: string | null;
  tipo?: 'artigo' | 'noticia';
};

export const CATEGORIAS = {
  'primeiros-passos': 'Primeiros passos',
  'lei-14133': 'Lei 14.133',
  habilitacao: 'Habilitação',
  disputa: 'Pregão e disputa',
  atualizacoes: 'Atualizações',
  noticias: 'Notícias',
} as const;
export type Categoria = keyof typeof CATEGORIAS;

export function nomeDaCategoria(categoria: string): string {
  return CATEGORIAS[categoria as Categoria] ?? 'Atualizações';
}

export const POSTS: Post[] = [
  {
    slug: 'como-vender-para-o-governo',
    titulo: 'Como vender para o governo: o caminho para a primeira licitação',
    resumo:
      'Do CNPJ certo à primeira proposta: o que uma empresa precisa ter pronto antes de disputar uma licitação pública.',
    categoria: 'primeiros-passos',
    publicado: '2026-12-19',
    leituraMin: 7,
    corpo: [
      {
        p: 'Prefeituras, estados, hospitais, universidades e órgãos federais compram de tudo, todos os dias: material de limpeza, alimentos, equipamentos, serviços de manutenção, software e obras. Para vender para eles, a empresa precisa participar de licitações, que seguem regras públicas e iguais para todos. A boa notícia é que o caminho é previsível.',
      },
      { h: '1. Confira se o seu CNPJ combina com o que você quer vender' },
      {
        p: 'O objeto da licitação precisa ser compatível com as atividades da empresa. Revise as atividades (CNAE) do seu cartão CNPJ e o objeto social do contrato social. Se você quer vender um produto que não aparece ali, ajuste antes de disputar.',
      },
      { h: '2. Deixe os documentos de habilitação em dia' },
      {
        p: 'Quase todo edital pede documentos que provam que a empresa existe, está regular com impostos e trabalhadores, tem saúde financeira e já fez algo parecido. Certidões vencem: o ideal é ter uma pasta organizada com a data de validade de cada uma.',
      },
      {
        ul: [
          'Contrato social e alterações, e documento do representante',
          'Certidões de regularidade federal, estadual, municipal, FGTS e trabalhista',
          'Balanço patrimonial e certidão de falência, quando pedidos',
          'Atestados de capacidade técnica de clientes anteriores',
        ],
      },
      { h: '3. Faça os cadastros nos portais' },
      {
        p: 'As licitações eletrônicas acontecem em portais de compras. O governo federal usa o Compras.gov.br, e estados e municípios usam o mesmo portal ou outros sistemas. Cada portal pede um cadastro do fornecedor, normalmente com certificado digital da empresa. Faça isso com antecedência, porque a liberação pode levar dias.',
      },
      { h: '4. Encontre as licitações certas' },
      {
        p: 'Desde a Lei 14.133/2021, os órgãos publicam suas licitações no Portal Nacional de Contratações Públicas (PNCP). É ali que vale procurar pelo que você vende, filtrando por região e modalidade. Uma busca salva, que avisa quando aparece algo novo, evita descobrir a oportunidade depois do prazo.',
      },
      { h: '5. Leia o edital antes de decidir' },
      {
        p: 'O edital é a regra do jogo. Antes de investir tempo na proposta, confira o objeto, a data da disputa, os documentos exigidos, o prazo de entrega, a forma de pagamento e as penalidades. Se algo estiver confuso, use o pedido de esclarecimento dentro do prazo.',
      },
      { h: '6. Monte o preço com base em dados' },
      {
        p: 'Veja quanto o governo já pagou por itens parecidos e considere frete, impostos, prazo de pagamento e margem. Preço baixo demais pode ser desclassificado por inexequibilidade; alto demais perde a disputa.',
      },
      { h: '7. Dispute e acompanhe' },
      {
        p: 'No pregão eletrônico, você envia a proposta antes da sessão e disputa por lances no dia marcado. Depois vêm a análise da proposta, a habilitação, os recursos e a homologação. Ganhar é o começo: entregar no prazo e com qualidade é o que gera atestados para as próximas licitações.',
      },
    ],
  },
  {
    slug: 'o-que-e-pncp',
    titulo: 'O que é o PNCP e como encontrar licitações nele',
    resumo:
      'O Portal Nacional de Contratações Públicas reúne editais de todo o país. Entenda o que tem lá e como usar a seu favor.',
    categoria: 'lei-14133',
    publicado: '2026-12-19',
    leituraMin: 5,
    corpo: [
      {
        p: 'O Portal Nacional de Contratações Públicas (PNCP) foi criado pela Lei 14.133/2021 para centralizar, em um só lugar, a divulgação das contratações públicas do país. União, estados, municípios, autarquias e fundações publicam ali seus editais, avisos, atas e contratos.',
      },
      { h: 'O que você encontra no PNCP' },
      {
        ul: [
          'Editais e avisos de licitação, com os arquivos anexos',
          'Dispensas e inexigibilidades',
          'Atas de registro de preços',
          'Contratos assinados e seus valores',
          'Planos anuais de contratações dos órgãos',
        ],
      },
      { h: 'Por que o PNCP importa para quem vende' },
      {
        p: 'Antes, cada órgão divulgava suas compras em um lugar diferente. Com o PNCP, dá para acompanhar o mercado inteiro de uma vez. Além das oportunidades abertas, os contratos e as atas mostram quanto os órgãos pagaram e quem venceu, o que ajuda a montar preço e conhecer a concorrência.',
      },
      { h: 'Como buscar de forma eficiente' },
      {
        ul: [
          'Use palavras do objeto como o órgão escreveria: "material de limpeza", "gêneros alimentícios", "manutenção predial".',
          'Filtre por estado e município onde você consegue entregar.',
          'Separe modalidades: pregão, concorrência e dispensa têm ritmos diferentes.',
          'Olhe a data de abertura antes de tudo: não adianta achar uma licitação que fecha amanhã.',
        ],
      },
      {
        p: 'Fazer isso à mão todo dia toma tempo. No LicitAI Pro, a busca no PNCP roda sozinha, todos os dias, com as palavras e regiões que você definir, e avisa por e-mail quando aparece algo novo.',
      },
    ],
  },
  {
    slug: 'documentos-de-habilitacao-lei-14133',
    titulo: 'Documentos de habilitação na Lei 14.133: checklist para não ser inabilitado',
    resumo:
      'Habilitação jurídica, fiscal, social, trabalhista, econômico-financeira e técnica: o que normalmente é pedido e como se preparar.',
    categoria: 'habilitacao',
    publicado: '2026-12-19',
    leituraMin: 6,
    corpo: [
      {
        p: 'Na habilitação, o órgão confere se a empresa tem condições de cumprir o contrato. A Lei 14.133/2021 organiza essa análise em grupos de documentos. O edital diz exatamente quais são exigidos naquela licitação, mas os grupos se repetem.',
      },
      { h: 'Habilitação jurídica' },
      {
        p: 'Prova que a empresa existe e quem pode representá-la: ato constitutivo (contrato social ou estatuto) com alterações, documento do representante e, quando for o caso, autorização para funcionar.',
      },
      { h: 'Habilitação fiscal, social e trabalhista' },
      {
        ul: [
          'Inscrição no CNPJ e, quando pedida, inscrição estadual ou municipal',
          'Certidão de regularidade com a Fazenda federal (inclui débitos previdenciários)',
          'Certidões de regularidade estadual e municipal, conforme o objeto',
          'Certificado de regularidade do FGTS',
          'Certidão negativa de débitos trabalhistas',
        ],
      },
      { h: 'Qualificação econômico-financeira' },
      {
        p: 'Mostra a saúde financeira: balanço patrimonial dos últimos exercícios, índices contábeis quando o edital pedir e certidão negativa de falência. Alguns editais pedem capital ou patrimônio líquido mínimo.',
      },
      { h: 'Qualificação técnica' },
      {
        p: 'Prova que a empresa já fez algo compatível com o objeto, normalmente por atestados de capacidade técnica emitidos por clientes. Em obras e serviços de engenharia, entram também registro no conselho profissional e responsável técnico.',
      },
      { h: 'Como evitar a inabilitação' },
      {
        ul: [
          'Tenha uma lista com a data de validade de cada certidão e renove antes de vencer.',
          'Leia o item de habilitação do edital e compare com a sua pasta, documento por documento.',
          'Confira se o atestado técnico é compatível com o objeto e as quantidades pedidas.',
          'Guarde as versões em PDF assinadas e legíveis, prontas para enviar.',
        ],
      },
      {
        p: 'Microempresas e empresas de pequeno porte têm regras especiais para a regularidade fiscal. Veja o artigo sobre os benefícios da ME e EPP.',
      },
    ],
  },
  {
    slug: 'pregao-eletronico-passo-a-passo',
    titulo: 'Pregão eletrônico passo a passo para fornecedores',
    resumo:
      'Da proposta inicial à homologação: como funciona a sessão de lances e o que fazer em cada fase.',
    categoria: 'disputa',
    publicado: '2026-12-19',
    leituraMin: 6,
    corpo: [
      {
        p: 'O pregão é a modalidade usada para comprar bens e serviços comuns, aqueles que podem ser descritos de forma objetiva no edital. É a modalidade mais frequente e quase sempre acontece de forma eletrônica.',
      },
      { h: '1. Cadastro da proposta' },
      {
        p: 'Antes da sessão, você cadastra a proposta no portal indicado no edital, com preço, marca e modelo quando pedidos, e as declarações exigidas. Fique atento ao horário limite.',
      },
      { h: '2. Sessão de lances' },
      {
        p: 'No dia e hora marcados, o pregoeiro abre a sessão e os fornecedores disputam por lances. O edital define o modo de disputa, que pode ser aberto, em que os lances são públicos e a sessão se prorroga com novos lances, ou aberto e fechado, com uma rodada final de lance fechado. Entre na sessão com o seu preço mínimo definido.',
      },
      { h: '3. Aceitação da proposta' },
      {
        p: 'Encerrados os lances, o pregoeiro analisa a proposta do primeiro colocado, pode negociar um preço melhor e pede a proposta ajustada e documentos complementares em prazo curto, às vezes de poucas horas.',
      },
      { h: '4. Habilitação' },
      {
        p: 'O pregoeiro confere os documentos de habilitação do vencedor. Se ele for inabilitado, o próximo colocado é chamado.',
      },
      { h: '5. Recurso' },
      {
        p: 'Quem quiser recorrer deve manifestar a intenção logo após o resultado, na própria sessão, e apresentar as razões no prazo de 3 dias úteis, conforme o art. 165 da Lei 14.133. Os demais podem apresentar contrarrazões no mesmo prazo.',
      },
      { h: '6. Adjudicação e homologação' },
      {
        p: 'Resolvidos os recursos, o objeto é adjudicado ao vencedor e a autoridade homologa a licitação. Depois vêm a assinatura do contrato ou da ata e a emissão de empenhos.',
      },
      { h: 'Erros comuns' },
      {
        ul: [
          'Não acompanhar o chat do pregoeiro e perder um prazo de envio.',
          'Dar lance sem saber o seu preço mínimo.',
          'Deixar uma certidão vencer entre a proposta e a habilitação.',
          'Esquecer de manifestar a intenção de recurso na hora certa.',
        ],
      },
    ],
  },
  {
    slug: 'prazos-da-lei-14133',
    titulo: 'Os prazos da Lei 14.133 que o fornecedor não pode perder',
    resumo:
      'Prazo mínimo do edital, esclarecimento, impugnação e recurso: os números que mais pesam na rotina de quem licita.',
    categoria: 'lei-14133',
    publicado: '2026-12-19',
    leituraMin: 4,
    corpo: [
      {
        p: 'Em licitação, perder um prazo costuma ser definitivo. A maioria dos prazos da Lei 14.133/2021 é contada em dias úteis. Estes são os que mais aparecem na rotina do fornecedor.',
      },
      { h: 'Prazo mínimo entre o edital e as propostas (art. 55)' },
      {
        ul: [
          'Compra de bens por menor preço ou maior desconto: 8 dias úteis.',
          'Serviços comuns e obras e serviços comuns de engenharia por menor preço ou maior desconto: 10 dias úteis.',
          'Outros casos têm prazos maiores, que podem chegar a 60 dias úteis.',
        ],
      },
      {
        p: 'Na prática, isso significa que uma licitação de bens publicada hoje pode ter disputa em pouco mais de uma semana. Quem descobre a oportunidade tarde tem pouco tempo para ler o edital e juntar documentos.',
      },
      { h: 'Esclarecimento e impugnação (art. 164)' },
      {
        p: 'Qualquer pessoa pode pedir esclarecimento ou impugnar o edital até 3 dias úteis antes da data de abertura. A resposta deve ser divulgada no sítio oficial em até 3 dias úteis.',
      },
      { h: 'Recurso (art. 165)' },
      {
        p: 'Contra o julgamento das propostas ou a habilitação, o prazo de recurso é de 3 dias úteis, e as contrarrazões têm o mesmo prazo. No pregão, a intenção de recorrer deve ser manifestada imediatamente na sessão.',
      },
      { h: 'Como não depender da memória' },
      {
        p: 'Coloque cada prazo na agenda assim que decidir participar: data do esclarecimento, da impugnação, da disputa e da entrega dos documentos. No LicitAI Pro, a leitura do edital separa essas datas e leva para a agenda da equipe.',
      },
    ],
  },
  {
    slug: 'beneficios-me-epp-licitacoes',
    titulo: 'Benefícios para microempresas e empresas de pequeno porte em licitações',
    resumo:
      'Empate ficto, prazo extra para regularidade fiscal e licitações exclusivas: as vantagens previstas na Lei Complementar 123.',
    categoria: 'primeiros-passos',
    publicado: '2026-12-19',
    leituraMin: 5,
    corpo: [
      {
        p: 'A Lei Complementar 123/2006 garante tratamento diferenciado às microempresas (ME) e empresas de pequeno porte (EPP) nas compras públicas, e a Lei 14.133/2021 manteve esses benefícios. Eles fazem diferença real na disputa.',
      },
      { h: 'Regularidade fiscal com prazo extra' },
      {
        p: 'A ME ou EPP deve apresentar as certidões mesmo que tenham alguma restrição. Se for a vencedora, ganha 5 dias úteis, prorrogáveis por igual período, para regularizar a situação fiscal e trabalhista.',
      },
      { h: 'Empate ficto' },
      {
        p: 'Quando a proposta da ME ou EPP fica até 10% acima da melhor proposta de uma empresa maior, considera-se empate, e a pequena pode cobrir o preço. No pregão, essa margem é de 5%.',
      },
      { h: 'Licitações exclusivas e cotas' },
      {
        ul: [
          'Itens de até R$ 80 mil devem ser exclusivos para ME e EPP.',
          'Em compras de bens divisíveis, pode haver cota de até 25% reservada a elas.',
          'Em obras e serviços, o edital pode exigir subcontratação de pequenas empresas.',
        ],
      },
      { h: 'Atenção ao limite de faturamento' },
      {
        p: 'A Lei 14.133 restringe esses benefícios quando a empresa já celebrou, no ano, contratos com a administração em valor que ultrapasse o limite de receita bruta de uma EPP. Também não se aplicam quando o valor estimado do item supera esse limite. Confira antes de declarar a condição de ME ou EPP: declaração falsa gera penalidades.',
      },
    ],
  },
  {
    slug: 'dispensa-de-licitacao-valores-2026',
    titulo: 'Dispensa de licitação em 2026: valores atualizados e como participar',
    resumo:
      'O Decreto 12.807/2025 atualizou os valores da Lei 14.133. Veja os limites da dispensa e como acompanhar essas compras.',
    categoria: 'atualizacoes',
    publicado: '2026-12-19',
    leituraMin: 4,
    corpo: [
      {
        p: 'Os valores da Lei 14.133/2021 são atualizados todo ano por decreto. Para 2026, vale o Decreto 12.807, de 29 de dezembro de 2025, em vigor desde 1º de janeiro de 2026.',
      },
      { h: 'Limites da dispensa por valor em 2026' },
      {
        ul: [
          'Obras, serviços de engenharia e manutenção de veículos: abaixo de R$ 130.984,20.',
          'Outros serviços e compras: abaixo de R$ 65.492,11.',
        ],
      },
      {
        p: 'Os valores para 2027 devem ser publicados em novo decreto no fim do ano. Confira sempre a norma em vigor no portal oficial do Planalto ou no PNCP.',
      },
      { h: 'Por que a dispensa interessa às pequenas empresas' },
      {
        p: 'As dispensas por valor são compras menores, mais frequentes e com rito mais simples. Muitas acontecem na forma de dispensa eletrônica, com aviso público e disputa rápida por lances. Para empresas que estão começando, é uma boa porta de entrada e uma forma de conseguir os primeiros atestados técnicos.',
      },
      { h: 'Como acompanhar' },
      {
        p: 'Os avisos de dispensa também são publicados no PNCP. Uma busca salva com o seu segmento e região, incluindo a modalidade dispensa, ajuda a não perder essas oportunidades, que costumam ter prazos curtos.',
      },
    ],
  },
  {
    slug: 'como-ler-um-edital',
    titulo: 'Como ler um edital de licitação sem perder o que importa',
    resumo:
      'Um roteiro de leitura para decidir em minutos se vale participar, e o que conferir antes de montar a proposta.',
    categoria: 'primeiros-passos',
    publicado: '2026-12-19',
    leituraMin: 5,
    corpo: [
      {
        p: 'Editais são longos e repetem muito texto padrão. Não é preciso ler tudo na mesma profundidade: uma ordem de leitura ajuda a decidir rápido se vale participar e a não perder o que realmente pesa.',
      },
      { h: 'Primeira leitura: dá para participar?' },
      {
        ul: [
          'Objeto e termo de referência: o que exatamente está sendo comprado, em que quantidade.',
          'Data e horário da sessão e o portal onde ela acontece.',
          'Local e prazo de entrega ou de execução.',
          'Se a licitação é exclusiva para ME e EPP ou tem cota reservada.',
        ],
      },
      { h: 'Segunda leitura: o que vão exigir de mim?' },
      {
        ul: [
          'Lista de documentos de habilitação, principalmente a qualificação técnica.',
          'Amostras, catálogos, laudos ou visita técnica.',
          'Garantia de proposta ou de contrato.',
        ],
      },
      { h: 'Terceira leitura: o contrato vale a pena?' },
      {
        ul: [
          'Prazo e forma de pagamento.',
          'Penalidades por atraso e por não cumprimento.',
          'Reajuste e vigência do contrato ou da ata.',
        ],
      },
      { h: 'Use as ferramentas a seu favor' },
      {
        p: 'No LicitAI Pro, você envia o edital e a IA devolve esses pontos organizados, cada um com a página e o trecho de onde saiu. Assim a leitura vira conferência: você vai direto ao trecho e confirma.',
      },
    ],
  },
];

export function postsOrdenados(): Post[] {
  return [...POSTS].sort((a, b) => b.publicado.localeCompare(a.publicado));
}

export function encontrarPost(slug: string): Post | undefined {
  return POSTS.find((post) => post.slug === slug);
}

export function dataBr(iso: string): string {
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

// ---------------------------------------------------------------------------------------------
// Posts do Painel admin
// ---------------------------------------------------------------------------------------------

type PostDaApi = {
  slug: string;
  tipo: 'artigo' | 'noticia';
  titulo: string;
  resumo: string;
  categoria: string;
  capa_midia_id: string | null;
  publicado_em: string;
  updated_at: string;
  leitura_min: number;
  corpo?: unknown;
};

/** Data AAAA-MM-DD no fuso de Brasília. */
function diaBr(iso: string): string {
  const data = new Date(iso);
  return Number.isNaN(data.getTime())
    ? new Date().toISOString().slice(0, 10)
    : data.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}

function blocos(valor: unknown): Bloco[] {
  if (!Array.isArray(valor)) return [];
  return valor.filter((bloco): bloco is Bloco => {
    if (!bloco || typeof bloco !== 'object') return false;
    const b = bloco as Record<string, unknown>;
    return (
      typeof b.h === 'string' ||
      typeof b.p === 'string' ||
      (Array.isArray(b.ul) && b.ul.every((item) => typeof item === 'string'))
    );
  });
}

function doPainel(post: PostDaApi): Post {
  const publicado = diaBr(post.publicado_em);
  const atualizado = diaBr(post.updated_at);
  return {
    slug: post.slug,
    titulo: post.titulo,
    resumo: post.resumo,
    categoria: (post.categoria in CATEGORIAS ? post.categoria : 'atualizacoes') as Categoria,
    publicado,
    ...(atualizado > publicado ? { atualizado } : {}),
    leituraMin: Math.max(1, post.leitura_min || 1),
    corpo: blocos(post.corpo),
    capa: post.capa_midia_id,
    tipo: post.tipo,
  };
}

/** Todos os posts (fixos e do painel), do mais novo para o mais antigo. */
export async function carregarPosts(): Promise<Post[]> {
  const dados = await lerDaApi<{ posts?: PostDaApi[] }>('/public/site/posts');
  const doBanco = (dados?.posts ?? []).map(doPainel);
  const enderecos = new Set(doBanco.map((post) => post.slug));
  return [...doBanco, ...POSTS.filter((post) => !enderecos.has(post.slug))].sort((a, b) =>
    b.publicado.localeCompare(a.publicado),
  );
}

/** Um post: o do painel tem prioridade; sem ele, o artigo fixo. */
export async function carregarPost(slug: string): Promise<Post | undefined> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) return undefined;
  const dados = await lerDaApi<{ post?: PostDaApi }>(`/public/site/posts/${slug}`);
  if (dados?.post) return doPainel(dados.post);
  return encontrarPost(slug);
}
