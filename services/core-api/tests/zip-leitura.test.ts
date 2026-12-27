import { crc32, deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { pdfsDoZip } from '../src/zip-leitura.js';
import { lerDocumentos } from '../src/leitura-edital.js';

/** Constrói um ZIP simples de teste sem baixar arquivos ou usar disco. */
function zip(
  entries: Array<{ nome: string; texto: string; invalido?: boolean; tamanho?: number }>,
) {
  const locais: Buffer[] = [];
  const centrais: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const nome = Buffer.from(entry.nome);
    const bytes = Buffer.from(entry.texto);
    const packed = deflateRawSync(bytes);
    const crc = entry.invalido ? 0 : crc32(bytes);
    const size = entry.tamanho ?? bytes.length;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(nome.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(packed.length, 20);
    central.writeUInt32LE(size, 24);
    central.writeUInt16LE(nome.length, 28);
    central.writeUInt32LE(offset, 42);
    locais.push(local, nome, packed);
    centrais.push(central, nome);
    offset += local.length + nome.length + packed.length;
  }
  const dir = Buffer.concat(centrais);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50);
  fim.writeUInt16LE(entries.length, 8);
  fim.writeUInt16LE(entries.length, 10);
  fim.writeUInt32LE(dir.length, 12);
  fim.writeUInt32LE(offset, 16);
  return Buffer.concat([...locais, dir, fim]);
}

describe('ZIP de edital, limites e rastreabilidade', () => {
  const url = 'https://www.pncp.gov.br/pncp-api/v1/orgaos/1/compras/2026/1/arquivos/1';
  it('lê PDFs de um ZIP com identidade de cada documento e sem alegar cobertura total', async () => {
    const arquivo = zip([
      { nome: 'edital.pdf', texto: '%PDF-edital' },
      { nome: 'planilha.xlsx', texto: 'dados' },
    ]);
    const resultado = await lerDocumentos([{ tipo: 'Edital', nome: 'anexos.zip', url }], {
      fetchImpl: async () => new Response(new Uint8Array(arquivo)),
      lerPdf: async () => ['Será exigida garantia contratual de 5% do valor do contrato.'],
    });
    expect(resultado.documentos).toMatchObject([
      { nome: 'anexos.zip / edital.pdf', estado: 'lido' },
      { nome: 'anexos.zip', estado: 'formato' },
    ]);
    expect(resultado.completa).toBe(false);
    expect(resultado.falha_transitoria).toBe(false);
    expect(resultado.fatos.find((f) => f.id === 'garantia-contratual')).toMatchObject({
      documento: 'anexos.zip / edital.pdf',
      pagina: 1,
    });
    expect(resultado.textos.get(resultado.documentos[0]!.chave)).toHaveLength(1);
  });

  it('rejeita caminhos inseguros, CRC inválido, arquivos gigantes e formatos não suportados', () => {
    const resultado = pdfsDoZip(
      zip([
        { nome: 'ok.pdf', texto: '%PDF-ok' },
        { nome: '../fora.pdf', texto: '%PDF-ruim' },
        { nome: 'crc.pdf', texto: '%PDF-ruim', invalido: true },
        { nome: 'gigante.pdf', texto: '%PDF-ruim', tamanho: 20 * 1024 * 1024 },
        { nome: 'arquivo.exe', texto: '%PDF-ruim' },
      ]),
    );
    expect(resultado.pdfs.map((d) => d.nome)).toEqual(['ok.pdf']);
    expect(resultado.omitidos).toBe(4);
    expect(() => pdfsDoZip(Buffer.from('PK\u0003\u0004zip'))).toThrow('zip_invalido');
  });

  it('não segue redirecionamento para destino que não é PNCP', async () => {
    const chamadas: string[] = [];
    const resultado = await lerDocumentos([{ tipo: 'Edital', nome: 'e.pdf', url }], {
      fetchImpl: async (entrada) => {
        chamadas.push(String(entrada));
        return new Response(null, {
          status: 302,
          headers: { location: 'https://externo.example/arquivo' },
        });
      },
    });
    expect(chamadas).toEqual([url]);
    expect(resultado.documentos[0]!.estado).toBe('falhou');
  });
});
