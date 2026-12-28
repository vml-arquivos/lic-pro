import { describe, expect, it } from 'vitest';
import type { FatoDoEdital } from '@licitecomigo/shared';
import { itensDeConferencia, versaoDaConferencia } from '../src/checklist-evidencias.js';

const fato: FatoDoEdital = {
  id: 'amostra',
  grupo: 'garantia',
  rotulo: 'Amostra',
  valor: 'Exigida, em até 5 dias úteis',
  documento: 'Termo de referência',
  pagina: 4,
  trecho: 'A amostra poderá ser solicitada no prazo de cinco dias úteis.',
};
describe('checklist de conferência por evidências', () => {
  it('deduplica evidências, preserva fonte e indica revisão manual', () => {
    const items = itensDeConferencia([fato, fato, { ...fato, pagina: 0 }, { ...fato, trecho: '' }]);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      titulo: 'Conferir: Amostra',
      pagina: 4,
      documento: fato.documento,
      trecho: fato.trecho,
    });
    expect(items[0]?.descricao).toContain('p. 4');
    expect(items[0]?.descricao).toContain('retificações');
  });
  it('altera a versão ao mudar o trecho ou a cobertura', () => {
    const items = itensDeConferencia([fato]);
    expect(versaoDaConferencia(items, true)).not.toBe(versaoDaConferencia(items, false));
    expect(versaoDaConferencia(items, true)).not.toBe(
      versaoDaConferencia(itensDeConferencia([{ ...fato, pagina: 5 }]), true),
    );
  });
});
