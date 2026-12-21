import { INICIO_PADRAO, type ConteudoInicio, type DestaquePublico } from './inicio-padrao';

/**
 * Conteúdo editável do site, lido do core-api (gestor do site no Painel admin).
 * Qualquer falha (API fora do ar, banco sem a migration) devolve o texto padrão: o site nunca
 * quebra nem fica em branco por causa do conteúdo.
 */

export type PlanoPublico = {
  slug: string;
  nome: string;
  descricao: string;
  tipo: 'assinatura' | 'curso';
  preco_centavos: number;
  ciclo: 'mensal' | 'anual' | 'unico';
  beneficios: string[];
  trial_dias: number;
};

function baseDaApi(): string | null {
  return process.env.CORE_API_INTERNAL_URL?.replace(/\/$/, '') || null;
}

export async function lerDaApi<T>(caminho: string): Promise<T | null> {
  const base = baseDaApi();
  if (!base) return null;
  try {
    const resposta = await fetch(`${base}${caminho}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(4000),
    });
    if (!resposta.ok) return null;
    return (await resposta.json()) as T;
  } catch {
    return null;
  }
}

const objeto = (valor: unknown): Record<string, unknown> =>
  valor && typeof valor === 'object' && !Array.isArray(valor)
    ? (valor as Record<string, unknown>)
    : {};

/** Junta seção por seção com o padrão (protege contra uma API de outra versão). */
export function completarInicio(bruto: unknown): ConteudoInicio {
  const r = objeto(bruto);
  const saida: Record<string, unknown> = {};
  for (const chave of Object.keys(INICIO_PADRAO) as (keyof ConteudoInicio)[]) {
    saida[chave] = { ...INICIO_PADRAO[chave], ...objeto(r[chave]) };
  }
  return saida as ConteudoInicio;
}

export async function carregarInicio(): Promise<{
  conteudo: ConteudoInicio;
  destaques: DestaquePublico[];
}> {
  const dados = await lerDaApi<{ conteudo?: unknown; destaques?: DestaquePublico[] }>(
    '/public/site/inicio',
  );
  return {
    conteudo: completarInicio(dados?.conteudo),
    destaques: Array.isArray(dados?.destaques) ? dados.destaques : [],
  };
}

export async function carregarPlanos(): Promise<PlanoPublico[]> {
  const dados = await lerDaApi<{ planos?: PlanoPublico[] }>('/public/planos');
  return (dados?.planos ?? []).filter((plano) => plano.tipo === 'assinatura');
}

/** Endereço público de uma foto do site (servida pelo próprio site, em /midia/<id>). */
export function urlDaFoto(id: string): string {
  return `/midia/${encodeURIComponent(id)}`;
}

export const brl = (centavos: number) =>
  (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Valor em reais vindo do banco ("5414711.40") ou número. */
export function reais(valor: string | number | null): string | null {
  if (valor === null) return null;
  const n = typeof valor === 'number' ? valor : Number(valor);
  return Number.isFinite(n) && n > 0
    ? n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
    : null;
}

export function dataHoraBr(iso: string | null): string | null {
  if (!iso) return null;
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return null;
  return data.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
