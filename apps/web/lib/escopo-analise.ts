import { createHmac } from 'node:crypto';

type Conta = {
  id: string;
  tenant_id?: string;
  empresa_id?: string | null;
  area: string;
  papel: string;
};

/** Identificador de cache, nunca uma autorização. Uma nova sessão muda o escopo. */
export function escopoAnalise(conta: Conta | null, token?: string): string | null {
  if (!token || !conta?.tenant_id || !conta.id || conta.empresa_id === undefined) return null;
  const { tenant_id, empresa_id, id, area, papel } = conta;
  return createHmac('sha256', token)
    .update(JSON.stringify(['analise-v4', tenant_id, empresa_id, id, area, papel]))
    .digest('hex');
}
