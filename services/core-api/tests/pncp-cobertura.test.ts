import { describe, expect, it } from 'vitest';
import {
  advanceCoverage,
  coverageDays,
  finishCoverage,
  headMatches,
  newCoverage,
  pageInfo,
  readCoverage,
  sha,
} from '../src/pncp-cobertura.js';

const info = (page: number, total = 2, records = 2, length = 1) =>
  pageInfo(
    {
      totalPaginas: total,
      paginasRestantes: total - page,
      numeroPagina: page,
      totalRegistros: records,
    },
    page,
    length,
  );

describe('cobertura observada PNCP', () => {
  it('divide datas civis, inclusive ano novo e fevereiro bissexto', () => {
    expect(coverageDays('20261231', '20270102')).toEqual(['20270102', '20270101', '20261231']);
    expect(coverageDays('20240228', '20240301')).toEqual(['20240301', '20240229', '20240228']);
  });
  it('recusa metadados ausentes, contraditórios, página trocada ou vazia antes do fim', () => {
    expect(() => pageInfo({ data: [] }, 1, 0)).toThrow('não informou');
    expect(() => pageInfo({ totalPaginas: 3, paginasRestantes: 0 }, 1, 1)).toThrow('contraditória');
    expect(() => pageInfo({ totalPaginas: 1, numeroPagina: 2 }, 1, 1)).toThrow('diferente');
    expect(() => pageInfo({ totalPaginas: 3 }, 1, 0)).toThrow('vazia');
    expect(pageInfo({ totalPaginas: 0, paginasRestantes: 0 }, 1, 0).done).toBe(true);
  });
  it('não confirma cobertura se a frente mudou, se repetiu página ou se a contagem divergiu', () => {
    const first = advanceCoverage(newCoverage(), 1, info(1), sha('a'), 1);
    expect(headMatches(first, info(1), sha('a'))).toBe(true);
    expect(headMatches(first, info(1), sha('nova frente'))).toBe(false);
    const invalid = advanceCoverage({ ...first, consistent: false }, 2, info(2), sha('b'), 1);
    expect(finishCoverage(invalid, true).settled).toBe(false);
    expect(finishCoverage(advanceCoverage(first, 2, info(2), sha('a'), 1), false).settled).toBe(
      false,
    );
    expect(
      finishCoverage(advanceCoverage(first, 2, info(2, 2, 3), sha('b'), 1), false).settled,
    ).toBe(false);
  });
  it('só encerra retomada após duas observações iguais e reinicia estado inválido', () => {
    const sweep = (candidate: string | null, tail = 'b') => {
      const first = advanceCoverage(newCoverage(candidate), 1, info(1), sha('a'), 1);
      return finishCoverage(advanceCoverage(first, 2, info(2), sha(tail), 1), true);
    };
    const first = sweep(null);
    expect(first.settled).toBe(false);
    expect(sweep(first.next.candidate).settled).toBe(true);
    expect(sweep(first.next.candidate, 'c').settled).toBe(false);
    expect(readCoverage('{"next":31}')).toEqual(newCoverage());
  });
});
