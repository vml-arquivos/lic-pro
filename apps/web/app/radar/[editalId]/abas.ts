/** Abas da página do edital e as seções (ids) que cada uma mostra. */

export type AbaDoEdital =
  'geral' | 'ia' | 'documentos' | 'mercado' | 'historico' | 'perguntas' | 'precificacao';

export const ABAS_DO_EDITAL: readonly {
  id: AbaDoEdital;
  rotulo: string;
  secoes: readonly string[];
  soComLogin?: boolean;
  soComAnalise?: boolean;
}[] = [
  { id: 'geral', rotulo: 'Visão geral', secoes: ['ficha', 'itens', 'raio-x', 'proposta'] },
  { id: 'ia', rotulo: 'Análise IA', secoes: ['analise-ia'], soComLogin: true },
  { id: 'documentos', rotulo: 'Documentos', secoes: ['documentacao', 'documentos'] },
  { id: 'mercado', rotulo: 'Mercado', secoes: ['precos', 'concorrentes'], soComLogin: true },
  {
    id: 'precificacao',
    rotulo: 'Precificação',
    secoes: ['mesa-proposta'],
    soComLogin: true,
    soComAnalise: true,
  },
  { id: 'historico', rotulo: 'Histórico', secoes: ['historico', 'versoes'] },
  { id: 'perguntas', rotulo: 'Perguntas', secoes: ['analise'] },
];

/** Aba que contém a seção (para endereços antigos como #precos). */
export function abaDaSecao(secao: string): AbaDoEdital | null {
  return ABAS_DO_EDITAL.find((aba) => aba.secoes.includes(secao))?.id ?? null;
}
