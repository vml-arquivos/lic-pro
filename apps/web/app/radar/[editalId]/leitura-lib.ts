/** Helpers puros para as referências da leitura e os links dos arquivos publicados. */
export type DocumentoReferenciavel = {
  chave: string;
  nome: string;
  estado: string;
  paginas: number;
};

export type DestinoDaLeitura = { chave: string; pagina: number };

/** Não adivinhe a origem se dois arquivos têm o mesmo nome ou se a página não foi lida. */
export function localizarEvidencia(
  documentos: readonly DocumentoReferenciavel[],
  fato: { documento: string; pagina: number },
): DestinoDaLeitura | null {
  if (!Number.isInteger(fato.pagina) || fato.pagina < 1) return null;
  const correspondentes = documentos.filter((doc) => doc.nome === fato.documento);
  if (correspondentes.length !== 1) return null;
  const doc = correspondentes[0]!;
  return doc.estado === 'lido' && fato.pagina <= doc.paginas
    ? { chave: doc.chave, pagina: fato.pagina }
    : null;
}

/** Aceita somente links web de origem. Não aceita esquemas diferentes de HTTP(S). */
export function enderecoPublicado(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const endereco = new URL(url);
    if (
      !['https:', 'http:'].includes(endereco.protocol) ||
      endereco.username ||
      endereco.password
    ) {
      return null;
    }
    // Mesmo host oficial utilizado pela API de leitura, que tem certificado para www.
    if (endereco.hostname === 'pncp.gov.br') endereco.hostname = 'www.pncp.gov.br';
    return endereco.toString();
  } catch {
    return null;
  }
}
