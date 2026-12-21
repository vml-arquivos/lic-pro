/**
 * Conteúdo da página inicial: tipos e texto padrão.
 *
 * Cópia de `packages/shared/src/site.ts` (o site não depende do pacote compartilhado). O texto
 * padrão só aparece quando a API não responde; o normal é o site receber o conteúdo já completo
 * de `/public/site/inicio`. Ao mudar o padrão lá, atualize aqui também.
 */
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
