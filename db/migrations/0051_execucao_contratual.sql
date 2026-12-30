-- Registros manuais de execução: não altera instrumentos, oportunidades ou cobranças.
CREATE TABLE registros_execucao_contratual (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  instrumento_id UUID NOT NULL REFERENCES instrumentos_contratuais(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('entrega', 'medicao', 'recebimento')),
  descricao TEXT NOT NULL CHECK (length(btrim(descricao)) BETWEEN 1 AND 1000),
  referencia TEXT CHECK (length(btrim(referencia)) BETWEEN 1 AND 120 AND referencia = btrim(referencia)),
  status TEXT NOT NULL CHECK (status IN ('previsto', 'realizado', 'cancelado')),
  data_prevista DATE,
  data_realizada DATE,
  valor_centavos BIGINT CHECK (valor_centavos BETWEEN 0 AND 999999999999),
  versao INTEGER NOT NULL DEFAULT 1 CHECK (versao > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((status = 'realizado') = (data_realizada IS NOT NULL)),
  CHECK (tipo <> 'recebimento' OR status <> 'realizado'
    OR (referencia IS NOT NULL AND valor_centavos IS NOT NULL AND valor_centavos > 0))
);

CREATE INDEX registros_execucao_escopo_idx ON registros_execucao_contratual
  (tenant_id, empresa_id, instrumento_id, updated_at DESC, id);
CREATE INDEX registros_execucao_instrumento_idx ON registros_execucao_contratual (instrumento_id);
-- Uma referência declarada não pode duplicar no mesmo tipo e instrumento.
CREATE UNIQUE INDEX registros_execucao_referencia_idx ON registros_execucao_contratual
  (instrumento_id, tipo, lower(referencia)) WHERE referencia IS NOT NULL;

ALTER TABLE registros_execucao_contratual ENABLE ROW LEVEL SECURITY;
ALTER TABLE registros_execucao_contratual FORCE ROW LEVEL SECURITY;

CREATE POLICY registros_execucao_leitura ON registros_execucao_contratual FOR SELECT TO licite_core
  USING (tenant_id = app_tenant_id() AND empresa_id = app_empresa_id()
    AND empresa_acessivel(empresa_id)
    AND EXISTS (SELECT 1 FROM instrumentos_contratuais i WHERE i.id = instrumento_id
      AND i.tenant_id = registros_execucao_contratual.tenant_id
      AND i.empresa_id = registros_execucao_contratual.empresa_id));
CREATE POLICY registros_execucao_insercao ON registros_execucao_contratual FOR INSERT TO licite_core
  WITH CHECK (tenant_id = app_tenant_id() AND empresa_id = app_empresa_id()
    AND empresa_acessivel(empresa_id)
    AND EXISTS (SELECT 1 FROM instrumentos_contratuais i WHERE i.id = instrumento_id
      AND i.tenant_id = registros_execucao_contratual.tenant_id
      AND i.empresa_id = registros_execucao_contratual.empresa_id));
CREATE POLICY registros_execucao_atualizacao ON registros_execucao_contratual FOR UPDATE TO licite_core
  USING (tenant_id = app_tenant_id() AND empresa_id = app_empresa_id()
    AND empresa_acessivel(empresa_id)
    AND EXISTS (SELECT 1 FROM instrumentos_contratuais i WHERE i.id = instrumento_id
      AND i.tenant_id = registros_execucao_contratual.tenant_id
      AND i.empresa_id = registros_execucao_contratual.empresa_id))
  WITH CHECK (tenant_id = app_tenant_id() AND empresa_id = app_empresa_id()
    AND empresa_acessivel(empresa_id)
    AND EXISTS (SELECT 1 FROM instrumentos_contratuais i WHERE i.id = instrumento_id
      AND i.tenant_id = registros_execucao_contratual.tenant_id
      AND i.empresa_id = registros_execucao_contratual.empresa_id));

ALTER TABLE registros_execucao_contratual OWNER TO licite_owner;
REVOKE ALL ON registros_execucao_contratual FROM PUBLIC, licite_core, licite_ai, licite_ingest, licite_bid, licite_realtime;
GRANT SELECT, INSERT ON registros_execucao_contratual TO licite_core;
GRANT UPDATE (tipo, descricao, referencia, status, data_prevista, data_realizada, valor_centavos, versao, updated_at)
  ON registros_execucao_contratual TO licite_core;
