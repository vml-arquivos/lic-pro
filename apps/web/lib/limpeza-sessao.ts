/** Remove apenas caches transitórios que podem conter dados de uma conta.
 * Rascunhos explicitamente salvos da Mesa, preferências e recibos de idempotência
 * não são apagados: nenhum dado de negócio do servidor é afetado.
 */
export function limparCachesAoSair(): void {
  try {
    const storage = window.sessionStorage;
    for (let i = storage.length - 1; i >= 0; i -= 1) {
      const key = storage.key(i);
      if (
        key &&
        (key.startsWith('lc:radar:lista:') ||
          key === 'lc:radar:ultima' ||
          key === 'licite:comparar' ||
          key.startsWith('lc:comparar:v2:') ||
          key.startsWith('lc-analise-ia-v'))
      ) {
        storage.removeItem(key);
      }
    }
  } catch {
    // O logout continua funcionando em navegadores que bloqueiam armazenamento.
  }
}
