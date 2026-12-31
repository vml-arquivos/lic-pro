import { describe, expect, it } from 'vitest';
import { caminhoAtencao, fatosAtencao, type ItemAtencao } from './atencao-contratual-lib';
import { caminhoContratos } from './contratos-lib';

const item: ItemAtencao = {
  id: 'contrato',
  tipo: 'contrato',
  numero: '01',
  objeto: 'Objeto',
  status: 'vigente',
  fim: null,
  acao: 'conferir_vigencia',
  prioridade: 2,
  data_acao: null,
  exec_hoje_ou_antes: 1,
  exec_proximos: 0,
  exec_sem_data: 0,
  alt_hoje_ou_antes: 0,
  alt_proximos: 1,
  alt_proximos_30: 2,
  alt_sem_data: 0,
};
describe('atenção contratual', () => {
  it('encaminha ao instrumento e às áreas existentes', () => {
    expect(caminhoAtencao(item)).toBe('/oportunidades/contratos?instrumento=contrato');
    expect(caminhoAtencao({ ...item, acao: 'acompanhar_execucao' })).toBe(
      '/oportunidades/contratos/contrato/execucao',
    );
    expect(caminhoAtencao({ ...item, acao: 'acompanhar_alteracoes' })).toBe(
      '/oportunidades/contratos/contrato/alteracoes',
    );
    expect(caminhoContratos({ tipo: '', status: '', pagina: 1 }, undefined, 'contrato')).toContain(
      'instrumento_id=contrato',
    );
    expect(caminhoContratos({ tipo: '', status: '', pagina: 1 })).not.toContain('instrumento_id');
  });
  it('distingue ausência de fim, previstas e alterações não formalizadas', () => {
    const f = fatosAtencao(item).join(' ');
    expect(f).toContain('Fim não informado');
    expect(f).toContain('1 registro(s)');
    expect(f).toContain('3 alteração(ões) em análise');
    expect(fatosAtencao({ ...item, fim: '2026-12-30' }).join(' ')).toContain('30/12/2026');
  });
});
