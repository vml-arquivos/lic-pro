import { describe, expect, it } from 'vitest';
import { enderecoPublicado, localizarEvidencia } from './leitura-lib';

describe('referências dos documentos', () => {
  const doc = { chave: '0123456789ab', nome: 'Edital.pdf', estado: 'lido', paginas: 36 };
  it('abre a página exata do arquivo identificado de forma inequívoca', () => {
    expect(localizarEvidencia([doc], { documento: 'Edital.pdf', pagina: 8 })).toEqual({
      chave: doc.chave,
      pagina: 8,
    });
  });
  it('não inventa uma origem quando há nomes repetidos ou evidência sem arquivo', () => {
    expect(
      localizarEvidencia([doc, { ...doc, chave: '111111111111' }], {
        documento: doc.nome,
        pagina: 8,
      }),
    ).toBeNull();
    expect(localizarEvidencia([], { documento: doc.nome, pagina: 8 })).toBeNull();
  });
  it('não abre páginas omitidas, inválidas ou de arquivos não lidos', () => {
    for (const pagina of [0, -1, 37, 2.5, NaN]) {
      expect(localizarEvidencia([doc], { documento: doc.nome, pagina })).toBeNull();
    }
    expect(
      localizarEvidencia([{ ...doc, estado: 'falhou' }], { documento: doc.nome, pagina: 1 }),
    ).toBeNull();
  });
  it('diferencia PDFs extraídos de um ZIP pelo nome completo', () => {
    const zip = { ...doc, nome: 'Anexos.zip / Edital.pdf' };
    expect(localizarEvidencia([doc, zip], { documento: zip.nome, pagina: 1 })).toEqual({
      chave: zip.chave,
      pagina: 1,
    });
  });
});

describe('links publicados', () => {
  it('mantém caminho, consulta e fragmento do PNCP e usa host oficial www', () => {
    expect(enderecoPublicado('https://pncp.gov.br/api/arquivo/1?x=2#p')).toBe(
      'https://www.pncp.gov.br/api/arquivo/1?x=2#p',
    );
    expect(enderecoPublicado('https://www.gov.br/compras/')).toBe('https://www.gov.br/compras/');
  });
  it('não cria links para scripts, arquivos locais, credenciais ou endereços relativos', () => {
    for (const url of [
      undefined,
      '',
      'javascript:alert(1)',
      'data:text/html,x',
      'file:///etc/passwd',
      'https://user:pass@example.com',
      '/arquivo',
      '//example.com/arquivo',
    ]) {
      expect(enderecoPublicado(url)).toBeNull();
    }
  });
});
