'use client';

import { useEffect, useState } from 'react';

type Status = {
  habilitado: boolean;
  expiracao_minutos: number;
  api_url: string | null;
};

export function McpIntegracao() {
  const [status, setStatus] = useState<Status | null>(null);
  const [consent, setConsent] = useState(false);
  const [credential, setCredential] = useState<{ token: string; expira_em: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/core/integracoes/mcp/status', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        setStatus(await response.json());
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('Não foi possível consultar a integração MCP.');
      });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!credential) return;
    const timer = window.setTimeout(
      () => {
        setCredential(null);
        setMessage('Credencial expirada. Gere uma nova se necessário.');
      },
      Math.max(0, Date.parse(credential.expira_em) - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [credential]);
  async function execute(action: 'token' | 'revogar') {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const response = await fetch('/api/core/integracoes/mcp/' + action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action === 'token' ? { consentimento: true } : {}),
        cache: 'no-store',
      });
      if (!response.ok) throw new Error();
      if (action === 'token') {
        setCredential(await response.json());
        setMessage('Credencial emitida. A anterior deixa de funcionar.');
      } else {
        setCredential(null);
        setMessage('Conexão revogada.');
      }
      setConsent(false);
    } catch {
      setError('Não foi possível concluir a operação MCP. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="account-card">
      <div className="account-card-heading">
        <h2>Integração MCP</h2>
        <span className="account-readonly">Somente leitura</span>
      </div>
      <p className="form-hint">
        Conecte aplicativos compatíveis com MCP à carteira, estratégia e prioridades da empresa
        ativa.
      </p>
      {!status && !error ? <p role="status">Verificando disponibilidade…</p> : null}
      {status && !status.habilitado ? <p>Aguardando habilitação administrativa.</p> : null}
      {status?.habilitado ? (
        <div className="account-form">
          <p>Conector local STDIO. A credencial expira em {status.expiracao_minutos} minutos.</p>
          {status.api_url ? (
            <p>
              Origem da API: <code>{status.api_url}</code>
            </p>
          ) : null}
          <label>
            <span>
              <input
                type="checkbox"
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
                disabled={busy}
              />
              Autorizo consultas aos dados da empresa ativa em um aplicativo sob meu controle.
            </span>
          </label>
          <button
            type="button"
            className="button-primary"
            disabled={!consent || busy}
            onClick={() => void execute('token')}
          >
            Gerar credencial temporária
          </button>
          {credential ? (
            <>
              <input
                aria-label="Credencial MCP"
                type="password"
                value={credential.token}
                readOnly
                autoComplete="off"
              />
              <button
                type="button"
                className="button-primary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(credential.token);
                    setMessage(
                      'Credencial copiada. Não compartilhe com pessoas ou aplicativos não autorizados.',
                    );
                  } catch {
                    setError('Não foi possível copiar a credencial.');
                  }
                }}
              >
                Copiar credencial
              </button>
            </>
          ) : null}
          <button
            type="button"
            className="button-secondary"
            disabled={busy}
            onClick={() => void execute('revogar')}
          >
            Revogar conexão existente
          </button>
        </div>
      ) : null}
      {message ? (
        <p className="success-message" role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="error-message" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
