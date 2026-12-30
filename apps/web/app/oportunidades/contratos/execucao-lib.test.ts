import { describe, expect, it } from 'vitest';
import { canOpenPage, rotaBloqueada } from '@licitecomigo/shared';
import {
  alertaPrazo,
  caminhoExecucao,
  resumoExecucaoValido,
  valorRecebido,
  type ResumoExecucao,
} from './execucao-lib';
const id = '76508a51-99bb-42e5-9a70-7728c521204d';
const empty: ResumoExecucao = {
  instrumento: {
    id,
    tipo: 'contrato',
    numero: '123',
    objeto: 'Objeto',
    status: 'vigente',
    orgao: null,
  },
  hoje: '2026-12-30',
  totais: {
    total: 0,
    previstos: 0,
    realizados: 0,
    cancelados: 0,
    atrasados: 0,
    proximos: 0,
    sem_data: 0,
    recebimentos: 0,
    recebido_centavos: '0',
  },
  filtro: { total: 0, pagina: 1, paginas: 1, limite: 25 },
  data: [],
};
describe('Execução contratual', () => {
  it('herda acesso operacional e bloqueio de API inclusive em rotas aninhadas', () => {
    expect(canOpenPage(['empresa'], '/oportunidades/contratos/' + id + '/execucao')).toBe(true);
    expect(canOpenPage(['aluno'], '/oportunidades/contratos/' + id + '/execucao')).toBe(false);
    expect(rotaBloqueada(['/oportunidades'], caminhoExecucao(id) + '/registro')).toBe(true);
    expect(caminhoExecucao(id, { tipo: 'recebimento', status: 'realizado', pagina: 2 })).toBe(
      '/opportunities/contratos/' + id + '/execucao?pagina=2&tipo=recebimento&status=realizado',
    );
  });
  it('mantém precisão além do limite seguro de inteiros JS', () => {
    expect(valorRecebido('900719925474099345')).toBe('R$ 9.007.199.254.740.993,45');
    expect(valorRecebido('1')).toBe('R$ 0,01');
    expect(valorRecebido('0')).toBe('R$ 0,00');
    expect(valorRecebido('1.2')).toBe('—');
  });
  it('data civil, ausência e janela de sete dias sem alterar status', () => {
    expect(alertaPrazo({ status: 'previsto', data_prevista: null }, empty.hoje)).toBe(
      'Sem data prevista',
    );
    expect(alertaPrazo({ status: 'previsto', data_prevista: '2026-12-29' }, empty.hoje)).toBe(
      'Data prevista ultrapassada',
    );
    expect(alertaPrazo({ status: 'previsto', data_prevista: '2026-12-30' }, empty.hoje)).toBe(
      'Previsto para hoje',
    );
    expect(alertaPrazo({ status: 'previsto', data_prevista: '2027-01-06' }, empty.hoje)).toBe(
      'Previsto em 7 dia(s)',
    );
    expect(alertaPrazo({ status: 'previsto', data_prevista: '2027-01-07' }, empty.hoje)).toBeNull();
    expect(
      alertaPrazo({ status: 'realizado', data_prevista: '2026-12-29' }, empty.hoje),
    ).toBeNull();
  });
  it('distingue escopo vazio de inválido e não renderiza dados/indicadores contraditórios', () => {
    expect(resumoExecucaoValido(empty, id)).toBe(true);
    expect(resumoExecucaoValido(empty, 'outra')).toBe(false);
    expect(resumoExecucaoValido({ data: [] } as unknown as ResumoExecucao, id)).toBe(false);
    expect(
      resumoExecucaoValido({ ...empty, totais: { ...empty.totais, recebido_centavos: '123' } }, id),
    ).toBe(false);
    expect(resumoExecucaoValido({ ...empty, totais: { ...empty.totais, atrasados: 1 } }, id)).toBe(
      false,
    );
    expect(resumoExecucaoValido({ ...empty, filtro: { ...empty.filtro, pagina: 2 } }, id)).toBe(
      false,
    );
  });
});
