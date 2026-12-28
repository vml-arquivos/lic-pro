import { describe, expect, it } from 'vitest';
import { vazioDoMercado } from './mercado-lib';

describe('cobertura de concorrência', () => {
  it('não interpreta indisponibilidade como ausência de concorrência', () => {
    expect(vazioDoMercado('fonte_indisponivel', 'fornecedores')).toContain(
      'Não é possível concluir',
    );
    expect(vazioDoMercado('parcial', 'fornecedores')).toContain('parte consultada');
    expect(vazioDoMercado('sem_registro', 'fornecedores')).toContain('na consulta');
    expect(vazioDoMercado('carregando', 'fornecedores')).toContain('Buscando');
  });
});
