import { cookies } from 'next/headers';
import { escopoAnalise } from './escopo-analise';
import { getSession, type Session } from './session';

export function escopoDaSessao(session: Session | null) {
  return escopoAnalise(session, cookies().get('lc_access_token')?.value);
}

/** Evita associar uma resposta da conta atual a uma aba aberta com outra conta. */
export async function mudouSessao(request: Request): Promise<boolean> {
  const esperado = request.headers.get('x-escopo-analise');
  if (esperado === null) return false; // Compatibilidade com clientes anteriores.
  if (!esperado || request.headers.has('authorization')) return true;
  return esperado !== escopoDaSessao(await getSession());
}
