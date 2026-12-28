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

/** Distingue mudança de conta de indisponibilidade temporária da conferência. */
export async function conferirEscopo(escopo: string): Promise<'ok' | 'mudou' | 'indisponivel'> {
  try {
    const response = await fetch('/api/ana/escopo', { cache: 'no-store' });
    if (response.status === 401 || response.status === 403) return 'mudou';
    if (!response.ok) return 'indisponivel';
    const data = (await response.json()) as { escopo?: string };
    return typeof data.escopo !== 'string'
      ? 'indisponivel'
      : data.escopo === escopo
        ? 'ok'
        : 'mudou';
  } catch {
    return 'indisponivel';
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
  let resposta = await fetch(rota, {
    method: 'POST',
    headers,
    ...(corpo ? { body: corpo } : {}),
  });
  let aviso: string | undefined;
  if (resposta.ok && escopo) {
    const conferida = await conferirEscopo(escopo);
    if (conferida !== 'ok') {
      // A operação pode ter sido confirmada no servidor. Não exponha o corpo à aba antiga.
      // Mantenha a chave em uma indisponibilidade para que uma repetição não cobre de novo.
      void resposta.body?.cancel().catch(() => undefined);
      resposta = Response.json(
        { error: conferida === 'mudou' ? 'session_changed' : 'session_unavailable' },
        { status: conferida === 'mudou' ? 409 : 503 },
      );
      if (conferida === 'indisponivel') {
        aviso =
          'Não conseguimos confirmar a sessão. Repita o mesmo pedido para recuperar a resposta.';
      }
    }
  }
  if (resposta.status === 429 || resposta.status === 403) {
    const erro = (await resposta
      .clone()
      .json()
      .catch(() => ({}))) as { detail?: string };
    if (erro.detail === 'plan_ai_unavailable') {
      aviso = 'Sua assinatura não permite novas operações da Hexa. Consulte Assinatura e uso.';
    } else if (erro.detail === 'tenant_rate_limit' || erro.detail === 'user_rate_limit') {
      aviso = 'Muitas solicitações em pouco tempo. Aguarde um minuto e repita o pedido.';
    } else if (
      erro.detail === 'monthly_call_quota_exceeded' ||
      erro.detail === 'monthly_token_quota_exceeded'
    ) {
      aviso = 'O limite mensal de uso da Hexa foi atingido. Consulte Assinatura e uso.';
    }
  }
  if (resposta.status === 409) {
    const erro = (await resposta
      .clone()
      .json()
      .catch(() => ({}))) as { detail?: string; error?: string };
    const motivo = erro.detail ?? erro.error;
    if (motivo === 'operation_in_progress' || motivo === 'reservation_expired') {
      aviso = 'Aguarde alguns instantes e repita o mesmo pedido para consultar o resultado.';
    } else if (motivo === 'session_changed') {
      aviso = 'A sessão desta aba mudou. Recarregue a página antes de usar a Hexa.';
    } else if (motivo === 'replay_expired' || motivo === 'idempotency_mismatch') {
      concluir();
      aviso =
        'Não foi possível recuperar a resposta anterior. Confira a conta antes de iniciar outra operação, que poderá consumir crédito.';
    }
  }
  return { resposta, concluir, inicio: registro.inicio, aviso };
}
