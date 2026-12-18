/**
 * Questionário do perfil da empresa: poucas perguntas de múltipla escolha, respondidas em um
 * minuto, que dizem o que a empresa faz e em que ponto está nas licitações. A partir delas o
 * sistema calcula a maturidade, sugere o plano e indica por onde começar. A mesma regra roda
 * no painel (prévia) e na API (o que fica gravado).
 */

export type Opcao = { valor: string; rotulo: string };
export type Questao = {
  id: string;
  pergunta: string;
  ajuda?: string;
  opcoes: readonly Opcao[];
};

export const QUESTIONARIO_EMPRESA: readonly Questao[] = [
  {
    id: 'porte',
    pergunta: 'Qual é o porte da empresa?',
    opcoes: [
      { valor: 'mei', rotulo: 'MEI' },
      { valor: 'me', rotulo: 'Microempresa (ME)' },
      { valor: 'epp', rotulo: 'Empresa de pequeno porte (EPP)' },
      { valor: 'media_grande', rotulo: 'Média ou grande' },
    ],
  },
  {
    id: 'fornece',
    pergunta: 'O que a empresa fornece?',
    opcoes: [
      { valor: 'produtos', rotulo: 'Produtos' },
      { valor: 'servicos', rotulo: 'Serviços' },
      { valor: 'obras', rotulo: 'Obras e engenharia' },
      { valor: 'misto', rotulo: 'Mais de um desses' },
    ],
  },
  {
    id: 'experiencia',
    pergunta: 'Qual é a experiência com licitações?',
    opcoes: [
      { valor: 'nunca', rotulo: 'Nunca participei' },
      { valor: 'participou', rotulo: 'Já participei, ainda sem vitória' },
      { valor: 'algumas', rotulo: 'Já ganhei algumas' },
      { valor: 'regular', rotulo: 'Vendo para o governo com frequência' },
    ],
  },
  {
    id: 'volume',
    pergunta: 'Quantas licitações quer disputar por mês?',
    opcoes: [
      { valor: '1-2', rotulo: '1 ou 2' },
      { valor: '3-5', rotulo: '3 a 5' },
      { valor: '6-10', rotulo: '6 a 10' },
      { valor: '10+', rotulo: 'Mais de 10' },
    ],
  },
  {
    id: 'alcance',
    pergunta: 'Onde a empresa consegue entregar?',
    opcoes: [
      { valor: 'cidade', rotulo: 'Na minha cidade e região' },
      { valor: 'estado', rotulo: 'No meu estado' },
      { valor: 'regiao', rotulo: 'Em alguns estados' },
      { valor: 'brasil', rotulo: 'No Brasil todo' },
    ],
  },
  {
    id: 'equipe',
    pergunta: 'Quem cuida das licitações?',
    opcoes: [
      { valor: 'so_eu', rotulo: 'Só eu' },
      { valor: '2-3', rotulo: '2 ou 3 pessoas' },
      { valor: '4+', rotulo: '4 pessoas ou mais' },
      { valor: 'terceiro', rotulo: 'Uma assessoria externa' },
    ],
  },
  {
    id: 'documentacao',
    pergunta: 'Como está a documentação de habilitação (certidões, balanço, atestados)?',
    opcoes: [
      { valor: 'em_dia', rotulo: 'Em dia e organizada' },
      { valor: 'parcial', rotulo: 'Parte em dia, parte não' },
      { valor: 'nao_sei', rotulo: 'Não sei ou não tenho' },
    ],
  },
  {
    id: 'dificuldade',
    pergunta: 'Qual é a maior dificuldade hoje?',
    opcoes: [
      { valor: 'achar', rotulo: 'Achar os editais certos' },
      { valor: 'ler', rotulo: 'Entender o edital' },
      { valor: 'documentos', rotulo: 'Juntar a documentação' },
      { valor: 'preco', rotulo: 'Definir o preço' },
      { valor: 'prazos', rotulo: 'Não perder prazos' },
      { valor: 'concorrencia', rotulo: 'Ganhar da concorrência' },
    ],
  },
  {
    id: 'objetivo',
    pergunta: 'Qual é o objetivo para os próximos 6 meses?',
    opcoes: [
      { valor: 'primeira', rotulo: 'Fazer a primeira venda ao governo' },
      { valor: 'crescer', rotulo: 'Ganhar mais licitações' },
      { valor: 'organizar', rotulo: 'Organizar a equipe e o processo' },
    ],
  },
];

export type RespostasEmpresa = Partial<Record<string, string>>;

export type AnalisePerfil = {
  maturidade: 'iniciante' | 'intermediario' | 'avancado';
  pontuacao: number;
  plano_sugerido: 'empresa-essencial' | 'empresa-profissional' | 'empresa-equipe';
  recomendacoes: string[];
  respondidas: number;
};

/** Só guarda respostas de perguntas e opções que existem (o resto é descartado). */
export function limparRespostas(entrada: Record<string, unknown>): RespostasEmpresa {
  const limpo: RespostasEmpresa = {};
  for (const questao of QUESTIONARIO_EMPRESA) {
    const valor = entrada[questao.id];
    if (typeof valor === 'string' && questao.opcoes.some((opcao) => opcao.valor === valor)) {
      limpo[questao.id] = valor;
    }
  }
  return limpo;
}

const PONTOS: Record<string, Record<string, number>> = {
  experiencia: { nunca: 0, participou: 15, algumas: 30, regular: 40 },
  documentacao: { nao_sei: 0, parcial: 10, em_dia: 20 },
  equipe: { so_eu: 5, terceiro: 10, '2-3': 15, '4+': 20 },
  volume: { '1-2': 5, '3-5': 10, '6-10': 15, '10+': 20 },
};

