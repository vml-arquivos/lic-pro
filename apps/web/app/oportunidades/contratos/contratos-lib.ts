export const TIPOS = { contrato: 'Contrato', ata: 'Ata de registro de preços' } as const;
export const STATUS = {
  formalizacao: 'Em formalização',
  vigente: 'Vigente (registrado)',
  encerrado: 'Encerrado',
  cancelado: 'Cancelado',
} as const;
export type Tipo = keyof typeof TIPOS;
export type Status = keyof typeof STATUS;
export type Instrumento = {
  id: string;
  oportunidade_id: string | null;
  edital_titulo: string;
  orgao: string | null;
  tipo: Tipo;
  numero: string;
  objeto: string;
  status: Status;
  inicio: string | null;
  fim: string | null;
  valor_centavos: number | null;
  observacoes: string | null;
  versao: number;
  updated_at: string;
};
export type Resumo = {
  hoje: string;
  totais: {
    total: number;
    formalizacao: number;
    vigente: number;
    encerrado: number;
    cancelado: number;
    vencidos: number;
    vencendo: number;
    sem_fim: number;
  };
  filtro: { total: number; pagina: number; paginas: number; limite: 25 };
  data: Instrumento[];
};
export type Filtro = { tipo: '' | Tipo; status: '' | Status; pagina: number };
export function caminhoContratos(f: Filtro, oportunidade?: string, instrumento?: string): string {
  const p = new URLSearchParams({ pagina: String(f.pagina) });
  if (oportunidade) p.set('oportunidade_id', oportunidade);
  if (instrumento) p.set('instrumento_id', instrumento);
  if (f.tipo) p.set('tipo', f.tipo);
  if (f.status) p.set('status', f.status);
  return '/opportunities/contratos?' + p.toString();
}
/** Sem milhar ou arredondamento: evita interpretar "1.234" como centavos de forma ambígua. */
export function centavosDigitados(value: string): number | null {
  const text = value.trim();
  if (!text) return null;
  if (!/^\d{1,10}(?:[.,]\d{1,2})?$/.test(text))
    throw new Error('Informe o valor sem separador de milhar, com até duas casas decimais.');
  const [reais, cents = ''] = text.replace(',', '.').split('.');
  return Number(reais) * 100 + Number(cents.padEnd(2, '0'));
}
export function dataCivil(value: string | null): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '—';
  return value.split('-').reverse().join('/');
}
export function alertaVigencia(
  r: Pick<Instrumento, 'status' | 'fim'>,
  hoje: string,
): string | null {
  if (r.status !== 'vigente') return null;
  if (!r.fim) return 'Fim não informado';
  if (r.fim < hoje) return 'Data final ultrapassada';
  const dias = (Date.parse(r.fim) - Date.parse(hoje)) / 86400000;
  return dias <= 30 ? (dias === 0 ? 'Data final hoje' : `Data final em ${dias} dia(s)`) : null;
}
const n = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
export function resumoValido(r: Resumo): boolean {
  return Boolean(
    r &&
    r.totais &&
    r.filtro &&
    Array.isArray(r.data) &&
    typeof r.hoje === 'string' &&
    [
      r.totais.total,
      r.totais.formalizacao,
      r.totais.vigente,
      r.totais.encerrado,
      r.totais.cancelado,
      r.totais.vencidos,
      r.totais.vencendo,
      r.totais.sem_fim,
      r.filtro.total,
      r.filtro.pagina,
      r.filtro.paginas,
    ].every(n) &&
    r.totais.formalizacao + r.totais.vigente + r.totais.encerrado + r.totais.cancelado ===
      r.totais.total &&
    r.totais.vencidos + r.totais.vencendo + r.totais.sem_fim <= r.totais.vigente &&
    r.filtro.limite === 25 &&
    r.filtro.pagina >= 1 &&
    r.filtro.pagina <= r.filtro.paginas &&
    r.filtro.total <= r.totais.total &&
    r.filtro.paginas === Math.max(1, Math.ceil(r.filtro.total / 25)) &&
    r.data.length === Math.min(25, Math.max(0, r.filtro.total - (r.filtro.pagina - 1) * 25)) &&
    r.data.every(
      (i) =>
        i &&
        typeof i.id === 'string' &&
        typeof i.numero === 'string' &&
        i.tipo in TIPOS &&
        i.status in STATUS &&
        n(i.versao) &&
        i.versao > 0,
    ),
  );
}
