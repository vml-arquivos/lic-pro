/** Formato do dossiê do edital devolvido pela API (GET /editais/:id/dossie). */
export type Dossie = {
  edital_id: string;
  titulo: string;
  gerado_em: string;
  secoes: { nome: string; cabecalho: string[]; linhas: (string | number | null)[][] }[];
};

const MOEDA = /(valor|pre[çc]o|total)/i;
const SEM_MILHAR = /(item|n[úu]mero|ano|p[áa]gina|cnpj|catmat|c[óo]digo|sequencial|uasg)/i;

/** Número em reais quando a coluna é de valor; números comuns no padrão brasileiro. */
export function formatarCelula(valor: string | number | null, coluna?: string): string {
  if (valor === null || valor === undefined) return '—';
  if (typeof valor !== 'number') return valor;
  const nome = coluna ?? '';
  if (SEM_MILHAR.test(nome)) return String(valor);
  if (MOEDA.test(nome)) {
    return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }
  return valor.toLocaleString('pt-BR', { maximumFractionDigits: 4 });
}
