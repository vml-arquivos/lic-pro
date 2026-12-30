/** Cenários de valor homologado baseados em quartis observados, não previsão de vitória. */
export const JANELA_HISTORICA_DIAS = 365;
export const MIN_AMOSTRAS_PROJECAO = 12;

type Quartis = { q25: number; mediana: number; q75: number };
export type AmostraHistorica = Quartis & { amostras: number };
export type ProjecaoHistorica =
  | { estado: 'sem_dados_edital'; amostras: number }
  | { estado: 'dados_invalidos'; amostras: number }
  | { estado: 'amostra_insuficiente'; amostras: number }
  | {
      estado: 'disponivel';
      amostras: number;
      razoes: Quartis;
      valores: Quartis;
    };

const dinheiroSeguro = (valor: number) =>
  Number.isFinite(valor) && valor > 0 && valor <= Number.MAX_SAFE_INTEGER / 100;

/** Escala quartis da razão homologado/estimado pelo estimado atual, sem premissas substitutas. */
export function projetarValorHistorico(
  estimado: number | null,
  amostra: AmostraHistorica | null,
): ProjecaoHistorica {
  if (estimado === null || !dinheiroSeguro(estimado))
    return { estado: 'sem_dados_edital', amostras: 0 };
  const amostras = amostra?.amostras ?? 0;
  if (!amostra || amostras < MIN_AMOSTRAS_PROJECAO)
    return { estado: 'amostra_insuficiente', amostras };
  const { q25, mediana, q75 } = amostra;
  const razoes = [q25, mediana, q75];
  const valores = razoes.map((razao) => Math.round(estimado * razao * 100) / 100);
  if (
    !Number.isSafeInteger(amostras) ||
    !razoes.every((razao) => Number.isFinite(razao) && razao > 0) ||
    q25 > mediana ||
    mediana > q75 ||
    !valores.every(dinheiroSeguro)
  )
    return { estado: 'dados_invalidos', amostras };
  return {
    estado: 'disponivel',
    amostras,
    razoes: { q25, mediana, q75 },
    valores: { q25: valores[0]!, mediana: valores[1]!, q75: valores[2]! },
  };
}
