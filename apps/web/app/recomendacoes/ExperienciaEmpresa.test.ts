import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ExperienciaEmpresa, type EstadoExperiencia } from './ExperienciaEmpresa';

const render = (experiencia: EstadoExperiencia) =>
  renderToStaticMarkup(createElement(ExperienciaEmpresa, { experiencia }));
const resultado = { edital_id: 'fixture', comparavel: true, ganhas: 2, perdidas: 1 };
describe('Histórico empresarial nas indicações', () => {
  it('mostra os resultados e não apresenta probabilidade ou estimativa', () => {
    const html = render({ estado: 'pronto', resultado });
    for (const text of [
      'Ganhas',
      'Perdidas',
      'Resultados registrados',
      'Mesma UF',
      'não confirma adjudicação',
      'não entra na contagem',
    ])
      expect(html).toContain(text);
    expect(html).not.toContain('%');
  });
  it('diferencia carteira vazia de ausência de dados comparáveis', () => {
    expect(
      render({ estado: 'pronto', resultado: { ...resultado, ganhas: 0, perdidas: 0 } }),
    ).toContain('Nenhum resultado final registrado');
    expect(render({ estado: 'pronto', resultado: { ...resultado, comparavel: false } })).toContain(
      'UF ou código',
    );
  });
  it('trata ausência de vínculo e falha sem afetar nota ou inventar resultados', () => {
    expect(render({ estado: 'sem_empresa' })).toContain('vincule uma empresa');
    expect(render({ estado: 'indisponivel' })).toContain('A nota continua disponível');
    expect(render({ estado: 'carregando' })).toContain('role="status"');
  });
});
