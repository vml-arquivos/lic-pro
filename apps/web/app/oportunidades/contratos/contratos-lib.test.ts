import { canOpenPage, rotaBloqueada } from '@licitecomigo/shared';
import { describe, it, expect } from 'vitest';
import {
  centavosDigitados,
  dataCivil,
  alertaVigencia,
  caminhoContratos,
  resumoValido,
  type Resumo,
} from './contratos-lib';
describe('Gestão contratual', () => {
  it('herda a proteção do pipeline também para a página e APIs novas', () => {
    expect(canOpenPage(['empresa'], '/oportunidades/contratos')).toBe(true);
    expect(canOpenPage(['aluno'], '/oportunidades/contratos')).toBe(false);
    expect(rotaBloqueada(['/oportunidades'], '/opportunities/contratos')).toBe(true);
    expect(rotaBloqueada(['/oportunidades'], '/opportunities/abc/contratos')).toBe(true);
    expect(rotaBloqueada(['/oportunidades'], '/opportunities/contratos/abc')).toBe(true);
  });

  it('converte reais em centavos sem ambiguidade, distingue zero de ausente', () => {
    expect(centavosDigitados('')).toBeNull();
    expect(centavosDigitados('0')).toBe(0);
    expect(centavosDigitados('1234,56')).toBe(123456);
    expect(centavosDigitados('9999999999.99')).toBe(999999999999);
    for (const v of ['1.234', '1.234,56', '-1', '10.001', '1e10', '10000000000'])
      expect(() => centavosDigitados(v)).toThrow();
  });
  it('compara datas civis e não infere status jurídico', () => {
    expect(dataCivil('2026-12-31')).toBe('31/12/2026');
    expect(dataCivil(null)).toBe('—');
    expect(alertaVigencia({ status: 'vigente', fim: '2026-12-29' }, '2026-12-30')).toBe(
      'Data final ultrapassada',
    );
    expect(alertaVigencia({ status: 'vigente', fim: '2026-12-30' }, '2026-12-30')).toBe(
      'Data final hoje',
    );
    expect(alertaVigencia({ status: 'vigente', fim: '2027-01-29' }, '2026-12-30')).toContain('30');
    expect(alertaVigencia({ status: 'vigente', fim: '2027-01-30' }, '2026-12-30')).toBeNull();
    expect(alertaVigencia({ status: 'encerrado', fim: '2026-01-01' }, '2026-12-30')).toBeNull();
    expect(alertaVigencia({ status: 'vigente', fim: null }, '2026-12-30')).toBe(
      'Fim não informado',
    );
  });
  it('usa o prefixo operacional e diferencia indisponibilidade de resultado vazio', () => {
    expect(caminhoContratos({ tipo: 'ata', status: 'vigente', pagina: 2 }, 'id')).toBe(
      '/opportunities/contratos?pagina=2&oportunidade_id=id&tipo=ata&status=vigente',
    );
    const r: Resumo = {
      hoje: '2026-12-30',
      totais: {
        total: 0,
        formalizacao: 0,
        vigente: 0,
        encerrado: 0,
        cancelado: 0,
        vencidos: 0,
        vencendo: 0,
        sem_fim: 0,
      },
      filtro: { total: 0, pagina: 1, paginas: 1, limite: 25 },
      data: [],
    };
    expect(resumoValido(r)).toBe(true);
    expect(resumoValido({ data: [] } as unknown as Resumo)).toBe(false);
    expect(resumoValido({ ...r, totais: { ...r.totais, vigente: 1 } })).toBe(false);
  });
});
