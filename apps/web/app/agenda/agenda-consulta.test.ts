import { describe, expect, it } from 'vitest';
import { caminhoAgenda, estadoAgenda, respostaAgenda } from './agenda-consulta';

describe('visualizações da agenda sem regressão', () => {
  it('preserva o caminho legado para a agenda padrão', () => {
    expect(caminhoAgenda(60, false)).toBe('/agenda?dias=60');
    expect(caminhoAgenda(30, true)).toBe('/agenda?dias=30&somente_atrasados=true');
  });

  it('aceita o Core antigo no fluxo padrão, mas não rotula a resposta antiga como vencidos', () => {
    const data = { prazos: [], tarefas: [] };
    expect(respostaAgenda(data, false)).toEqual({ state: 'ready', data });
    expect(respostaAgenda(data, true)).toMatchObject({ state: 'error' });
    const filtered = { ...data, somente_atrasados: true as const };
    expect(respostaAgenda(filtered, true)).toEqual({ state: 'ready', data: filtered });
  });

  it('não trata resposta malformada como lista vazia', () => {
    const malformed = { prazos: [], tarefas: null } as unknown as {
      prazos: unknown[];
      tarefas: unknown[];
    };
    expect(respostaAgenda(malformed, false)).toMatchObject({ state: 'error' });
  });

  it('não mostra dados de filtro anterior ou de recarga anterior enquanto consulta o novo', () => {
    const data = { prazos: [{ id: 'antigo' }], tarefas: [] };
    const result = { key: '/agenda?dias=60:0', value: { state: 'ready' as const, data } };
    expect(estadoAgenda('/agenda?dias=60&somente_atrasados=true:0', result)).toEqual({
      state: 'loading',
    });
    expect(estadoAgenda('/agenda?dias=60:1', result)).toEqual({ state: 'loading' });
    expect(estadoAgenda('/agenda?dias=60:0', result)).toEqual(result.value);
  });
});
