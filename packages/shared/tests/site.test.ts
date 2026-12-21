import { describe, expect, it } from 'vitest';
import {
  INICIO_PADRAO,
  blocosParaTexto,
  blocosValidos,
  leituraEstimada,
  linkSeguro,
  normalizarInicio,
  slugDoTitulo,
  slugValido,
  textoParaBlocos,
} from '../src/index.js';
import { INICIO_PADRAO as PADRAO_DO_SITE } from '../../../apps/site/lib/inicio-padrao';

describe('conteúdo da página inicial', () => {
  it('o site tem a mesma cópia do texto padrão (usada quando a API não responde)', () => {
    expect(PADRAO_DO_SITE).toEqual(INICIO_PADRAO);
  });

  it('sem nada salvo, devolve o texto padrão completo', () => {
    expect(normalizarInicio(null)).toEqual(INICIO_PADRAO);
    expect(normalizarInicio({})).toEqual(INICIO_PADRAO);
    expect(normalizarInicio('lixo')).toEqual(INICIO_PADRAO);
  });

  it('usa o que foi salvo e completa o resto com o padrão', () => {
    const conteudo = normalizarInicio({ hero: { titulo: '  Novo título  ' } });
    expect(conteudo.hero.titulo).toBe('Novo título');
    expect(conteudo.hero.texto).toBe(INICIO_PADRAO.hero.texto);
    expect(conteudo.faq).toEqual(INICIO_PADRAO.faq);
  });

  it('campo apagado volta para o padrão, lista vazia também', () => {
    const conteudo = normalizarInicio({ hero: { titulo: '' }, dores: { itens: ['', ' '] } });
    expect(conteudo.hero.titulo).toBe(INICIO_PADRAO.hero.titulo);
    expect(conteudo.dores.itens).toEqual(INICIO_PADRAO.dores.itens);
  });

  it('corta textos longos e listas grandes', () => {
    const conteudo = normalizarInicio({
      hero: { titulo: 'x'.repeat(500) },
      dores: { itens: Array.from({ length: 40 }, (_, i) => `item ${i}`) },
    });
    expect(conteudo.hero.titulo.length).toBe(160);
    expect(conteudo.dores.itens.length).toBe(12);
  });

  it('aviso só liga com texto e o link aceita só http(s) ou caminho do site', () => {
    expect(normalizarInicio({ aviso: { ativo: true, texto: '' } }).aviso.ativo).toBe(false);
    expect(normalizarInicio({ aviso: { ativo: true, texto: 'Oi' } }).aviso.ativo).toBe(true);
    expect(linkSeguro('javascript:alert(1)')).toBe('');
    expect(linkSeguro('//outro.site')).toBe('');
    expect(linkSeguro('/planos')).toBe('/planos');
    expect(linkSeguro('https://exemplo.com/a')).toBe('https://exemplo.com/a');
  });

  it('foto do topo só com identificador válido', () => {
    expect(normalizarInicio({ hero: { foto_midia_id: 'abc' } }).hero.foto_midia_id).toBeNull();
    const id = '6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f';
    expect(normalizarInicio({ hero: { foto_midia_id: id } }).hero.foto_midia_id).toBe(id);
  });
});

describe('texto do blog', () => {
  it('converte subtítulos, listas e parágrafos e volta igual', () => {
    const texto = '## Começo\n\nPrimeira linha\ncontinua aqui.\n\n- um\n- dois\n\nFim.';
    const blocos = textoParaBlocos(texto);
    expect(blocos).toEqual([
      { h: 'Começo' },
      { p: 'Primeira linha continua aqui.' },
      { ul: ['um', 'dois'] },
      { p: 'Fim.' },
    ]);
    expect(textoParaBlocos(blocosParaTexto(blocos))).toEqual(blocos);
  });

  it('ignora blocos inválidos vindos do banco', () => {
    expect(blocosValidos([{ p: 'ok' }, { x: 1 }, { ul: ['a', 2, ''] }, 'texto'])).toEqual([
      { p: 'ok' },
      { ul: ['a'] },
    ]);
    expect(blocosValidos(null)).toEqual([]);
  });

  it('gera endereço amigável e confere o formato', () => {
    expect(slugDoTitulo('Lei 14.133: prazos e ação!')).toBe('lei-14-133-prazos-e-acao');
    expect(slugValido('lei-14-133')).toBe(true);
    expect(slugValido('Lei 14')).toBe(false);
    expect(slugValido('-a')).toBe(false);
  });

  it('estima o tempo de leitura em minutos', () => {
    expect(leituraEstimada([{ p: 'curto' }])).toBe(1);
    expect(leituraEstimada([{ p: Array.from({ length: 1000 }, () => 'palavra').join(' ') }])).toBe(
      5,
    );
  });
});
