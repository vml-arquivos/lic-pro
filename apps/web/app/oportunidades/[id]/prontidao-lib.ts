import { dataCivil } from '../contratos/contratos-lib';

export const SITUACOES_PRONTIDAO = {
  sem_cadastro: { texto: 'Sem cadastro do tipo', tom: 'warn' },
  vencido: { texto: 'Data ultrapassada', tom: 'bad' },
  vence_antes: { texto: 'Vence antes do prazo', tom: 'bad' },
  vence_no_dia: { texto: 'Vence no dia do prazo', tom: 'warn' },
  sem_validade: { texto: 'Validade não informada', tom: 'warn' },
  sem_referencia: { texto: 'Conferir data do edital', tom: 'warn' },
  conferencia_manual: { texto: 'Conferência manual', tom: 'muted' },
  cobre_data_informada: { texto: 'Data posterior ao prazo', tom: 'ok' },
} as const;

export type LinhaProntidao = {
  id: string;
  titulo: string;
  obrigatorio: boolean;
  concluido: boolean | null;
  situacao: keyof typeof SITUACOES_PRONTIDAO;
  candidatos: number;
  cadastros_vencidos: number;
  documento: { nome: string; valido_ate: string | null } | null;
};
export type PrazoProntidao = {
  estado: 'futuro' | 'decorrido' | 'sem_data' | 'divergente' | 'conferir_fonte';
  encerramento: string | null;
  alternativa: string | null;
  dia: string | null;
};

function dataHora(iso: string | null): string {
  if (!iso) return 'Não informado';
  const d = new Date(iso);
  return Number.isFinite(d.getTime())
    ? d.toLocaleString('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        dateStyle: 'short',
        timeStyle: 'short',
      })
    : 'Data não reconhecida';
}

export function textoPrazo(prazo: PrazoProntidao): string {
  switch (prazo.estado) {
    case 'divergente':
      return `O edital tem duas datas de encerramento divergentes: ${dataHora(prazo.encerramento)} e ${dataHora(prazo.alternativa)}. Confira a fonte; não foi escolhida uma delas.`;
    case 'sem_data':
      return 'Não há data de encerramento registrada. Confira o edital antes de preparar a participação.';
    case 'decorrido':
      return `O encerramento registrado (${dataHora(prazo.encerramento)}) já passou. Confira a situação na fonte.`;
    case 'conferir_fonte':
      return 'A situação ou o resultado registrado na fonte exige conferência; a data não é usada como referência de prontidão.';
    case 'futuro':
      return `Encerramento informado: ${dataHora(prazo.encerramento)} (horário de Brasília). A comparação é feita por data civil, não por horário nem por prazo de habilitação.`;
  }
}

export function textoCadastro(linha: LinhaProntidao): string {
  const partes: string[] = [];
  if (linha.documento)
    partes.push(
      `Possível cadastro por tipo: ${linha.documento.nome} · ${linha.documento.valido_ate ? 'validade informada ' + dataCivil(linha.documento.valido_ate) : 'sem validade informada'}.`,
    );
  if (linha.candidatos > 1)
    partes.push(
      `${linha.candidatos} cadastro(s) do tipo; ${linha.cadastros_vencidos} com data ultrapassada.`,
    );
  if (linha.concluido === true)
    partes.push('Marcado no checklist; a marcação não confirma a adequação do documento.');
  return partes.join(' ');
}
