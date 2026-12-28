import { createHash } from 'node:crypto';
import { GRUPOS_FATO, type FatoDoEdital } from '@licitecomigo/shared';

export const TITULO_CONFERENCIA = 'Conferência do edital — evidências';
export type ItemConferencia = {
  chave: string;
  titulo: string;
  descricao: string;
  grupo: string;
  documento: string;
  pagina: number;
  trecho: string;
};

/** Não classifica requisitos como juridicamente obrigatórios: todos são pontos de conferência. */
export function itensDeConferencia(fatos: readonly FatoDoEdital[]): ItemConferencia[] {
  const vistos = new Set<string>();
  return fatos
    .filter((fato) => fato.pagina > 0 && fato.trecho.trim() && fato.documento.trim())
    .sort(
      (a, b) => GRUPOS_FATO[a.grupo].ordem - GRUPOS_FATO[b.grupo].ordem || a.id.localeCompare(b.id),
    )
    .flatMap((fato) => {
      const chave = createHash('sha256')
        .update(JSON.stringify([fato.id, fato.valor, fato.documento, fato.pagina, fato.trecho]))
        .digest('hex')
        .slice(0, 20);
      if (vistos.has(chave)) return [];
      vistos.add(chave);
      return [
        {
          chave,
          titulo: `Conferir: ${fato.rotulo}`.slice(0, 200),
          descricao: `${fato.valor} — ${fato.documento}, p. ${fato.pagina}. Trecho: “${fato.trecho}” Confira o documento integral e eventuais retificações.`,
          grupo: GRUPOS_FATO[fato.grupo].titulo,
          documento: fato.documento,
          pagina: fato.pagina,
          trecho: fato.trecho,
        },
      ];
    })
    .slice(0, 60);
}

export function versaoDaConferencia(itens: readonly ItemConferencia[], completa: boolean): string {
  return createHash('sha256')
    .update(JSON.stringify([completa, itens.map((item) => item.chave)]))
    .digest('hex');
}
