-- Perfil da empresa (questionário), esteira de clientes (CRM da equipe) e e-mails do ciclo do
-- cliente (teste grátis). Só acrescenta tabelas e funções; nada existente muda. Pode rodar de novo.

-- 1. Perfil da empresa: respostas do questionário e a leitura calculada (maturidade e plano).
CREATE TABLE IF NOT EXISTS empresa_perfil (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  usuario_id UUID,
  respostas JSONB NOT NULL DEFAULT '{}'::jsonb,
  maturidade TEXT NOT NULL DEFAULT 'iniciante'
    CHECK (maturidade IN ('iniciante', 'intermediario', 'avancado')),
  pontuacao INTEGER NOT NULL DEFAULT 0 CHECK (pontuacao BETWEEN 0 AND 100),
  plano_sugerido TEXT,
  recomendacoes JSONB NOT NULL DEFAULT '[]'::jsonb,
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE empresa_perfil OWNER TO licite_owner;
ALTER TABLE empresa_perfil ENABLE ROW LEVEL SECURITY;
ALTER TABLE empresa_perfil FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS empresa_perfil_acesso ON empresa_perfil;
CREATE POLICY empresa_perfil_acesso ON empresa_perfil
  USING (tenant_id = app_tenant_id() OR app_is_platform_session())
  WITH CHECK (tenant_id = app_tenant_id());
GRANT SELECT, INSERT, UPDATE ON empresa_perfil TO licite_core;

-- 2. Esteira de clientes (CRM): dados que a equipe controla sobre cada empresa cliente.
--    A etapa automática (teste, ativo, em risco…) é calculada na consulta; aqui fica só o que a
--    equipe decide: responsável, próxima ação e uma etapa manual opcional.
CREATE TABLE IF NOT EXISTS crm_clientes (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  responsavel_id UUID,
  etapa_manual TEXT CHECK (etapa_manual IS NULL OR etapa_manual IN (
    'novo', 'onboarding', 'teste', 'negociacao', 'cliente', 'em_risco', 'perdido')),
  proxima_acao TEXT CHECK (proxima_acao IS NULL OR length(proxima_acao) <= 300),
  proxima_acao_em DATE,
  atualizado_por UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- tenant_id aqui é a empresa ACOMPANHADA, não a conta de quem edita: só a equipe enxerga.
ALTER TABLE crm_clientes OWNER TO licite_owner;
ALTER TABLE crm_clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_clientes FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crm_clientes_equipe ON crm_clientes;
CREATE POLICY crm_clientes_equipe ON crm_clientes
  USING (app_is_platform_session()) WITH CHECK (app_is_platform_session());
GRANT SELECT, INSERT, UPDATE ON crm_clientes TO licite_core;

CREATE TABLE IF NOT EXISTS crm_notas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  autor_id UUID,
  autor_nome TEXT,
  tipo TEXT NOT NULL DEFAULT 'nota'
    CHECK (tipo IN ('nota', 'ligacao', 'whatsapp', 'email', 'reuniao')),
  texto TEXT NOT NULL CHECK (length(trim(texto)) > 0 AND length(texto) <= 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crm_notas_tenant_idx ON crm_notas (tenant_id, created_at DESC);
ALTER TABLE crm_notas OWNER TO licite_owner;
ALTER TABLE crm_notas ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_notas FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crm_notas_equipe ON crm_notas;
CREATE POLICY crm_notas_equipe ON crm_notas
  USING (app_is_platform_session()) WITH CHECK (app_is_platform_session());
GRANT SELECT, INSERT ON crm_notas TO licite_core;

-- 3. E-mails do ciclo do cliente: cada aviso vai uma vez só (a chave impede repetir).
CREATE TABLE IF NOT EXISTS emails_ciclo_vida (
  chave TEXT PRIMARY KEY,
  enviado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE emails_ciclo_vida OWNER TO licite_owner;
REVOKE ALL ON emails_ciclo_vida FROM licite_core;

-- A rotina olha todas as contas. Mesma técnica dos motores de alertas e lembretes: função do
-- dono (que não faz login) com política de leitura só para ele.
DROP POLICY IF EXISTS assinaturas_motor ON assinaturas;
CREATE POLICY assinaturas_motor ON assinaturas FOR SELECT TO licite_owner USING (true);
DROP POLICY IF EXISTS usuarios_motor ON usuarios;
CREATE POLICY usuarios_motor ON usuarios FOR SELECT TO licite_owner USING (true);

-- Quem deve receber qual aviso agora: teste grátis acabando (até 2 dias) e teste encerrado
-- (até 3 dias depois). Vai para o primeiro administrador ativo da conta.
CREATE OR REPLACE FUNCTION ciclo_vida_alvos(agora TIMESTAMPTZ DEFAULT now())
RETURNS TABLE (tenant_id UUID, email TEXT, nome TEXT, tipo TEXT, chave TEXT, fim_em TIMESTAMPTZ)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH ultima AS (
    SELECT DISTINCT ON (a.tenant_id) a.tenant_id, a.id, a.status, a.fim_em
      FROM assinaturas a
     ORDER BY a.tenant_id, a.created_at DESC
  ), dona AS (
    SELECT DISTINCT ON (u.tenant_id) u.tenant_id, u.email, u.nome
      FROM usuarios u
     WHERE u.ativo AND u.papel::text = 'admin'
     ORDER BY u.tenant_id, u.created_at
  )
  SELECT x.tenant_id, d.email, d.nome, 'teste_acabando'::text,
         'teste_acabando:' || x.id, x.fim_em
    FROM ultima x JOIN dona d ON d.tenant_id = x.tenant_id
   WHERE x.status = 'trial' AND x.fim_em IS NOT NULL
     AND x.fim_em > agora AND x.fim_em <= agora + interval '2 days'
     AND NOT EXISTS (SELECT 1 FROM emails_ciclo_vida e WHERE e.chave = 'teste_acabando:' || x.id)
  UNION ALL
  SELECT x.tenant_id, d.email, d.nome, 'teste_encerrado'::text,
         'teste_encerrado:' || x.id, x.fim_em
    FROM ultima x JOIN dona d ON d.tenant_id = x.tenant_id
   WHERE x.status = 'trial' AND x.fim_em IS NOT NULL
     AND x.fim_em <= agora AND x.fim_em > agora - interval '3 days'
     AND NOT EXISTS (SELECT 1 FROM emails_ciclo_vida e WHERE e.chave = 'teste_encerrado:' || x.id)
$$;
ALTER FUNCTION ciclo_vida_alvos(TIMESTAMPTZ) OWNER TO licite_owner;
REVOKE ALL ON FUNCTION ciclo_vida_alvos(TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ciclo_vida_alvos(TIMESTAMPTZ) TO licite_core;

-- Marca o aviso como enviado. Devolve false se outro processo já marcou (não envia de novo).
CREATE OR REPLACE FUNCTION ciclo_vida_marcar(p_chave TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v TEXT;
BEGIN
  INSERT INTO emails_ciclo_vida (chave) VALUES (p_chave) ON CONFLICT DO NOTHING RETURNING chave INTO v;
  RETURN v IS NOT NULL;
END;
$$;
ALTER FUNCTION ciclo_vida_marcar(TEXT) OWNER TO licite_owner;
REVOKE ALL ON FUNCTION ciclo_vida_marcar(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ciclo_vida_marcar(TEXT) TO licite_core;
