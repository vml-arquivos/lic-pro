import { describe, expect, it } from 'vitest';
import {
  QUESTIONARIO_EMPRESA,
  analisarPerfil,
  etapaAutomatica,
  limparRespostas,
} from '../src/questionario.js';

describe('questionário da empresa', () => {
  it('descarta pergunta e opção que não existem', () => {
    expect(
      limparRespostas({ porte: 'me', porte_x: 'me', experiencia: 'inventada', volume: 3 }),
    ).toEqual({ porte: 'me' });
  });

  it('toda pergunta tem id único e ao menos duas opções', () => {
    const ids = QUESTIONARIO_EMPRESA.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const q of QUESTIONARIO_EMPRESA) expect(q.opcoes.length).toBeGreaterThanOrEqual(2);
  });

  it('iniciante sem documentação recebe plano Essencial e começa pela habilitação', () => {
    const a = analisarPerfil({
      experiencia: 'nunca',
      documentacao: 'nao_sei',
      equipe: 'so_eu',
      volume: '1-2',
      dificuldade: 'documentos',
    });
    expect(a.maturidade).toBe('iniciante');
    expect(a.plano_sugerido).toBe('empresa-essencial');
    expect(a.recomendacoes.join(' ')).toMatch(/habilitação/i);
    expect(a.recomendacoes.length).toBeGreaterThanOrEqual(3);
    expect(a.recomendacoes.length).toBeLessThanOrEqual(4);
  });

  it('empresa com equipe e volume alto é avançada e recebe o plano Empresa', () => {
    const a = analisarPerfil({
      experiencia: 'regular',
      documentacao: 'em_dia',
      equipe: '4+',
      volume: '10+',
    });
    expect(a).toMatchObject({
      maturidade: 'avancado',
      pontuacao: 100,
      plano_sugerido: 'empresa-equipe',
    });
  });

  it('sem respostas não quebra', () => {
    expect(analisarPerfil({})).toMatchObject({
      maturidade: 'iniciante',
      pontuacao: 0,
      respondidas: 0,
    });
  });
});

describe('etapa automática da esteira de clientes', () => {
  const agora = new Date('2026-12-18T12:00:00Z');
  const base = {
    assinatura_status: null,
    teste_fim_em: null,
    onboarding_concluido: false,
    ultimo_acesso: null,
    buscas_ativas: 0,
    agora,
  };
  it('segue o ciclo do cliente', () => {
    expect(etapaAutomatica(base)).toBe('novo');
    expect(
      etapaAutomatica({
        ...base,
        onboarding_concluido: true,
        ultimo_acesso: '2026-12-17T12:00:00Z',
      }),
    ).toBe('onboarding');
    expect(
      etapaAutomatica({
        ...base,
        assinatura_status: 'trial',
        teste_fim_em: '2026-12-24T12:00:00Z',
      }),
    ).toBe('teste');
    expect(
      etapaAutomatica({
        ...base,
        assinatura_status: 'trial',
        teste_fim_em: '2026-12-19T12:00:00Z',
      }),
    ).toBe('negociacao');
    expect(
      etapaAutomatica({
        ...base,
        assinatura_status: 'trial',
        teste_fim_em: '2026-12-17T12:00:00Z',
      }),
    ).toBe('perdido');
    expect(
      etapaAutomatica({
        ...base,
        assinatura_status: 'ativa',
        ultimo_acesso: '2026-12-16T12:00:00Z',
      }),
    ).toBe('cliente');
    expect(
      etapaAutomatica({
        ...base,
        assinatura_status: 'ativa',
        ultimo_acesso: '2026-11-01T12:00:00Z',
      }),
    ).toBe('em_risco');
    expect(etapaAutomatica({ ...base, assinatura_status: 'past_due' })).toBe('em_risco');
    expect(etapaAutomatica({ ...base, assinatura_status: 'cancelada' })).toBe('perdido');
  });
});
