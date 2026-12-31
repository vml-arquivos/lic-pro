export const ACOES = {
  conferir_situacao: { label: 'Conferir situação no edital', ancora: 'etapa' },
  conferir_resultado: { label: 'Conferir resultado e atualizar etapa', ancora: 'etapa' },
  tratar_agenda: {
    label: 'Tratar prazos ou tarefas próximos/vencidos',
    ancora: 'agenda-oportunidade',
  },
  acompanhar_proposta: { label: 'Acompanhar proposta e resultado', ancora: 'etapa' },
  conferir_datas: { label: 'Conferir datas divergentes na fonte', ancora: 'etapa' },
  conferir_encerramento: { label: 'Conferir encerramento e atualizar etapa', ancora: 'etapa' },
  decidir_participacao: { label: 'Avaliar e registrar decisão', ancora: 'etapa' },
  completar_checklist: { label: 'Preparar ou completar checklist', ancora: 'checklists' },
  revisar_analise: { label: 'Revisar análise e requisitos', ancora: 'etapa' },
  preparar_proposta: { label: 'Preparar proposta e conferir requisitos', ancora: 'etapa' },
} as const;

export type Acao = keyof typeof ACOES;
export type ItemFila = {
  id: string;
  titulo: string;
  acao: Acao;
  prioridade: 0 | 1 | 2;
  situacao: string | null;
  encerramento: string | null;
  datas_divergentes: boolean;
  prazo_interno: string | null;
  agenda_urgente: number;
  checklists_habilitacao: number;
  obrigatorios_pendentes: number;
};
export function acaoHref(item: Pick<ItemFila, 'id' | 'acao'>): string {
  return `/oportunidades/${encodeURIComponent(item.id)}#${ACOES[item.acao].ancora}`;
}
function dataBrasilia(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: 'America/Sao_Paulo',
      })
    : 'Não disponível';
}
export function fatosDaAcao(item: ItemFila): string[] {
  const fatos: string[] = [];
  if (item.datas_divergentes) fatos.push('Datas de encerramento divergentes na base.');
  else if (item.encerramento)
    fatos.push('Encerramento informado: ' + dataBrasilia(item.encerramento) + ' (Brasília).');
  else fatos.push('Encerramento não informado.');
  if (item.agenda_urgente > 0)
    fatos.push(`${item.agenda_urgente} prazo(s)/tarefa(s) vencidos ou nas próximas 72h.`);
  if (item.prazo_interno)
    fatos.push('Primeiro prazo interno: ' + dataBrasilia(item.prazo_interno) + ' (Brasília).');
  if (item.obrigatorios_pendentes > 0)
    fatos.push(
      `${item.obrigatorios_pendentes} item(ns) obrigatório(s) de checklist ainda não concluído(s).`,
    );
  if (item.situacao && ['conferir_situacao', 'conferir_resultado'].includes(item.acao))
    fatos.push('Situação informada pela fonte: ' + item.situacao + '.');
  return fatos;
}
