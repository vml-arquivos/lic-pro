import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FaixaHistorica, type EstadoFaixaHistorica } from './FaixaHistorica';

const render = (faixa: EstadoFaixaHistorica) =>
  renderToStaticMarkup(createElement(FaixaHistorica, { faixa }));

describe('FaixaHistorica nas indicações do Hexa', () => {
  it('mostra os três cenários e suas limitações', () => {
    const html = render({
      estado: 'pronto',
      projecao: {
        estado: 'disponivel',
        amostras: 12,
        razoes: { q25: 0.6, mediana: 0.8, q75: 1.1 },
        valores: { q25: 60000, mediana: 80000, q75: 110000 },
      },
    });
    for (const texto of [
      '60.000',
      '80.000',
      '110.000',
      'Mediana',
      '12 resultados',
      '365',
      'não são probabilidade de vitória',
    ]) {
      expect(html).toContain(texto);
    }
  });
  it('explica amostra escassa, sem apresentar estimativa monetária', () => {
    const html = render({
      estado: 'pronto',
      projecao: { estado: 'amostra_insuficiente', amostras: 3 },
    });
    expect(html).toContain('insuficiente');
    expect(html).toContain('12');
    expect(html).not.toContain('R$');
  });
  it('não bloqueia nem simula dados quando a API falha ou está carregando', () => {
    expect(render({ estado: 'indisponivel' })).toContain('A nota continua disponível');
    expect(render({ estado: 'carregando' })).toContain('role="status"');
    expect(
      render({ estado: 'pronto', projecao: { estado: 'dados_invalidos', amostras: 12 } }),
    ).toContain('dados inconsistentes');
  });
});
