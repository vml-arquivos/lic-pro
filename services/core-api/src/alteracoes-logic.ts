export const CAMPOS_MONITOR = {
  situacao: 'Situação',
  data_abertura_proposta: 'Abertura das propostas',
  data_encerramento_proposta: 'Encerramento das propostas',
  valor_estimado: 'Valor estimado',
  valor_homologado: 'Valor homologado',
  modalidade: 'Modalidade',
  titulo: 'Objeto',
} as const;
type Campo = keyof typeof CAMPOS_MONITOR;
type Valor = string | number | null;
type Mudanca = { campo: Campo; rotulo: string; antes: Valor; depois: Valor };

function valor(v: unknown): Valor {
  if (typeof v === 'string') return v.slice(0, 1200);
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  return null;
}
/** Só apresenta campos efetivamente registrados pelo histórico, sem inferir retificação. */
export function resumirAlteracao(payload: unknown): {
  campos: Mudanca[];
  prioridade: 'prazo_situacao' | 'revisar' | 'nao_classificada';
} {
  const lista =
    payload && typeof payload === 'object' && 'campos' in payload && Array.isArray(payload.campos)
      ? payload.campos
      : [];
  const campos: Mudanca[] = [];
  const vistos = new Set<string>();
  for (const item of lista.slice(0, 50)) {
    if (
      !item ||
      typeof item !== 'object' ||
      typeof item.campo !== 'string' ||
      !Object.prototype.hasOwnProperty.call(CAMPOS_MONITOR, item.campo) ||
      vistos.has(item.campo)
    )
      continue;
    const campo = item.campo as Campo;
    vistos.add(campo);
    campos.push({
      campo,
      rotulo: CAMPOS_MONITOR[campo],
      antes: valor(item.antes),
      depois: valor(item.depois),
    });
  }
  const prioridade = campos.some((c) => c.campo === 'situacao' || c.campo.startsWith('data_'))
    ? 'prazo_situacao'
    : campos.length
      ? 'revisar'
      : 'nao_classificada';
  return { campos, prioridade };
}
