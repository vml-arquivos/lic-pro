/**
 * Ações rápidas do Hexa: pedidos prontos que mudam com a tela em que a pessoa está.
 * Um toque manda o pedido; a pessoa continua podendo escrever o que quiser.
 */

const EDITAL_NA_TELA =
  /^\/radar\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/?$/i;

export type Atalho = { rotulo: string; pedido: string };

const NO_EDITAL: Atalho[] = [
  {
    rotulo: 'Vale a pena?',
    pedido:
      'Analise este edital e me diga se vale a pena participar: valor, prazos, exigências, concorrência e riscos.',
  },
  {
    rotulo: 'Checklist de habilitação',
    pedido:
      'Monte o checklist completo de documentos de habilitação deste edital, em ordem de prioridade.',
  },
  {
    rotulo: 'Preço x mercado',
    pedido:
      'Compare os itens que mais pesam neste edital com os preços pagos em outras compras e mostre onde há margem e onde há risco.',
  },
  {
    rotulo: 'Pedido de esclarecimento',
    pedido:
      'Escreva um pedido de esclarecimento para este edital sobre os pontos que estão confusos ou que podem restringir a disputa.',
  },
  {
    rotulo: 'Quem disputa',
    pedido: 'Quem costuma vencer compras parecidas com este edital e deste órgão, e por quanto?',
  },
];

const EMPRESA: Atalho[] = [
  {
    rotulo: 'Minha semana',
    pedido: 'Faça um relatório da minha semana: prazos, oportunidades e o que fazer primeiro.',
  },
  {
    rotulo: 'Buscar licitações',
    pedido:
      'Busque as melhores licitações abertas para o perfil da minha empresa e diga por que cada uma vale.',
  },
  {
    rotulo: 'Documentos vencendo',
    pedido: 'Algum documento ou certidão vence antes dos meus próximos prazos?',
  },
  {
    rotulo: 'Plano de ação',
    pedido: 'Monte um plano de ação para eu ganhar mais licitações nos próximos 30 dias.',
  },
];

const ADMINISTRACAO: Atalho[] = [
  {
    rotulo: 'Relatório da operação',
    pedido:
      'Faça um relatório executivo da operação hoje: clientes, coleta de editais, alertas, uso e riscos.',
  },
  {
    rotulo: 'O que resolver primeiro',
    pedido: 'O que precisa da minha atenção primeiro na plataforma hoje?',
  },
  {
    rotulo: 'Licitações de maior valor',
    pedido:
      'Quais são as licitações abertas mais recentes e de maior valor? Mostre as melhores e por quê.',
  },
  {
    rotulo: 'Preços de um item',
    pedido:
      'Quanto o governo tem pago por cimento CP II? Mostre a faixa de preço e quantos editais.',
  },
];

const ESTUDO: Atalho[] = [
  {
    rotulo: 'Por onde começo',
    pedido: 'Por onde eu começo a estudar licitações? Monte um plano simples.',
  },
  {
    rotulo: 'Explique um termo',
    pedido: 'Explique de forma simples o que é habilitação em uma licitação.',
  },
];

/** Ações da tela atual; no edital, as do edital vêm primeiro. */
export function atalhosPara(
  pathname: string | null | undefined,
  area: string | null | undefined,
): Atalho[] {
  const caminho = (pathname ?? '').split('?')[0] ?? '';
  const naTela = EDITAL_NA_TELA.test(caminho);
  if (area === 'aluno' || area === 'mentor' || area === 'curso') return ESTUDO;
  if (naTela) return NO_EDITAL;
  if (area === 'administracao') return ADMINISTRACAO;
  return EMPRESA;
}

/** Respostas longas (parecer, documento, relatório) ganham Copiar e Baixar. */
export function respostaLonga(texto: string): boolean {
  return texto.trim().length >= 500;
}

function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Documento que o Word abre (e o Google Docs importa), com cada linha em um parágrafo. */
export function documentoWord(texto: string, titulo: string): string {
  const paragrafos = texto
    .split(/\n/)
    .map((linha) => (linha.trim() ? `<p>${escaparHtml(linha)}</p>` : '<p>&nbsp;</p>'))
    .join('\n');
  return [
    '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">',
    `<head><meta charset="utf-8"><title>${escaparHtml(titulo)}</title>`,
    '<style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.4}p{margin:0 0 6pt}</style>',
    '</head><body>',
    paragrafos,
    '</body></html>',
  ].join('\n');
}

/** Nome do arquivo baixado: só letras, números e hífen. */
export function nomeDoArquivo(agora: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `hexa-${agora.getFullYear()}-${pad(agora.getMonth() + 1)}-${pad(agora.getDate())}-${pad(agora.getHours())}${pad(agora.getMinutes())}.doc`;
}
