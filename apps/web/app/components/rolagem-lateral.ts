/**
 * Faixas que rolam para o lado (abas, atalhos, cartões no celular): diz em que ponto da rolagem
 * a faixa está, para a tela mostrar um esmaecido no lado em que ainda há conteúdo. Sem
 * dependência do navegador, para poder testar.
 */

/** Faixas roláveis do sistema (as mesmas classes do CSS). */
export const SELETOR_ROLAGEM_LATERAL = [
  '.ana-atalhos',
  '.lic-nav',
  '.ui-tabs',
  '.an-tabs',
  '.rd-abas-barra',
  '.rd-page .tabs',
  '.rd-atalhos',
  '.rd-painel .ui-kpis',
].join(', ');

export type PosicaoRolagem = 'inicio' | 'meio' | 'fim' | null;

/**
 * null: cabe tudo (sem rolagem). inicio: há conteúdo à direita. fim: há conteúdo à esquerda.
 * meio: há conteúdo dos dois lados. A folga de 2 px evita oscilar por arredondamento.
 */
export function posicaoDaRolagem(medidas: {
  scrollLeft: number;
  scrollWidth: number;
  clientWidth: number;
}): PosicaoRolagem {
  const sobra = medidas.scrollWidth - medidas.clientWidth;
  if (sobra <= 2) return null;
  const esquerda = Math.abs(medidas.scrollLeft);
  if (esquerda <= 2) return 'inicio';
  if (esquerda >= sobra - 2) return 'fim';
  return 'meio';
}
