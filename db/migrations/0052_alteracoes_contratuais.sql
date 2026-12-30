-- Histórico documental de aditivos, prorrogações e renovações.
-- Nunca modifica automaticamente o instrumento original ou os registros financeiros.
CREATE TABLE alteracoes_contratuais (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  instrumento_id UUID NOT NULL REFERENCES instrumentos_contratuais(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('aditivo','prorrogacao','renovacao')),
  referencia TEXT NOT NULL CHECK (length(btrim(referencia)) BETWEEN 1 AND 120 AND referencia=btrim(referencia)),
  descricao TEXT NOT NULL CHECK (length(btrim(descricao)) BETWEEN 1 AND 2000),
  status TEXT NOT NULL DEFAULT 'em_analise' CHECK (status IN ('em_analise','formalizado','cancelado')),
  data_prevista DATE,
  data_formalizacao DATE,
  fim_anterior DATE,
  fim_novo DATE,
  valor_anterior_centavos BIGINT CHECK (valor_anterior_centavos BETWEEN 0 AND 999999999999),
  valor_novo_centavos BIGINT CHECK (valor_novo_centavos BETWEEN 0 AND 999999999999),
  motivo_cancelamento TEXT CHECK (length(btrim(motivo_cancelamento)) BETWEEN 1 AND 1000),
  cancelado_em TIMESTAMPTZ,
  versao INTEGER NOT NULL DEFAULT 1 CHECK (versao > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((fim_anterior IS NULL) = (fim_novo IS NULL)),
  CHECK ((valor_anterior_centavos IS NULL) = (valor_novo_centavos IS NULL)),
  CHECK (tipo <> 'prorrogacao' OR (fim_anterior IS NOT NULL AND fim_novo > fim_anterior)),
  CHECK (status <> 'formalizado' OR data_formalizacao IS NOT NULL),
  CHECK (data_formalizacao IS NULL OR data_formalizacao <= timezone('America/Sao_Paulo',updated_at)::date),
  CHECK (status <> 'em_analise' OR data_formalizacao IS NULL),
  CHECK ((status='cancelado') = (motivo_cancelamento IS NOT NULL AND cancelado_em IS NOT NULL)),
  CHECK (status='cancelado' OR (motivo_cancelamento IS NULL AND cancelado_em IS NULL))
);
CREATE UNIQUE INDEX alteracoes_contratuais_referencia_idx
  ON alteracoes_contratuais (instrumento_id, lower(referencia));
CREATE INDEX alteracoes_contratuais_escopo_idx
  ON alteracoes_contratuais (tenant_id,empresa_id,instrumento_id,updated_at DESC,id);
CREATE INDEX alteracoes_contratuais_pai_idx ON alteracoes_contratuais (instrumento_id);

-- Invariantes do histórico inclusive se o Core executar SQL diretamente.
CREATE FUNCTION proteger_historico_alteracoes_contratuais() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
    OR NEW.empresa_id IS DISTINCT FROM OLD.empresa_id OR NEW.instrumento_id IS DISTINCT FROM OLD.instrumento_id
    OR NEW.created_at IS DISTINCT FROM OLD.created_at OR NEW.versao <> OLD.versao + 1
    OR NEW.updated_at < OLD.updated_at THEN
    RAISE EXCEPTION 'Escopo e versão do histórico inválidos' USING ERRCODE='23514';
  END IF;
  IF OLD.status='cancelado' OR (OLD.status='formalizado' AND NEW.status<>'cancelado') THEN
    RAISE EXCEPTION 'Registro documental encerrado não permite edição' USING ERRCODE='23514';
  END IF;
  IF NEW.status='cancelado' AND
    ROW(NEW.tipo,NEW.referencia,NEW.descricao,NEW.data_prevista,NEW.data_formalizacao,
      NEW.fim_anterior,NEW.fim_novo,NEW.valor_anterior_centavos,NEW.valor_novo_centavos)
    IS DISTINCT FROM
    ROW(OLD.tipo,OLD.referencia,OLD.descricao,OLD.data_prevista,OLD.data_formalizacao,
      OLD.fim_anterior,OLD.fim_novo,OLD.valor_anterior_centavos,OLD.valor_novo_centavos) THEN
    RAISE EXCEPTION 'Cancelamento deve preservar os termos registrados' USING ERRCODE='23514';
  END IF;
  NEW.updated_at := now();
  IF NEW.status='cancelado' THEN NEW.cancelado_em := now(); END IF;
  RETURN NEW;
END;
$$;
ALTER FUNCTION proteger_historico_alteracoes_contratuais() OWNER TO licite_owner;
REVOKE ALL ON FUNCTION proteger_historico_alteracoes_contratuais() FROM PUBLIC;
CREATE TRIGGER proteger_historico_alteracoes BEFORE UPDATE ON alteracoes_contratuais
FOR EACH ROW EXECUTE FUNCTION proteger_historico_alteracoes_contratuais();

ALTER TABLE alteracoes_contratuais ENABLE ROW LEVEL SECURITY;
ALTER TABLE alteracoes_contratuais FORCE ROW LEVEL SECURITY;
CREATE POLICY alteracoes_contratuais_leitura ON alteracoes_contratuais FOR SELECT TO licite_core
  USING (tenant_id=app_tenant_id() AND empresa_id=app_empresa_id() AND empresa_acessivel(empresa_id)
    AND EXISTS (SELECT 1 FROM instrumentos_contratuais i WHERE i.id=instrumento_id
      AND i.tenant_id=alteracoes_contratuais.tenant_id AND i.empresa_id=alteracoes_contratuais.empresa_id));
CREATE POLICY alteracoes_contratuais_insercao ON alteracoes_contratuais FOR INSERT TO licite_core
  WITH CHECK (tenant_id=app_tenant_id() AND empresa_id=app_empresa_id() AND empresa_acessivel(empresa_id)
    AND status IN ('em_analise','formalizado')
    AND EXISTS (SELECT 1 FROM instrumentos_contratuais i WHERE i.id=instrumento_id
      AND i.tenant_id=alteracoes_contratuais.tenant_id AND i.empresa_id=alteracoes_contratuais.empresa_id));
CREATE POLICY alteracoes_contratuais_atualizacao ON alteracoes_contratuais FOR UPDATE TO licite_core
  USING (tenant_id=app_tenant_id() AND empresa_id=app_empresa_id() AND empresa_acessivel(empresa_id)
    AND EXISTS (SELECT 1 FROM instrumentos_contratuais i WHERE i.id=instrumento_id
      AND i.tenant_id=alteracoes_contratuais.tenant_id AND i.empresa_id=alteracoes_contratuais.empresa_id))
  WITH CHECK (tenant_id=app_tenant_id() AND empresa_id=app_empresa_id() AND empresa_acessivel(empresa_id)
    AND EXISTS (SELECT 1 FROM instrumentos_contratuais i WHERE i.id=instrumento_id
      AND i.tenant_id=alteracoes_contratuais.tenant_id AND i.empresa_id=alteracoes_contratuais.empresa_id));
ALTER TABLE alteracoes_contratuais OWNER TO licite_owner;
REVOKE ALL ON alteracoes_contratuais FROM PUBLIC,licite_core,licite_ai,licite_ingest,licite_bid,licite_realtime;
GRANT SELECT ON alteracoes_contratuais TO licite_core;
GRANT INSERT (tenant_id,empresa_id,instrumento_id,tipo,referencia,descricao,status,data_prevista,
  data_formalizacao,fim_anterior,fim_novo,valor_anterior_centavos,valor_novo_centavos)
  ON alteracoes_contratuais TO licite_core;
GRANT UPDATE (tipo,referencia,descricao,status,data_prevista,data_formalizacao,fim_anterior,fim_novo,
  valor_anterior_centavos,valor_novo_centavos,motivo_cancelamento,cancelado_em,versao,updated_at)
  ON alteracoes_contratuais TO licite_core;
