import { describe, expect, it } from 'vitest';
import {
  textoCadastro,
  textoPrazo,
  type LinhaProntidao,
  type PrazoProntidao,
} from './prontidao-lib';

const prazo: PrazoProntidao = {
  estado: 'divergente',
  encerramento: '2027-01-05T13:00:00Z',
  alternativa: '2027-01-06T16:00:00Z',
  dia: null,
};
const linha: LinhaProntidao = {
  id: 'x',
  titulo: 'FGTS',
  obrigatorio: true,
  concluido: true,
  situacao: 'sem_validade',
  candidatos: 2,
  cadastros_vencidos: 1,
  documento: { nome: 'Certidão', valido_ate: null },
};
describe('prontidão: apresentação conservadora', () => {
  it('mostra ambas as datas divergentes no fuso de Brasília sem escolher uma', () => {
    expect(textoPrazo(prazo)).toContain('05/01/2027');
    expect(textoPrazo(prazo)).toContain('06/01/2027');
    expect(textoPrazo(prazo)).toContain('não foi escolhida');
    expect(textoPrazo({ ...prazo, estado: 'sem_data' })).toContain('Não há data');
  });
  it('distingue ausência de data, vencimentos conhecidos e marcação do checklist', () => {
    const texto = textoCadastro(linha);
    expect(texto).toContain('sem validade informada');
    expect(texto).toContain('1 com data ultrapassada');
    expect(texto).toContain('não confirma');
    expect(
      textoCadastro({ ...linha, documento: { nome: 'D', valido_ate: '2027-01-05' } }),
    ).toContain('05/01/2027');
  });
});
