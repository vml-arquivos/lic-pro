import type { ItemDoEdital } from './ItensDoEdital';
import { numeroDaApi } from '../../../lib/money';

export function numeroMesa(texto: string, casas: 4 | 6 = 4): number {
  const s = texto.trim();
  return (casas === 6 ? /^\d+(?:[.,]\d{1,6})?$/ : /^\d+(?:[.,]\d{1,4})?$/).test(s)
    ? Number(s.replace(',', '.'))
    : Number.NaN;
}

export function quantidadeInicial(item: ItemDoEdital): string {
  const q = numeroDaApi(item.quantidade);
  return q !== null && q > 0 ? String(q) : '';
}

export function referenciaInicial(item: ItemDoEdital): string {
  const p = numeroDaApi(item.valor_unitario_estimado);
  return p !== null && p > 0 ? String(p) : '';
}

/** Células externas nunca se transformam em fórmulas de planilhas. */
export function celulaCsv(valor: string | number): string {
  const s = typeof valor === 'number' ? String(valor).replace('.', ',') : valor;
  const seguro = typeof valor === 'string' && /^[\s\uFEFF]*[=+\-@]/.test(s) ? "'" + s : s;
  return '"' + seguro.replace(/"/g, '""') + '"';
}

export function linhasCsv(linhas: (string | number)[][]): string {
  return '\uFEFF' + linhas.map((linha) => linha.map(celulaCsv).join(';')).join('\r\n');
}

export type LinhaMesa = { quantidade: string; custo: string; preco: string };
export const PREMISSAS_INICIAIS = {
  impostos: '',
  comissao: '0',
  taxa: '0',
  teto: '',
  fixos: '0',
  margem: '',
};
export type PremissasMesa = typeof PREMISSAS_INICIAIS;
export type RascunhoMesa = {
  fonte: string;
  linhas: Record<string, LinhaMesa>;
  premissas: PremissasMesa;
};

/** Versão determinística: diferenças nos itens obrigam nova conferência do rascunho. */
export function fonteMesa(itens: readonly ItemDoEdital[]): string {
  return JSON.stringify(
    itens
      .map((i) => [
        i.id,
        i.numero,
        i.descricao,
        i.unidade ?? null,
        i.quantidade ?? null,
        i.valor_unitario_estimado ?? null,
        i.situacao_item ?? null,
      ])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
  );
}

export function chaveMesa(usuario: string, editalId: string): string {
  return `lc-mesa-proposta-v1:${encodeURIComponent(usuario)}:${encodeURIComponent(editalId)}`;
}

/** Valida armazenamento local antes de restaurar, inclusive conta (pela chave), fonte e IDs. */
export function restaurarRascunho(
  bruto: string,
  fonte: string,
  ids: readonly string[],
): RascunhoMesa | null {
  try {
    const dados: unknown = JSON.parse(bruto);
    if (
      !dados ||
      typeof dados !== 'object' ||
      !('fonte' in dados) ||
      dados.fonte !== fonte ||
      !('linhas' in dados) ||
      !('premissas' in dados)
    )
      return null;
    if (
      !dados.linhas ||
      typeof dados.linhas !== 'object' ||
      Array.isArray(dados.linhas) ||
      !dados.premissas ||
      typeof dados.premissas !== 'object'
    )
      return null;
    const entradas = Object.entries(dados.linhas);
    const permitidos = new Set(ids);
    const texto = (v: unknown): v is string => typeof v === 'string' && v.length <= 20;
    if (
      entradas.length > 300 ||
      entradas.some(
        ([id, l]) =>
          !permitidos.has(id) ||
          !l ||
          typeof l !== 'object' ||
          !['quantidade', 'custo', 'preco'].every((c) => texto((l as Record<string, unknown>)[c])),
      )
    )
      return null;
    const premissas = dados.premissas as Record<string, unknown>;
    if (!Object.keys(PREMISSAS_INICIAIS).every((c) => texto(premissas[c]))) return null;
    return {
      fonte,
      linhas: Object.fromEntries(
        entradas.map(([id, l]) => [
          id,
          { quantidade: l.quantidade, custo: l.custo, preco: l.preco },
        ]),
      ),
      premissas: Object.fromEntries(
        Object.keys(PREMISSAS_INICIAIS).map((c) => [c, premissas[c]]),
      ) as PremissasMesa,
    };
  } catch {
    return null;
  }
}
