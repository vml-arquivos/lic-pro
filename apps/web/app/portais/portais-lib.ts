/** Formatação da página de Portais de compras (separada para testar). */

/** Valor curto para caber na linha: R$ 7,5 bi · R$ 497,5 mi · R$ 32 mil · R$ 850. */
export function brlCurto(valor: number): string {
  if (!Number.isFinite(valor) || valor <= 0) return '—';
  const fmt = (n: number, casas: number) =>
    n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: casas });
  if (valor >= 1e9) return `R$ ${fmt(valor / 1e9, 1)} bi`;
  if (valor >= 1e6) return `R$ ${fmt(valor / 1e6, 1)} mi`;
  if (valor >= 1e3) return `R$ ${fmt(valor / 1e3, 0)} mil`;
  return `R$ ${fmt(valor, 0)}`;
}

const MINUSCULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'para', 'a', 'o', 'com']);
const SIGLAS = new Set(['LTDA', 'EIRELI', 'EPP', 'ME', 'S/A', 'SA', 'CNPJ', 'TI', 'BR']);

/** Nome todo em maiúsculas vira "Nome Próprio"; siglas curtas e conhecidas ficam como estão. */
export function nomeDoPortal(nome: string): string {
  const limpo = nome.trim().replace(/\s+/g, ' ');
  const letras = limpo.replace(/[^A-Za-zÀ-ÿ]/g, '');
  const maiusculas = letras.replace(/[^A-ZÀ-Þ]/g, '').length;
  if (letras.length < 6 || maiusculas / letras.length < 0.8) return limpo;
  return limpo
    .split(' ')
    .map((palavra, indice) => {
      const minuscula = palavra.toLocaleLowerCase('pt-BR');
      if (indice > 0 && MINUSCULAS.has(minuscula)) return minuscula;
      const nua = palavra.replace(/[.,;:()]/g, '');
      // Siglas: LTDA, EPP, UF (GO, PR), SEAP-PR, IMAP…
      if (SIGLAS.has(nua) || /^[A-Z][A-Z0-9]{1,3}(-[A-Z]{2})?$/.test(nua)) return palavra;
      return minuscula.replace(
        /(^|[-/(])(\p{L})/gu,
        (_, separador: string, letra: string) => separador + letra.toLocaleUpperCase('pt-BR'),
      );
    })
    .join(' ');
}

export type ResumoPortais = {
  portais: number;
  editais: number;
  encerram: number;
  valor: number;
};

/** Totais do topo da página, só com portais que têm editais. */
export function resumoDosPortais(
  lista: readonly {
    total: number;
    abertas: number;
    encerram_3_dias: number;
    valor_abertas: number;
  }[],
  abertas: boolean,
): ResumoPortais {
  const comEditais = lista.filter((portal) => portal.total > 0);
  return {
    portais: comEditais.length,
    editais: comEditais.reduce((soma, p) => soma + (abertas ? p.abertas : p.total), 0),
    encerram: comEditais.reduce((soma, p) => soma + p.encerram_3_dias, 0),
    valor: comEditais.reduce((soma, p) => soma + (p.valor_abertas > 0 ? p.valor_abertas : 0), 0),
  };
}

/** Quantos portais aparecem antes de "Ver todos". */
export const PORTAIS_A_VISTA = 12;
