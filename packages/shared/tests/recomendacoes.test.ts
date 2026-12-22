import { describe, expect, it } from 'vitest';
import {
  conferirDocumentacao,
  lacunasDoPerfil,
  motivosDaRecomendacao,
  type ResultadoAnalise,
} from '../src/index.js';

const hoje = new Date('2027-01-10T12:00:00-03:00');
const encerramento = '2027-01-20T09:00:00-03:00';

function situacao(resumo: ReturnType<typeof conferirDocumentacao>, tipo: string) {
  return resumo.itens.find((item) => item.tipo === tipo)?.situacao;
}

describe('documentação de habilitação', () => {
  it('sem documentos cadastrados, tudo falta', () => {
    const resumo = conferirDocumentacao({ documentos: [], encerramento, fatos: null, hoje });
    expect(resumo.itens.every((item) => item.situacao === 'falta')).toBe(true);
    expect(resumo.prontos).toBe(0);
    expect(resumo.pendentes).toBe(resumo.itens.length);
  });

  it('separa válido, vencido e o que vence antes do prazo de propostas', () => {
    const resumo = conferirDocumentacao({
      documentos: [
        { tipo: 'certidao_federal', nome: 'CND', valido_ate: '2027-03-01' },
        { tipo: 'certidao_fgts', nome: 'FGTS', valido_ate: '2027-01-15' },
        { tipo: 'certidao_trabalhista', nome: 'CNDT', valido_ate: '2027-01-05' },
        { tipo: 'contrato_social', nome: 'Contrato', valido_ate: null },
      ],
      encerramento,
      fatos: null,
      hoje,
    });
    expect(situacao(resumo, 'certidao_federal')).toBe('ok');
    expect(situacao(resumo, 'certidao_fgts')).toBe('vence_antes');
    expect(situacao(resumo, 'certidao_trabalhista')).toBe('vencido');
    expect(situacao(resumo, 'contrato_social')).toBe('ok');
    expect(resumo.prontos).toBe(2);
  });

  it('usa o documento de validade mais longa quando há mais de um', () => {
    const resumo = conferirDocumentacao({
      documentos: [
        { tipo: 'certidao_federal', nome: 'antiga', valido_ate: '2027-01-01' },
        { tipo: 'certidao_federal', nome: 'nova', valido_ate: '2027-06-01' },
      ],
      encerramento,
      fatos: null,
      hoje,
    });
    expect(situacao(resumo, 'certidao_federal')).toBe('ok');
  });

  it('segue a leitura do edital para atestado e balanço', () => {
    const resumo = conferirDocumentacao({
      documentos: [],
      encerramento,
      fatos: [
        { id: 'atestado', valor: 'Não exigido', pagina: 12 },
        { id: 'balanco', valor: 'Exige índices (LG, LC)', pagina: 14 },
      ],
      hoje,
    });
    expect(situacao(resumo, 'atestado_capacidade')).toBe('nao_exigido');
    const balanco = resumo.itens.find((item) => item.tipo === 'balanco');
    expect(balanco?.situacao).toBe('falta');
    expect(balanco?.origem).toEqual({
      tipo: 'edital',
      pagina: 14,
      detalhe: 'Exige índices (LG, LC)',
    });
    expect(resumo.pendentes).toBe(resumo.itens.length - 1);
  });
});

describe('motivos e perfil', () => {
  const analise: ResultadoAnalise = {
    nota: 78,
    componentes: [
      { chave: 'aderencia', rotulo: 'Aderência', pontos: 90, detalhe: 'Combina com o seu perfil.' },
      { chave: 'prazo', rotulo: 'Prazo', pontos: 100, detalhe: 'Encerra em 10 dias.' },
      { chave: 'valor', rotulo: 'Valor', pontos: 30, detalhe: 'Valor acima da sua faixa.' },
      { chave: 'facilidade', rotulo: 'Facilidade', pontos: 70, detalhe: 'Poucos itens.' },
      { chave: 'margem', rotulo: 'Folga', pontos: 50, detalhe: 'Sem histórico.' },
    ],
    valor_provavel: null,
    desconto_tipico_pct: null,
    desconto_base: null,
    lucro_estimado: null,
    sinais: [{ tipo: 'positivo', texto: 'No seu estado.' }],
    confianca: 'media',
  };

  it('motivos vêm dos critérios mais fortes, sem repetir, até quatro', () => {
    expect(motivosDaRecomendacao(analise)).toEqual([
      'Encerra em 10 dias.',
      'Combina com o seu perfil.',
      'Poucos itens.',
      'No seu estado.',
    ]);
  });

  it('aponta o que falta no perfil', () => {
    expect(
      lacunasDoPerfil({
        ufs: [],
        palavras: [],
        segmentos: [],
        itens: [],
        valor_min: null,
        valor_max: null,
      }),
    ).toHaveLength(3);
    expect(
      lacunasDoPerfil({
        ufs: ['DF'],
        palavras: ['limpeza'],
        segmentos: [],
        itens: [],
        valor_min: 1000,
        valor_max: null,
      }),
    ).toEqual([]);
    // Nichos liberados já dizem o que a pessoa vende.
    expect(
      lacunasDoPerfil({
        ufs: ['DF'],
        palavras: [],
        segmentos: [],
        itens: [],
        valor_min: null,
        valor_max: 500000,
        nichos: ['tecnologia'],
      }),
    ).toEqual([]);
  });
});
