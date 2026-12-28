import { describe, expect, it } from 'vitest';
import { resumirAlteracao } from '../src/alteracoes-logic.js';

describe('monitor de oportunidades', () => {
  it('marca alterações em prazos e situação para atenção prioritária', () => {
    const r = resumirAlteracao({
      campos: [
        { campo: 'valor_estimado', antes: 1, depois: 2 },
        { campo: 'data_encerramento_proposta', antes: '2026-12-01', depois: '2026-12-02' },
      ],
    });
    expect(r.prioridade).toBe('prazo_situacao');
    expect(r.campos[1]).toMatchObject({
      rotulo: 'Encerramento das propostas',
      depois: '2026-12-02',
    });
  });
  it('não inventa campos, bloqueia chaves de protótipo e limita texto', () => {
    expect(
      resumirAlteracao({ campos: [{ campo: '__proto__' }, { campo: 'inexistente' }] }),
    ).toEqual({ campos: [], prioridade: 'nao_classificada' });
    const r = resumirAlteracao({
      campos: [
        { campo: 'titulo', antes: 'x'.repeat(1300), depois: 'y' },
        { campo: 'titulo', antes: 'z' },
      ],
    });
    expect(r.prioridade).toBe('revisar');
    expect(r.campos).toHaveLength(1);
    expect(r.campos[0]?.antes).toHaveLength(1200);
  });
  it('aceita ausência de dados sem supor cancelamento ou nova data', () => {
    expect(resumirAlteracao(null).prioridade).toBe('nao_classificada');
    expect(
      resumirAlteracao({ campos: [{ campo: 'situacao', antes: {}, depois: null }] }).campos[0],
    ).toMatchObject({ antes: null, depois: null });
  });
});
