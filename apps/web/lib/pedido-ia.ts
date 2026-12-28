/** Mantém somente a chave de uma tentativa sem resposta. Nunca grava a pergunta. */
type Tentativa = { id: string; inicio: string };
const memoria = new Map<string, Tentativa>();

function recuperar(indice: string): Tentativa | undefined {
  const atual = memoria.get(indice);
  if (atual) return atual;
  try {
    const raw = window.sessionStorage.getItem(indice);
    if (!raw) return;
    const anterior = JSON.parse(raw) as Tentativa;
    if (
      typeof anterior.id === 'string' &&
      /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(anterior.id) &&
      typeof anterior.inicio === 'string' &&
      Number.isFinite(Date.parse(anterior.inicio))
    )
      return anterior;
  } catch {
    // Navegação privada ou armazenamento indisponível.
  }
}

export async function pedidoIa(rota: string, corpo = '', escopo = '') {
  const dados = JSON.stringify([rota, escopo, corpo]);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(dados));
  const indice =
    'lc-pedido-ia:' +
    Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('');
  const registro = recuperar(indice) ?? {
    id: crypto.randomUUID(),
    inicio: new Date().toISOString(),
  };
  memoria.set(indice, registro);
  try {
    window.sessionStorage.setItem(indice, JSON.stringify(registro));
  } catch {
    // A mesma página ainda consegue reutilizar a tentativa.
  }
  function concluir() {
    if (memoria.get(indice)?.id !== registro.id) return;
    memoria.delete(indice);
    try {
      window.sessionStorage.removeItem(indice);
    } catch {
      // A resposta já está disponível na tela.
    }
  }
  const headers: Record<string, string> = { 'Idempotency-Key': registro.id };
  if (corpo) headers['content-type'] = 'application/json';
  if (escopo) headers['x-escopo-analise'] = escopo;
  const resposta = await fetch(rota, {
    method: 'POST',
    headers,
    ...(corpo ? { body: corpo } : {}),
  });
  let aviso: string | undefined;
  if (resposta.status === 409) {
    const erro = (await resposta
      .clone()
      .json()
      .catch(() => ({}))) as { detail?: string; error?: string };
    const motivo = erro.detail ?? erro.error;
    if (motivo === 'operation_in_progress' || motivo === 'reservation_expired') {
      aviso = 'Aguarde alguns instantes e repita o mesmo pedido para consultar o resultado.';
    } else if (
      motivo === 'replay_expired' ||
      motivo === 'idempotency_mismatch' ||
      motivo === 'session_changed'
    ) {
      concluir();
      aviso =
        'Não foi possível recuperar a resposta anterior. Confira a conta antes de iniciar outra operação, que poderá consumir crédito.';
    }
  }
  return { resposta, concluir, inicio: registro.inicio, aviso };
}
