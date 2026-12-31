import { describe, expect, it } from 'vitest';
import { acaoHref, fatosDaAcao, type ItemFila } from './fila-acao-lib';

const item: ItemFila = {
  id: 'oportunidade',
  titulo: 'Edital',
  acao: 'completar_checklist',
  prioridade: 1,
  situacao: null,
  encerramento: '2026-12-30T15:00:00Z',
  datas_divergentes: false,
  prazo_interno: null,
  agenda_urgente: 0,
  checklists_habilitacao: 1,
  obrigatorios_pendentes: 2,
};

describe('próximas ações da carteira', () => {
  it('encaminha à seção real do fluxo existente', () => {
    expect(acaoHref(item)).toBe('/oportunidades/oportunidade#checklists');
    expect(acaoHref({ ...item, acao: 'tratar_agenda' })).toContain('#agenda-oportunidade');
    expect(acaoHref({ ...item, acao: 'decidir_participacao' })).toContain('#etapa');
  });
  it('exibe fatos e distingue ausência e divergência de datas', () => {
    expect(fatosDaAcao(item).join(' ')).toContain('12:00');
    expect(fatosDaAcao(item).join(' ')).toContain('2 item(ns)');
    expect(fatosDaAcao({ ...item, datas_divergentes: true }).join(' ')).not.toContain('12:00');
    expect(fatosDaAcao({ ...item, encerramento: null }).join(' ')).toContain('não informado');
  });
});