const RECOMENDA: Record<string, string> = {
  achar:
    'Preencha o Meu perfil no Alerta de Licitações e salve buscas: os editais certos chegam sozinhos.',
  ler: 'Use a tela do edital com o Hexa: resumo, riscos e documentos exigidos em poucos minutos.',
  documentos:
    'Cadastre as certidões em Documentos e use "Preparar documentação" em cada oportunidade.',
  preco: 'Antes de cada disputa, consulte Preços pagos e calcule o piso no Simulador.',
  prazos: 'Siga a Agenda e os avisos do sino: o sistema lembra de prazos e documentos vencendo.',
  concorrencia:
    'Pesquise quem vence no seu nicho em Consulta de concorrência e acompanhe esses fornecedores.',
};

export function analisarPerfil(respostas: RespostasEmpresa): AnalisePerfil {
  let pontuacao = 0;
  for (const [id, tabela] of Object.entries(PONTOS)) {
    const valor = respostas[id];
    if (valor) pontuacao += tabela[valor] ?? 0;
  }
  pontuacao = Math.max(0, Math.min(100, pontuacao));
  const maturidade = pontuacao >= 65 ? 'avancado' : pontuacao >= 30 ? 'intermediario' : 'iniciante';

  const grande =
    respostas.volume === '10+' ||
    respostas.equipe === '4+' ||
    (respostas.volume === '6-10' && respostas.equipe !== 'so_eu');
  const medio =
    respostas.volume === '6-10' ||
    respostas.volume === '3-5' ||
    respostas.equipe === '2-3' ||
    respostas.experiencia === 'regular';
  const plano_sugerido = grande
    ? 'empresa-equipe'
    : medio
      ? 'empresa-profissional'
      : 'empresa-essencial';

  const recomendacoes: string[] = [];
  const dificuldade = respostas.dificuldade;
  if (dificuldade && RECOMENDA[dificuldade]) recomendacoes.push(RECOMENDA[dificuldade]);
  if (respostas.documentacao && respostas.documentacao !== 'em_dia') {
    recomendacoes.push(
      'Organize a habilitação primeiro: sem certidões em dia a empresa é inabilitada mesmo com o menor preço.',
    );
  }
  if (respostas.experiencia === 'nunca' || respostas.objetivo === 'primeira') {
    recomendacoes.push(
      'Comece por dispensas e pregões de valor menor na sua região: são o caminho mais curto para a primeira venda.',
    );
  }
  if (respostas.equipe && respostas.equipe !== 'so_eu') {
    recomendacoes.push(
      'Convide a equipe com um acesso por pessoa e dê um responsável a cada tarefa das oportunidades.',
    );
  }
  if (respostas.alcance === 'cidade' || respostas.alcance === 'estado') {
    recomendacoes.push(
      'Marque só os estados onde você entrega no Meu perfil: menos ruído e editais mais viáveis.',
    );
  }
  for (const texto of Object.values(RECOMENDA)) {
    if (recomendacoes.length >= 3) break;
    if (!recomendacoes.includes(texto)) recomendacoes.push(texto);
  }

  return {
    maturidade,
    pontuacao,
    plano_sugerido,
    recomendacoes: recomendacoes.slice(0, 4),
    respondidas: Object.keys(respostas).length,
  };
}

export const MATURIDADE_LABEL: Record<AnalisePerfil['maturidade'], string> = {
  iniciante: 'Iniciante',
  intermediario: 'Intermediária',
  avancado: 'Avançada',
};

/** Etapas da esteira de clientes (CRM da equipe), na ordem do funil. */
export const ETAPAS_CLIENTE = [
  { id: 'novo', rotulo: 'Cadastro novo' },
  { id: 'onboarding', rotulo: 'Configurando' },
  { id: 'teste', rotulo: 'Em teste grátis' },
  { id: 'negociacao', rotulo: 'Negociação' },
  { id: 'cliente', rotulo: 'Cliente ativo' },
  { id: 'em_risco', rotulo: 'Em risco' },
  { id: 'perdido', rotulo: 'Cancelado ou perdido' },
] as const;

export type EtapaCliente = (typeof ETAPAS_CLIENTE)[number]['id'];

/**
 * Etapa automática de um cliente, a partir do que o sistema já sabe. A equipe pode trocar
 * manualmente; a manual vence.
 */
export function etapaAutomatica(c: {
  assinatura_status: string | null;
  teste_fim_em: string | null;
  onboarding_concluido: boolean | null;
  ultimo_acesso: string | null;
  buscas_ativas: number;
  agora?: Date;
}): EtapaCliente {
  const agora = c.agora ?? new Date();
  const diasSemAcesso = c.ultimo_acesso
    ? (agora.getTime() - new Date(c.ultimo_acesso).getTime()) / 86_400_000
    : Number.POSITIVE_INFINITY;
  switch (c.assinatura_status) {
    case 'ativa':
      return diasSemAcesso > 14 ? 'em_risco' : 'cliente';
    case 'past_due':
      return 'em_risco';
    case 'cancelada':
    case 'expirada':
      return 'perdido';
    case 'trial': {
      const fim = c.teste_fim_em ? new Date(c.teste_fim_em).getTime() : null;
      if (fim !== null && fim < agora.getTime()) return 'perdido';
      if (fim !== null && fim - agora.getTime() <= 2 * 86_400_000) return 'negociacao';
      return 'teste';
    }
    default:
      if (!c.onboarding_concluido) return 'novo';
      return c.buscas_ativas > 0 || diasSemAcesso <= 7 ? 'onboarding' : 'novo';
  }
}
