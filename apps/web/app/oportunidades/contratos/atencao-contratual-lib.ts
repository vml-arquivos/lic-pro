import { dataCivil, type Tipo } from './contratos-lib';

export const ACOES_CONTRATUAIS = {
  conferir_vigencia: 'Conferir vigência informada',
  acompanhar_execucao: 'Conferir entregas, medições e recebimentos previstos',
  acompanhar_alteracoes: 'Revisar alterações em análise',
  conferir_formalizacao: 'Conferir formalização do instrumento',
} as const;
export type AcaoContratual = keyof typeof ACOES_CONTRATUAIS;
export type ItemAtencao = {
  id: string;
  tipo: Tipo;
  numero: string;
  objeto: string;
  status: 'formalizacao' | 'vigente';
  fim: string | null;
  acao: AcaoContratual;
  prioridade: 0 | 1 | 2;
  data_acao: string | null;
  exec_hoje_ou_antes: number;
  exec_proximos: number;
  exec_sem_data: number;
  alt_hoje_ou_antes: number;
  alt_proximos: number;
  alt_proximos_30: number;
  alt_sem_data: number;
};
export function caminhoAtencao(item: Pick<ItemAtencao, 'id' | 'acao'>): string {
  const id = encodeURIComponent(item.id);
  if (item.acao === 'acompanhar_execucao') return '/oportunidades/contratos/' + id + '/execucao';
  if (item.acao === 'acompanhar_alteracoes')
    return '/oportunidades/contratos/' + id + '/alteracoes';
  return '/oportunidades/contratos?instrumento=' + id;
}
export function fatosAtencao(item: ItemAtencao): string[] {
  const fatos: string[] = [];
  if (item.status === 'vigente')
    fatos.push(item.fim ? 'Fim informado: ' + dataCivil(item.fim) + '.' : 'Fim não informado.');
  if (item.status === 'formalizacao') fatos.push('Registrado em formalização.');
  if (
    item.data_acao &&
    (item.acao === 'acompanhar_execucao' || item.acao === 'acompanhar_alteracoes')
  )
    fatos.push('Data cadastrada da ação: ' + dataCivil(item.data_acao) + '.');
  if (item.exec_hoje_ou_antes)
    fatos.push(
      `${item.exec_hoje_ou_antes} registro(s) de execução previsto(s) para hoje ou antes.`,
    );
  if (item.exec_proximos) fatos.push(`${item.exec_proximos} previsto(s) nos próximos 7 dias.`);
  if (item.exec_sem_data) fatos.push(`${item.exec_sem_data} execução(ões) sem data prevista.`);
  if (item.alt_hoje_ou_antes)
    fatos.push(`${item.alt_hoje_ou_antes} alteração(ões) em análise com data hoje ou anterior.`);
  if (item.alt_proximos + item.alt_proximos_30)
    fatos.push(
      `${item.alt_proximos + item.alt_proximos_30} alteração(ões) em análise previstas nos próximos 30 dias.`,
    );
  if (item.alt_sem_data) fatos.push(`${item.alt_sem_data} alteração(ões) em análise sem data.`);
  return fatos;
}
