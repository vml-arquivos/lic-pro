import { pedidoIa } from '../../../lib/pedido-ia';

export type Guardada = { texto: string; gerada_em: string; iniciada_em: string };

export function chaveAnalise(escopo: string, editalId: string): string {
  if (!escopo || !editalId) throw new Error('Sessão ou edital ausente.');
  return 'lc-analise-ia-v4:' + JSON.stringify([escopo, editalId]);
}

export function lerGuardada(escopo: string, editalId: string): Guardada | null {
  try {
    const chave = chaveAnalise(escopo, editalId);
    const bruto = window.sessionStorage.getItem(chave);
    if (!bruto) return null;
    const dados = JSON.parse(bruto) as Partial<Guardada> & { chave?: string };
    if (
      dados.chave !== chave ||
      typeof dados.texto !== 'string' ||
      !dados.texto.trim() ||
      typeof dados.iniciada_em !== 'string' ||
      typeof dados.gerada_em !== 'string' ||
      !(Date.parse(dados.iniciada_em) <= Date.parse(dados.gerada_em))
    ) {
      return null;
    }
    return { texto: dados.texto, iniciada_em: dados.iniciada_em, gerada_em: dados.gerada_em };
  } catch {
    return null;
  }
}

type Resultado =
  { ok: true; analise: Guardada } | { ok: false; status: number; aviso?: string | undefined };
const pendentes = new Map<string, Promise<Resultado>>();

export function solicitarAnalise(escopo: string, editalId: string): Promise<Resultado> {
  const chave = chaveAnalise(escopo, editalId);
  const pendente = pendentes.get(chave);
  if (pendente) return pendente;
  const pedido = gerar(escopo, editalId, chave).finally(() => pendentes.delete(chave));
  pendentes.set(chave, pedido);
  return pedido;
}

async function gerar(escopo: string, editalId: string, chave: string): Promise<Resultado> {
  const {
    resposta,
    inicio: iniciada_em,
    concluir,
    aviso,
  } = await pedidoIa('/api/ana/analise-edital', JSON.stringify({ edital_id: editalId }), escopo);
  if (!resposta.ok) return { ok: false, status: resposta.status, aviso };
  const { texto } = (await resposta.json()) as { texto?: unknown };
  if (typeof texto !== 'string' || !texto.trim()) return { ok: false, status: 502 };
  const analise = { texto, iniciada_em, gerada_em: new Date().toISOString() };
  try {
    window.sessionStorage.setItem(chave, JSON.stringify({ chave, ...analise }));
  } catch {
    // Sem espaço ou armazenamento bloqueado, só exibir na tela atual.
  }
  concluir();
  return { ok: true, analise };
}
