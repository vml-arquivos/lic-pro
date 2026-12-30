import type { Loaded } from '../components/ui';

export function caminhoAgenda(dias: number, vencidos: boolean): string {
  // Mantém a URL/contrato legado quando o filtro adicional não está ativo.
  return `/agenda?dias=${dias}${vencidos ? '&somente_atrasados=true' : ''}`;
}

export function respostaAgenda<
  T extends { prazos: unknown[]; tarefas: unknown[]; somente_atrasados?: true },
>(data: T, vencidos: boolean): Loaded<T> {
  if (!data || !Array.isArray(data.prazos) || !Array.isArray(data.tarefas)) {
    return {
      state: 'error',
      message: 'A agenda retornou uma resposta incompleta. Tente novamente.',
    };
  }
  // Um Core antigo pode ignorar o novo parâmetro: nunca rotular a agenda comum
  // como lista de vencidos sem confirmação explícita da API.
  if (vencidos && data.somente_atrasados !== true) {
    return {
      state: 'error',
      message: 'A visualização de atrasados ainda não está disponível. Volte à agenda padrão.',
    };
  }
  return { state: 'ready', data };
}

export function estadoAgenda<T>(
  key: string,
  result: { key: string; value: Loaded<T> } | null,
): Loaded<T> {
  return result?.key === key ? result.value : { state: 'loading' };
}
