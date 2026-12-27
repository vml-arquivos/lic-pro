import { describe, expect, it } from 'vitest';
import { filtrosParaSalvar, manterModoDaBusca, paramsFromForm } from './radar-lib';

describe('paramsFromForm', () => {
  it('guarda vários portais e os seis filtros novos do PNCP', () => {
    const form = new FormData();
    form.append('portal', 'bnc');
    form.append('portal', 'bll-compras');
    form.append('fonte_orcamentaria', 'Federal');
    form.append('emenda', 'true');
    form.append('sigiloso', '');
    form.append('status', 'todos');
    const params = paramsFromForm(form);
    expect(params.getAll('portal')).toEqual(['bnc', 'bll-compras']);
    expect(params.get('fonte_orcamentaria')).toBe('Federal');
    expect(params.get('emenda')).toBe('true');
    expect(params.has('sigiloso')).toBe(false);
    expect(params.has('status')).toBe(false);
  });
});

describe('modo da busca e filtros salvos', () => {
  it('mantém o radar livre ao buscar e limpar sem herdar valores antigos', () => {
    const atual = new URLSearchParams('sem_perfil=1&uf=DF&item=software');
    expect(manterModoDaBusca(atual, new URLSearchParams('q=cadeira')).toString()).toBe(
      'q=cadeira&sem_perfil=1',
    );
    expect(manterModoDaBusca(atual, new URLSearchParams()).toString()).toBe('sem_perfil=1');
    expect(
      manterModoDaBusca(new URLSearchParams(), new URLSearchParams('q=cadeira')).toString(),
    ).toBe('q=cadeira');
  });

  it('não perde itens, segmentos ou portais da mesma busca', () => {
    const filtros = filtrosParaSalvar(
      new URLSearchParams(
        'item=cadeira&item=mesa&segmento=a&segmento=b&portal=bnc&portal=bll&page=2&sem_perfil=1&q=escritorio',
      ),
    );
    expect(filtros).toEqual({
      item: ['cadeira', 'mesa'],
      segmento: ['a', 'b'],
      portal: ['bnc', 'bll'],
      sem_perfil: '1',
      q: 'escritorio',
    });
  });
});
