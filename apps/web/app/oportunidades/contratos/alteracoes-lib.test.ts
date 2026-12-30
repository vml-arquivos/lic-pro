import { describe, it, expect } from 'vitest';
import { canOpenPage, rotaBloqueada } from '@licitecomigo/shared';
import {
  cancelavel,
  caminhoAlteracoes,
  diferencaValor,
  dataHoraCancelamento,
  editavel,
  prazoAlteracao,
  resumoAlteracoesValido,
  type ResumoAlteracoes,
} from './alteracoes-lib';
const id = '76508a51-99bb-42e5-9a70-7728c521204d';
const empty: ResumoAlteracoes = {
  instrumento: {
    id,
    tipo: 'contrato',
    numero: '123',
    objeto: 'Objeto',
    status: 'vigente',
    fim: null,
    valor_centavos: 100,
  },
  hoje: '2026-12-30',
  totais: {
    total: 0,
    em_analise: 0,
    formalizados: 0,
    cancelados: 0,
    atrasados: 0,
    proximos: 0,
    sem_data: 0,
  },
  filtro: { total: 0, pagina: 1, paginas: 1, limite: 25 },
  data: [],
};
describe('Aditivos e renovações', () => {
  it('herda acesso operacional e bloqueio de API', () => {
    expect(canOpenPage(['empresa'], '/oportunidades/contratos/' + id + '/alteracoes')).toBe(true);
    expect(canOpenPage(['aluno'], '/oportunidades/contratos/' + id + '/alteracoes')).toBe(false);
    expect(rotaBloqueada(['/oportunidades'], caminhoAlteracoes(id) + '/abc/cancelar')).toBe(true);
    expect(caminhoAlteracoes(id, { tipo: 'aditivo', status: 'formalizado', pagina: 2 })).toBe(
      '/opportunities/contratos/' + id + '/alteracoes?pagina=2&tipo=aditivo&status=formalizado',
    );
  });
  it('calcula diferença exata inclusive redução, zero e ausência', () => {
    expect(diferencaValor({ valor_anterior_centavos: 999999999999, valor_novo_centavos: 1 })).toBe(
      -999999999998,
    );
    expect(diferencaValor({ valor_anterior_centavos: 0, valor_novo_centavos: 0 })).toBe(0);
    expect(diferencaValor({ valor_anterior_centavos: null, valor_novo_centavos: null })).toBeNull();
  });
  it('alerta somente registros em análise, inclusive data civil até 30 dias', () => {
    expect(prazoAlteracao({ status: 'em_analise', data_prevista: '2026-12-29' }, empty.hoje)).toBe(
      'Data prevista ultrapassada',
    );
    expect(prazoAlteracao({ status: 'em_analise', data_prevista: '2027-01-29' }, empty.hoje)).toBe(
      'Previsto em 30 dia(s)',
    );
    expect(
      prazoAlteracao({ status: 'em_analise', data_prevista: '2027-01-30' }, empty.hoje),
    ).toBeNull();
    expect(
      prazoAlteracao({ status: 'formalizado', data_prevista: '2026-12-29' }, empty.hoje),
    ).toBeNull();
  });
  it('apresenta carimbo de cancelamento em Brasília sem deslocar a data civil', () => {
    expect(dataHoraCancelamento('2026-12-30T02:15:00.000Z')).toContain('29/12/2026');
    expect(dataHoraCancelamento(null)).toBe('—');
    expect(dataHoraCancelamento('invalid')).toBe('—');
  });
  it('não permite edição de histórico fechado; diferencia vazio e inválido', () => {
    expect(editavel({ status: 'em_analise' })).toBe(true);
    expect(editavel({ status: 'formalizado' })).toBe(false);
    expect(cancelavel({ status: 'formalizado' })).toBe(true);
    expect(cancelavel({ status: 'cancelado' })).toBe(false);
    expect(resumoAlteracoesValido(empty, id)).toBe(true);
    expect(resumoAlteracoesValido(empty, 'outra')).toBe(false);
    expect(
      resumoAlteracoesValido({ ...empty, totais: { ...empty.totais, formalizados: 1 } }, id),
    ).toBe(false);
  });
});
