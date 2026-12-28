/** Não confirma atualidade; só detecta que há uma versão registrada após o início da análise. */
export function dadosPosteriores(
  referencia: string,
  datas: readonly (string | null | undefined)[],
): boolean {
  const momento = Date.parse(referencia);
  return (
    Number.isFinite(momento) && datas.some((data) => Boolean(data && Date.parse(data) > momento))
  );
}

export function chaveAnalise(usuario: string, editalId: string): string {
  return `lc-analise-ia-v3:${encodeURIComponent(usuario)}:${encodeURIComponent(editalId)}`;
}
