-- Cadastro manual de contratos e atas, separado do resultado da licitação.
-- Não altera ou preenche registros legados. Remover uma oportunidade preserva o instrumento.
CREATE TABLE instrumentos_contratuais (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  oportunidade_id UUID REFERENCES oportunidades_salvas(id) ON DELETE SET NULL,
  edital_titulo TEXT NOT NULL,
  orgao TEXT,
  tipo TEXT NOT NULL CHECK (tipo IN ('contrato', 'ata')),
  numero TEXT NOT NULL CHECK (length(btrim(numero)) BETWEEN 1 AND 120 AND numero = btrim(numero)),
  objeto TEXT NOT NULL CHECK (length(btrim(objeto)) BETWEEN 1 AND 1000),
  status TEXT NOT NULL DEFAULT 'formalizacao' CHECK (status IN ('formalizacao', 'vigente', 'encerrado', 'cancelado')),
  inicio DATE,
  fim DATE,
  valor_centavos BIGINT CHECK (valor_centavos BETWEEN 0 AND 999999999999),
  observacoes TEXT CHECK (length(observacoes) <= 4000),
  versao INTEGER NOT NULL DEFAULT 1 CHECK (versao > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (inicio IS NULL OR fim IS NULL OR fim >= inicio)
);

CREATE UNIQUE INDEX instrumentos_contratuais_referencia_idx
  ON instrumentos_contratuais (tenant_id, empresa_id, oportunidade_id, tipo, lower(numero));
CREATE INDEX instrumentos_contratuais_escopo_idx
  ON instrumentos_contratuais (tenant_id, empresa_id, updated_at DESC, id);
CREATE INDEX instrumentos_contratuais_oportunidade_idx ON instrumentos_contratuais (oportunidade_id);

ALTER TABLE instrumentos_contratuais ENABLE ROW LEVEL SECURITY;
ALTER TABLE instrumentos_contratuais FORCE ROW LEVEL SECURITY;

-- Uma empresa explicitamente identificada na sessão, inclusive para admin do tenant.
CREATE POLICY instrumentos_contratuais_leitura ON instrumentos_contratuais FOR SELECT TO licite_core
  USING (tenant_id = app_tenant_id() AND empresa_id = app_empresa_id()
         AND empresa_acessivel(empresa_id));
CREATE POLICY instrumentos_contratuais_insercao ON instrumentos_contratuais FOR INSERT TO licite_core
  WITH CHECK (tenant_id = app_tenant_id() AND empresa_id = app_empresa_id()
    AND empresa_acessivel(empresa_id)
    AND EXISTS (SELECT 1 FROM oportunidades_salvas o
      WHERE o.id = oportunidade_id AND o.tenant_id = instrumentos_contratuais.tenant_id
        AND o.empresa_id = instrumentos_contratuais.empresa_id AND o.status = 'ganha')
    AND EXISTS (SELECT 1 FROM empresas e
      WHERE e.id = instrumentos_contratuais.empresa_id AND e.tenant_id = instrumentos_contratuais.tenant_id));
CREATE POLICY instrumentos_contratuais_atualizacao ON instrumentos_contratuais FOR UPDATE TO licite_core
  USING (tenant_id = app_tenant_id() AND empresa_id = app_empresa_id()
         AND empresa_acessivel(empresa_id))
  WITH CHECK (tenant_id = app_tenant_id() AND empresa_id = app_empresa_id()
    AND empresa_acessivel(empresa_id)
    AND (oportunidade_id IS NULL OR EXISTS (SELECT 1 FROM oportunidades_salvas o
      WHERE o.id = oportunidade_id AND o.tenant_id = instrumentos_contratuais.tenant_id
        AND o.empresa_id = instrumentos_contratuais.empresa_id)));

ALTER TABLE instrumentos_contratuais OWNER TO licite_owner;
REVOKE ALL ON instrumentos_contratuais FROM PUBLIC, licite_core, licite_ai, licite_ingest, licite_bid, licite_realtime;
GRANT SELECT, INSERT ON instrumentos_contratuais TO licite_core;
-- Escopo, origem e data de criação são imutáveis para o serviço.
GRANT UPDATE (tipo, numero, objeto, status, inicio, fim, valor_centavos, observacoes, versao, updated_at)
  ON instrumentos_contratuais TO licite_core;
