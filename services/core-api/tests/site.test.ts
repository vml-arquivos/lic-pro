import { describe, expect, it } from 'vitest';
import { tipoDaImagem } from '../src/site.js';

describe('fotos do site', () => {
  it('reconhece JPG, PNG e WebP pela assinatura do arquivo', () => {
    expect(tipoDaImagem(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]))).toBe('image/jpeg');
    expect(tipoDaImagem(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]))).toBe(
      'image/png',
    );
    expect(tipoDaImagem(Buffer.from('RIFF\u0000\u0000\u0000\u0000WEBPVP8 ', 'latin1'))).toBe(
      'image/webp',
    );
  });

  it('recusa o que não é foto, mesmo com nome de foto', () => {
    expect(tipoDaImagem(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(tipoDaImagem(Buffer.from('%PDF-1.7'))).toBeNull();
    expect(tipoDaImagem(Buffer.from([]))).toBeNull();
  });
});
