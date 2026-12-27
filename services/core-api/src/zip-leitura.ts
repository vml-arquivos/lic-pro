import { crc32, inflateRawSync } from 'node:zlib';

/**
 * Lê somente PDFs de ZIPs simples (stored/deflate), em memória, sem criar arquivos.
 * Limita quantidade de entradas, tamanho comprimido/descomprimido e expansão total.
 * ZIP64, volumes divididos, criptografia, nomes inseguros e outros formatos não são lidos.
 */
const MAX_ENTRADAS = 200;
const MAX_PDFS = 5;
const MAX_PDF_BYTES = 15 * 1024 * 1024;
const MAX_TOTAL_BYTES = 30 * 1024 * 1024;

export type PdfNoZip = { nome: string; indice: number; bytes: Uint8Array };
export type LeituraZip = { pdfs: PdfNoZip[]; omitidos: number };

export const ehZip = (bytes: Uint8Array): boolean =>
  bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4;

export function pdfsDoZip(bytes: Uint8Array): LeituraZip {
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const invalido = () => new Error('zip_invalido');
  // Localiza o registro de fim do diretório central, respeitando o comentário ZIP.
  let fim = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65_557); i--) {
    if (b.readUInt32LE(i) === 0x06054b50 && i + 22 + b.readUInt16LE(i + 20) === b.length) {
      fim = i;
      break;
    }
  }
  if (fim < 0 || b.readUInt16LE(fim + 4) !== 0 || b.readUInt16LE(fim + 6) !== 0) throw invalido();
  const total = b.readUInt16LE(fim + 10);
  const size = b.readUInt32LE(fim + 12);
  let pos = b.readUInt32LE(fim + 16);
  const dirEnd = pos + size;
  if (total > MAX_ENTRADAS || total !== b.readUInt16LE(fim + 8) || dirEnd !== fim) throw invalido();
  const pdfs: PdfNoZip[] = [];
  let omitidos = 0;
  let expandidos = 0;
  const dirStart = pos;
  for (let indice = 0; indice < total; indice++) {
    if (pos + 46 > dirEnd || b.readUInt32LE(pos) !== 0x02014b50) throw invalido();
    const flag = b.readUInt16LE(pos + 8);
    const metodo = b.readUInt16LE(pos + 10);
    const crc = b.readUInt32LE(pos + 16);
    const comprimido = b.readUInt32LE(pos + 20);
    const tamanho = b.readUInt32LE(pos + 24);
    const n = b.readUInt16LE(pos + 28);
    const extra = b.readUInt16LE(pos + 30);
    const comentario = b.readUInt16LE(pos + 32);
    const disco = b.readUInt16LE(pos + 34);
    const local = b.readUInt32LE(pos + 42);
    if (pos + 46 + n + extra + comentario > dirEnd) throw invalido();
    const nome = b.toString('utf8', pos + 46, pos + 46 + n).replace(/\\/g, '/');
    pos += 46 + n + extra + comentario;
    if (nome.endsWith('/')) continue;
    if (
      !/\.pdf$/i.test(nome) ||
      nome.startsWith('/') ||
      /^[a-z]:/i.test(nome) ||
      nome.split('/').some((parte) => parte === '..') ||
      Array.from(nome).some((caractere) => caractere.charCodeAt(0) < 32) ||
      disco !== 0 ||
      flag & 1 ||
      ![0, 8].includes(metodo) ||
      !tamanho ||
      tamanho > MAX_PDF_BYTES ||
      expandidos + tamanho > MAX_TOTAL_BYTES ||
      pdfs.length >= MAX_PDFS ||
      local + 30 > dirStart
    ) {
      omitidos++;
      continue;
    }
    if (
      b.readUInt32LE(local) !== 0x04034b50 ||
      b.readUInt16LE(local + 8) !== metodo ||
      b.readUInt16LE(local + 6) !== flag
    ) {
      omitidos++;
      continue;
    }
    const inicio = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
    if (inicio + comprimido > dirStart || !comprimido || (metodo === 0 && comprimido !== tamanho)) {
      omitidos++;
      continue;
    }
    // Conta também tentativas inválidas: não permitir muitas expansões dispendiosas.
    expandidos += tamanho;
    try {
      const fatia = b.subarray(inicio, inicio + comprimido);
      const pdf = metodo === 0 ? fatia : inflateRawSync(fatia, { maxOutputLength: tamanho });
      if (
        pdf.length !== tamanho ||
        crc32(pdf) !== crc ||
        pdf.subarray(0, 4).toString() !== '%PDF'
      ) {
        omitidos++;
        continue;
      }
      pdfs.push({ nome: nome.slice(-200), indice, bytes: pdf });
    } catch {
      omitidos++;
    }
  }
  if (pos !== dirEnd) throw invalido();
  return { pdfs, omitidos };
}
