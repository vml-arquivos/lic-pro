import { describe, expect, it } from 'vitest';
import {
  cruzarDocumentos,
  montarPassos,
  proximoPasso,
  resumoDocumentos,
  tipoDoItem,
  type DocEmpresa,
  type EsteiraFatos,
  type ItemEntrada,
} from '../src/esteira-logic.js';

const base: EsteiraFatos = {
  status: 'salva',
  decisao: null,
  checklist_total: 0,
  checklist_obrigatorios_pendentes: 0,
  docs_faltando: 0,
  docs_vencidos: 0,
};
const atual = (f: EsteiraFatos) => montarPassos(f).find((p) => p.estado === 'atual')?.codigo;

describe('esteira: passos', () => {
  it('começa em “ler o edital” e avança com a etapa e a decisão', () => {
    expect(atual(base)).toBe('ler_edital');
    expect(atual({ ...base, status: 'em_analise' })).toBe('decidir');
    expect(atual({ ...base, status: 'em_habilitacao', decisao: 'participar' })).toBe('documentos');
    expect(
      atual({
        ...base,
        status: 'em_habilitacao',
        decisao: 'participar',
        checklist_total: 5,
      }),
    ).toBe('proposta');
    expect(atual({ ...base, status: 'proposta', decisao: 'participar', checklist_total: 5 })).toBe(
      'resultado',
    );
  });

  it('documentação só fica pronta sem pendência, falta ou vencido', () => {
    const f = { ...base, status: 'em_habilitacao', decisao: 'participar', checklist_total: 5 };
    expect(atual({ ...f, docs_faltando: 1 })).toBe('documentos');
    expect(atual({ ...f, docs_vencidos: 1 })).toBe('documentos');
    expect(atual({ ...f, checklist_obrigatorios_pendentes: 2 })).toBe('documentos');
  });

  it('não participar encerra o processo', () => {
    const f = { ...base, status: 'decidida', decisao: 'nao_participar' };
    const passos = montarPassos(f);
    expect(passos.some((p) => p.estado === 'atual')).toBe(false);
    expect(proximoPasso(passos, f).codigo).toBe('nenhuma');
  });

  it('ganha ou perdida conclui tudo', () => {
    const f = { ...base, status: 'ganha', decisao: 'participar', checklist_total: 3 };
    const passos = montarPassos(f);
    expect(passos.every((p) => p.estado === 'feito')).toBe(true);
    expect(proximoPasso(passos, f).titulo).toBe('Processo concluído');
  });

  it('o próximo passo de documentos diz o que falta', () => {
    const f = {
      ...base,
      status: 'em_habilitacao',
      decisao: 'participar',
      checklist_total: 4,
      docs_faltando: 2,
      docs_vencidos: 1,
    };
    const prox = proximoPasso(montarPassos(f), f);
    expect(prox.codigo).toBe('preparar');
    expect(prox.texto).toContain('2 documento(s) não cadastrado(s)');
    expect(prox.texto).toContain('1 documento(s) vencido(s)');
  });
});

describe('esteira: documentos', () => {
  it('liga o item do checklist ao tipo de documento', () => {
    expect(tipoDoItem('Certificado de regularidade do FGTS (CRF)')).toBe('certidao_fgts');
    expect(tipoDoItem('Certidão negativa de débitos trabalhistas (CNDT)')).toBe(
      'certidao_trabalhista',
    );
    expect(tipoDoItem('Certidão negativa de débitos federais e dívida ativa da União')).toBe(
      'certidao_federal',
    );
    expect(tipoDoItem('Certidão de regularidade estadual')).toBe('certidao_estadual');
    expect(tipoDoItem('Certidão negativa de falência ou recuperação judicial')).toBe(
      'certidao_falencia',
    );
    expect(tipoDoItem('Balanço patrimonial do último exercício')).toBe('balanco');
    expect(tipoDoItem('Contrato social ou ato constitutivo atualizado')).toBe('contrato_social');
    expect(tipoDoItem('Proposta com preço')).toBeNull();
  });

  const item = (id: string, titulo: string, extra: Partial<ItemEntrada> = {}): ItemEntrada => ({
    id,
    titulo,
    descricao: null,
    obrigatorio: true,
    concluido: false,
    evidencia_url: null,
    ...extra,
  });
  const doc = (tipo: string, situacao: string, dias: number | null): DocEmpresa => ({
    id: `d-${tipo}-${situacao}`,
    tipo,
    nome: `Doc ${tipo}`,
    numero: null,
    valido_ate: dias === null ? null : '2030-01-01',
    situacao,
    dias_restantes: dias,
    link_url: null,
  });

  it('classifica em dia, vencendo, vencido, faltando e conferir', () => {
    const linhas = cruzarDocumentos(
      [
        item('1', 'Certificado de regularidade do FGTS (CRF)'),
        item('2', 'Certidão de regularidade estadual'),
        item('3', 'Certidão de regularidade municipal'),
        item('4', 'Certidão negativa de falência ou recuperação judicial'),
        item('5', 'Comprovante de inscrição no CNPJ'),
        item('6', 'Declaração de inexistência de fato impeditivo'),
      ],
      [
        doc('certidao_fgts', 'valido', 90),
        doc('certidao_estadual', 'vencendo', 10),
        doc('certidao_municipal', 'vencido', -3),
      ],
    );
    expect(linhas.map((l) => l.situacao)).toEqual([
      'ok',
      'vencendo',
      'vencido',
      'faltando',
      'conferir',
      'conferir',
    ]);
    expect(resumoDocumentos(linhas)).toMatchObject({
      total: 6,
      prontos: 1,
      vencendo: 1,
      vencidos: 1,
      faltando: 1,
      conferir: 2,
    });
  });

  it('com dois documentos do mesmo tipo, vale o de validade mais longa', () => {
    const velho = { ...doc('certidao_fgts', 'vencido', -5), id: 'velho', valido_ate: '2020-01-01' };
    const novo = { ...doc('certidao_fgts', 'valido', 60), id: 'novo', valido_ate: '2031-01-01' };
    const [linha] = cruzarDocumentos(
      [item('1', 'Certificado de regularidade do FGTS (CRF)')],
      [velho, novo],
    );
    expect(linha?.documento?.id).toBe('novo');
    expect(linha?.situacao).toBe('ok');
  });
});
