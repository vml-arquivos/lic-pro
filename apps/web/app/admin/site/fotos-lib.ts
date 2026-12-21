/** Utilidades das fotos do site (sem dependência do navegador, para poder testar). */

export type FotoSite = {
  id: string;
  nome: string;
  tipo: string;
  tamanho: number;
  largura: number | null;
  altura: number | null;
  texto_alternativo: string;
  created_at: string;
};

export const LIMITE_FOTO_BYTES = 3 * 1024 * 1024;
/** Lado maior de uma foto reduzida automaticamente antes do envio. */
export const LADO_MAXIMO = 2000;

/** Endereço da foto para mostrar no painel (o site usa o endereço próprio, /midia/<id>). */
export function urlDaFoto(id: string): string {
  return `/api/core/public/site/midia/${encodeURIComponent(id)}`;
}

export function tamanhoLegivel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
}

/** Medidas de uma foto reduzida para caber em LADO_MAXIMO, mantendo a proporção. */
export function medidasReduzidas(
  largura: number,
  altura: number,
  lado = LADO_MAXIMO,
): { largura: number; altura: number } {
  const maior = Math.max(largura, altura);
  if (maior <= lado) return { largura, altura };
  const escala = lado / maior;
  return {
    largura: Math.max(1, Math.round(largura * escala)),
    altura: Math.max(1, Math.round(altura * escala)),
  };
}

/** Tira o prefixo "data:...;base64," de um data URL. */
export function base64DoDataUrl(dataUrl: string): string {
  const virgula = dataUrl.indexOf(',');
  return virgula >= 0 ? dataUrl.slice(virgula + 1) : dataUrl;
}

/** Tamanho real, em bytes, de um conteúdo em base64. */
export function bytesDoBase64(base64: string): number {
  const limpo = base64.replace(/\s+/g, '');
  const sobra = limpo.endsWith('==') ? 2 : limpo.endsWith('=') ? 1 : 0;
  return Math.floor((limpo.length * 3) / 4) - sobra;
}
