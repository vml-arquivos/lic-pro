import { cnpjValido, cpfValido, formatarCpfOuCnpj, somenteDigitos } from '@licitecomigo/shared';

/** Formata centavos como moeda brasileira. Aceita número ou texto (o banco devolve bigint como texto). */
export function brl(cents: number | string | null | undefined): string {
  const value = Number(cents ?? 0) / 100;
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/**
 * Número vindo da API: aceita número ou texto no formato do banco ("5414711.40", "30.000000").
 * O ponto é sempre a casa decimal: nunca é lido como separador de milhar.
 */
export function numeroDaApi(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const texto = value.trim();
  if (!/^-?\d+(\.\d+)?$/.test(texto)) return null;
  const n = Number(texto);
  return Number.isFinite(n) ? n : null;
}

/** Formata reais (valor decimal), como vem dos preços de referência; aceita número ou texto. */
export function reais(value: number | string | null | undefined): string {
  const n = numeroDaApi(value);
  return n === null ? '—' : n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** Quantidade legível: "30.000000" vira "30"; "1500.5" vira "1.500,5". */
export function quantidade(value: number | string | null | undefined): string {
  const n = numeroDaApi(value);
  return n === null ? '—' : n.toLocaleString('pt-BR', { maximumFractionDigits: 3 });
}

/**
 * Valor digitado pela pessoa, nos dois jeitos comuns:
 * "1.234,56" · "1234,56" · "R$ 1.234.567,89" · "1234.56" · "1.500" (mil e quinhentos).
 * Com vírgula, a vírgula é a casa decimal. Sem vírgula, um único ponto seguido de 3 dígitos é
 * separador de milhar (padrão brasileiro); qualquer outro ponto único é a casa decimal.
 * Vazio ou inválido devolve null.
 */
export function lerNumeroDigitado(texto: string): number | null {
  const limpo = texto.replace(/R\$|%|\s/g, '').trim();
  if (!limpo) return null;
  if (!/^-?[\d.,]+$/.test(limpo)) return null;
  let normal: string;
  if (limpo.includes(',')) {
    if (limpo.indexOf(',') !== limpo.lastIndexOf(',')) return null;
    normal = limpo.replace(/\./g, '').replace(',', '.');
  } else {
    const pontos = limpo.split('.').length - 1;
    if (pontos > 1) normal = limpo.replace(/\./g, '');
    else if (pontos === 1 && /\.\d{3}$/.test(limpo)) normal = limpo.replace('.', '');
    else normal = limpo;
  }
  const n = Number(normal);
  return Number.isFinite(n) ? n : null;
}

/** Reescreve o valor digitado no padrão brasileiro (ao sair do campo): "1234.5" → "1.234,5". */
export function formatarDigitado(texto: string, casas = 2): string {
  const n = lerNumeroDigitado(texto);
  return n === null ? texto : n.toLocaleString('pt-BR', { maximumFractionDigits: casas });
}

/** Máscara de CPF (11 dígitos) ou CNPJ (14) enquanto a pessoa digita. */
export function maskDocumento(value: string): string {
  return formatarCpfOuCnpj(value);
}

/**
 * Situação do CPF/CNPJ digitado: `incompleto` enquanto faltam números, `invalido` quando o
 * número fecha mas os dígitos verificadores não batem, `ok` quando é válido.
 */
export function situacaoDocumento(value: string): 'vazio' | 'incompleto' | 'invalido' | 'ok' {
  const digitos = somenteDigitos(value);
  if (!digitos) return 'vazio';
  if (digitos.length === 11) return cpfValido(digitos) ? 'ok' : 'invalido';
  if (digitos.length === 14) return cnpjValido(digitos) ? 'ok' : 'invalido';
  return 'incompleto';
}

export const CICLO_LABEL: Record<string, string> = {
  mensal: 'por mês',
  anual: 'por ano',
  unico: 'pagamento único',
};
