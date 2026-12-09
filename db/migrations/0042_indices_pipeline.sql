-- Deixa mais rápidas as telas de pipeline, detalhe da oportunidade e agenda. Só índices:
-- não muda dado, tabela, permissão nem comportamento. Pode rodar mais de uma vez.
CREATE INDEX IF NOT EXISTS checklists_oportunidade_idx ON checklists (oportunidade_id, created_at);
CREATE INDEX IF NOT EXISTS checklist_itens_checklist_idx ON checklist_itens (checklist_id, ordem);
CREATE INDEX IF NOT EXISTS prazos_agenda_oportunidade_idx
  ON prazos_agenda (oportunidade_id, status, vence_em);
CREATE INDEX IF NOT EXISTS tarefas_oportunidade_idx ON tarefas (oportunidade_id, status);
CREATE INDEX IF NOT EXISTS tarefas_agenda_idx ON tarefas (tenant_id, status, vence_em);
CREATE INDEX IF NOT EXISTS oportunidades_edital_idx ON oportunidades_salvas (edital_id);
