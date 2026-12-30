/** Resumo read-only da oportunidade; não decide habilitação nem muda agenda/status. */
export function resumoOperacional(
  dados: {
    checklists: readonly { itens: readonly { obrigatorio: boolean; concluido: boolean }[] }[];
    tarefas: readonly { status: string; vence_em: string | null }[];
    prazos: readonly { status: string; vence_em: string }[];
  },
  agora: number,
) {
  const itens = dados.checklists.flatMap((lista) => lista.itens);
  const obrigatorios = itens.filter((item) => item.obrigatorio);
  const tarefas = dados.tarefas.filter((item) => ['aberta', 'em_andamento'].includes(item.status));
  const prazos = dados.prazos
    .filter((item) => item.status === 'aberto')
    .map((item) => ({ ...item, ms: Date.parse(item.vence_em) }))
    .filter((item) => Number.isFinite(item.ms))
    .sort((a, b) => a.ms - b.ms);
  const vencidos = prazos.filter((item) => item.ms < agora).length;
  return {
    itens: itens.length,
    concluidos: itens.filter((item) => item.concluido).length,
    obrigatoriosPendentes: obrigatorios.filter((item) => !item.concluido).length,
    tarefasAbertas: tarefas.length,
    tarefasAtrasadas: tarefas.filter((item) => item.vence_em && Date.parse(item.vence_em) < agora)
      .length,
    prazosVencidos: vencidos,
    proximoPrazo: prazos.find((item) => item.ms >= agora)?.vence_em ?? null,
  };
}
