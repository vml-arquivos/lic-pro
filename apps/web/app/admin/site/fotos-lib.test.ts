import { describe, expect, it } from 'vitest';
import {
  base64DoDataUrl,
  bytesDoBase64,
  medidasReduzidas,
  tamanhoLegivel,
  urlDaFoto,
} from './fotos-lib';

describe('fotos do site', () => {
  it('reduz só o que passa do lado máximo, mantendo a proporção', () => {
    expect(medidasReduzidas(1200, 800)).toEqual({ largura: 1200, altura: 800 });
    expect(medidasReduzidas(4000, 3000)).toEqual({ largura: 2000, altura: 1500 });
    expect(medidasReduzidas(1000, 5000)).toEqual({ largura: 400, altura: 2000 });
  });

  it('lê o base64 de um data URL e calcula o tamanho real', () => {
    expect(base64DoDataUrl('data:image/png;base64,QUJD')).toBe('QUJD');
    expect(bytesDoBase64('QUJD')).toBe(3);
    expect(bytesDoBase64('QUI=')).toBe(2);
    expect(bytesDoBase64('QQ==')).toBe(1);
  });

  it('mostra o tamanho de forma legível e monta o endereço da foto', () => {
    expect(tamanhoLegivel(500)).toBe('500 B');
    expect(tamanhoLegivel(2048)).toBe('2 KB');
    expect(tamanhoLegivel(1572864)).toBe('1,5 MB');
    expect(urlDaFoto('abc')).toBe('/api/core/public/site/midia/abc');
  });
});
