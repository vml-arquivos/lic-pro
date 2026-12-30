import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GruposEstrategicos } from './GruposEstrategicos';
import type { Estrategia } from './carteira-estrategia-lib';
const base: Estrategia = {
  dimensao: 'orgao',
  grupo: '12345678901234',
  rotulo_grupo: 'Órgão exemplo',
  total_grupo: 7,
  sem_dados: 5,
  pagina: 1,
  limite: 10,
  total_grupos: 2,
  paginas: 1,
  grupos: [
    {
      grupo: '12345678901234',
      rotulo: 'Órgão exemplo',
      total: 7,
      etapas_nao_finais: 2,
      propostas: 1,
      ganhas: 5,
      perdidas: 0,
      arquivadas: 0,
      sem_decisao: 1,
    },
    {
      grupo: 'sem_dados',
      rotulo: 'Sem identificação',
      total: 5,
      etapas_nao_finais: 0,
      propostas: 0,
      ganhas: 0,
      perdidas: 5,
      arquivadas: 0,
      sem_decisao: 0,
    },
  ],
};
const render = (estrategia: Estrategia) =>
  renderToStaticMarkup(
    React.createElement(GruposEstrategicos, {
      estrategia,
      onGrupo: () => undefined,
      onPagina: () => undefined,
    }),
  );
describe('Grupos estratégicos', () => {
  it('mostra identificador, estado selecionado, acesso aos editais e contexto das propostas', () => {
    const html = render(base);
    expect(html).toContain('CNPJ 12345678901234');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('Limpar grupo');
    expect(html).toContain('href="#carteira-registros"');
    expect(html).toContain('1 proposta');
    expect(html).toContain('1 sem decisão');
    expect(html).toContain('100%');
    expect(html).not.toContain('>0%<');
    expect(html.match(/disabled=""/g)).toHaveLength(2);
  });
  it('exibe carteira realmente vazia sem tabela ou taxa inventada', () => {
    const html = render({
      ...base,
      grupo: null,
      rotulo_grupo: null,
      total_grupo: 0,
      total_grupos: 0,
      sem_dados: 0,
      grupos: [],
    });
    expect(html).toContain('Nenhuma oportunidade registrada');
    expect(html).not.toContain('<table');
    expect(html).not.toContain('Limpar grupo');
  });
});
