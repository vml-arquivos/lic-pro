import { describe, expect, it } from 'vitest';
import { resumoOperacional } from './resumo-operacional';

describe('central operacional da oportunidade', () => {
  const agora = Date.parse('2026-12-29T12:00:00Z');
  it('distingue vazio de concluído, sem inventar prazos', () => {
    expect(resumoOperacional({ checklists: [], tarefas: [], prazos: [] }, agora)).toEqual({
      itens: 0,
      concluidos: 0,
      obrigatoriosPendentes: 0,
      tarefasAbertas: 0,
      tarefasAtrasadas: 0,
      prazosVencidos: 0,
      proximoPrazo: null,
    });
  });
  it('considera apenas marcadores e prazos realmente abertos, no DB', () => {
    const dados = {
      checklists: [
        {
          itens: [
            { obrigatorio: true, concluido: false },
            { obrigatorio: false, concluido: true },
          ],
        },
      ],
      tarefas: [
        { status: 'aberta', vence_em: '2026-12-28T12:00:00Z' },
        { status: 'concluida', vence_em: '2026-12-28T12:00:00Z' },
        { status: 'em_andamento', vence_em: null },
      ],
      prazos: [
        { status: 'aberto', vence_em: '2026-12-30T10:00:00Z' },
        { status: 'aberto', vence_em: '2026-12-29T08:00:00Z' },
        { status: 'concluido', vence_em: '2026-12-29T08:00:00Z' },
        { status: 'aberto', vence_em: 'invalido' },
      ],
    };
    expect(resumoOperacional(dados, agora)).toEqual({
      itens: 2,
      concluidos: 1,
      obrigatoriosPendentes: 1,
      tarefasAbertas: 2,
      tarefasAtrasadas: 1,
      prazosVencidos: 1,
      proximoPrazo: '2026-12-30T10:00:00Z',
    });
  });
});
