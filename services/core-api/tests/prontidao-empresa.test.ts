import { describe, expect, it } from 'vitest';
import {
  avaliarProntidao,
  prazoProntidao,
  type CadastroDoc,
  type ItemProntidao,
} from '../src/prontidao-empresa.js';

const hoje = '2026-12-31';
const entradaPrazo = {
  fonte_revisar: false,
  encerramento: '2027-02-01T15:00:00.000Z',
  alternativa: null,
  encerramento_divergente: false,
  encerramento_decorrido: false,
  dia_encerramento: '2027-02-01',
};
const prazo = prazoProntidao(entradaPrazo);
const item = (
  id: string,
  titulo: string,
  obrigatorio = true,
  concluido: boolean | null = null,
): ItemProntidao => ({ id, titulo, obrigatorio, concluido });
const doc = (id: string, tipo: string, valido_ate: string | null): CadastroDoc => ({
  id,
  tipo,
  nome: id,
  valido_ate,
});

describe('prontidão preventiva', () => {
  it('não usa uma data divergente, passada, ausente ou uma fonte que exige conferência', () => {
    expect(prazo.estado).toBe('futuro');
    expect(
      prazoProntidao({
        ...entradaPrazo,
        encerramento_divergente: true,
        alternativa: '2027-02-02T15:00:00Z',
      }),
    ).toMatchObject({ estado: 'divergente', dia: null });
    expect(prazoProntidao({ ...entradaPrazo, encerramento_decorrido: true })).toMatchObject({
      estado: 'decorrido',
      dia: null,
    });
    expect(prazoProntidao({ ...entradaPrazo, encerramento: null })).toMatchObject({
      estado: 'sem_data',
      dia: null,
    });
    expect(prazoProntidao({ ...entradaPrazo, fonte_revisar: true })).toMatchObject({
      estado: 'conferir_fonte',
      dia: null,
    });
  });

  it('prefere data conhecida que cobre o prazo a cadastro sem data e nunca valida atestados ou declarações por tipo', () => {
    const r = avaliarProntidao(
      [
        item('fgts', 'Certificado FGTS'),
        item('federal', 'Certidão federal', true, true),
        item('estadual', 'Certidão estadual'),
        item('municipal', 'Certidão municipal'),
        item('falencia', 'Certidão de falência'),
        item('atestado', 'Atestado de capacidade técnica', false, true),
        item('decl', 'Declaração de inexistência'),
        item('contrato', 'Contrato social'),
        item('personalizado', 'Credenciamento no portal'),
      ],
      [
        doc('fgts-sem-data', 'certidao_fgts', null),
        doc('fgts-valido', 'certidao_fgts', '2027-02-02'),
        doc('federal-vencido', 'certidao_federal', '2026-12-30'),
        doc('estadual-antes', 'certidao_estadual', '2027-01-31'),
        doc('municipal-dia', 'certidao_municipal', '2027-02-01'),
        doc('falencia-sem-data', 'certidao_falencia', null),
        doc('falencia-vencida', 'certidao_falencia', '2026-10-01'),
        doc('atestado-valido', 'atestado_capacidade', '2027-12-31'),
        doc('declaracao-valida', 'declaracao', '2027-12-31'),
      ],
      hoje,
      prazo,
    );
    const l = Object.fromEntries(r.linhas.map((x) => [x.id, x]));
    expect(l.fgts).toMatchObject({
      situacao: 'cobre_data_informada',
      documento: { nome: 'fgts-valido' },
      candidatos: 2,
    });
    expect(l.federal).toMatchObject({ situacao: 'vencido', concluido: true });
    expect(l.estadual?.situacao).toBe('vence_antes');
    expect(l.municipal?.situacao).toBe('vence_no_dia');
    expect(l.falencia).toMatchObject({
      situacao: 'sem_validade',
      cadastros_vencidos: 1,
      candidatos: 2,
    });
    expect(l.atestado?.situacao).toBe('conferencia_manual');
    expect(l.decl?.situacao).toBe('conferencia_manual');
    expect(l.contrato?.situacao).toBe('sem_cadastro');
    expect(l.personalizado?.situacao).toBe('conferencia_manual');
    expect(r).toMatchObject({
      total: 9,
      obrigatorios: 8,
      obrigatorios_a_conferir: 7,
      obrigatorios_datas_cobrem: 1,
      marcados: 2,
    });
    expect(r.linhas[0]?.id).toBe('federal');
    expect(r.linhas.at(-1)?.id).toBe('atestado');
  });

  it('sem data de referência, nenhuma data de cadastro é tratada como cobertura do prazo', () => {
    const r = avaliarProntidao(
      [item('fgts', 'FGTS')],
      [doc('d', 'certidao_fgts', '2029-01-01')],
      hoje,
      prazoProntidao({ ...entradaPrazo, encerramento_divergente: true }),
    );
    expect(r.linhas[0]?.situacao).toBe('sem_referencia');
    expect(r.obrigatorios_datas_cobrem).toBe(0);
    expect(avaliarProntidao([], [], hoje, prazo)).toMatchObject({
      total: 0,
      obrigatorios_a_conferir: 0,
    });
  });
});
