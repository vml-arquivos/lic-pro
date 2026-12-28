-- Limite comercial opcional: mantém a cota técnica e os contratos legados quando ausente.
-- A função não recebe tenant: usa exclusivamente o tenant autenticado na transação.
-- A consulta restringe explicitamente ao tenant mesmo sob o owner sem login/bypassRLS.
CREATE POLICY assinaturas_hexa_owner_leitura ON assinaturas FOR SELECT TO licite_owner
  USING (tenant_id = app_tenant_id());

CREATE FUNCTION hexa_limite_plano() RETURNS INTEGER
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT CASE
    WHEN jsonb_typeof(a.limites_snapshot -> 'hexa_chamadas_mes') = 'number'
      AND (a.limites_snapshot ->> 'hexa_chamadas_mes') ~ '^[0-9]{1,6}$'
    THEN CASE
      WHEN (a.limites_snapshot ->> 'hexa_chamadas_mes')::numeric > 100000 THEN NULL
      WHEN a.status IN ('cancelada', 'expirada')
        OR (a.status = 'trial' AND a.fim_em IS NOT NULL AND a.fim_em < now())
      THEN 0
      ELSE (a.limites_snapshot ->> 'hexa_chamadas_mes')::integer
    END
    ELSE NULL
  END
  FROM public.assinaturas a
  WHERE a.tenant_id = public.app_tenant_id()
  ORDER BY a.created_at DESC, a.id DESC LIMIT 1;
$$;
ALTER FUNCTION hexa_limite_plano() OWNER TO licite_owner;
REVOKE ALL ON FUNCTION hexa_limite_plano() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hexa_limite_plano() TO licite_ai, licite_core;

-- Uma linha por tentativa finalizada, sem conteúdo de perguntas, documentos, respostas ou credenciais.
-- O uso comercial e o custo operacional são contadores diferentes.
CREATE TABLE hexa_execucoes (
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  usuario_id UUID NOT NULL REFERENCES usuarios(id),
  operacao UUID NOT NULL,
  tentativa UUID NOT NULL,
  mes DATE NOT NULL,
  recurso TEXT NOT NULL,
  confirmada BOOLEAN NOT NULL,
  cobrada BOOLEAN NOT NULL,
  provedor_chamadas INTEGER NOT NULL CHECK (provedor_chamadas >= 0),
  provedor_respostas INTEGER NOT NULL CHECK (provedor_respostas >= 0 AND provedor_respostas <= provedor_chamadas),
  respostas_medidas INTEGER NOT NULL CHECK (respostas_medidas >= 0 AND respostas_medidas <= provedor_respostas),
  tokens_entrada BIGINT NOT NULL CHECK (tokens_entrada >= 0),
  tokens_saida BIGINT NOT NULL CHECK (tokens_saida >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, usuario_id, tentativa),
  CHECK (NOT cobrada OR confirmada)
);
CREATE INDEX hexa_execucoes_tenant_mes_idx ON hexa_execucoes (tenant_id, mes);
ALTER TABLE hexa_execucoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE hexa_execucoes FORCE ROW LEVEL SECURITY;
CREATE POLICY hexa_execucoes_tenant ON hexa_execucoes
  USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE hexa_execucoes OWNER TO licite_owner;
GRANT SELECT, INSERT ON hexa_execucoes TO licite_ai, licite_core;

-- Administração global: somente leitura agregada pela API com sessão de equipe validada.
CREATE POLICY hexa_execucoes_plataforma ON hexa_execucoes FOR SELECT TO licite_core
  USING (app_is_platform_session());
CREATE INDEX hexa_execucoes_mes_idx ON hexa_execucoes (mes);

-- Expurgar somente o corpo cifrado depois da validade, mantendo o comprovante idempotente.
-- O serviço recebe só a quantidade removida, nunca o corpo nem acesso a outro tenant.
CREATE INDEX operacoes_ia_expiradas ON operacoes_ia (validade) WHERE resposta IS NOT NULL;
CREATE POLICY operacoes_ia_owner_expiradas_read ON operacoes_ia FOR SELECT TO licite_owner
  USING (validade <= statement_timestamp());
CREATE POLICY operacoes_ia_owner_expiradas_update ON operacoes_ia FOR UPDATE TO licite_owner
  USING (validade <= statement_timestamp())
  WITH CHECK (validade <= statement_timestamp() AND resposta IS NULL);

CREATE FUNCTION hexa_limpar_respostas_expiradas() RETURNS INTEGER
LANGUAGE sql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  WITH vencidas AS (
    SELECT tenant_id, usuario_id, chave FROM public.operacoes_ia
     WHERE resposta IS NOT NULL AND validade <= statement_timestamp()
     ORDER BY validade LIMIT 500 FOR UPDATE SKIP LOCKED
  ), removidas AS (
    UPDATE public.operacoes_ia o SET resposta = NULL
      FROM vencidas v
     WHERE (o.tenant_id, o.usuario_id, o.chave) = (v.tenant_id, v.usuario_id, v.chave)
     RETURNING 1
  )
  SELECT count(*)::integer FROM removidas;
$$;
ALTER FUNCTION hexa_limpar_respostas_expiradas() OWNER TO licite_owner;
REVOKE ALL ON FUNCTION hexa_limpar_respostas_expiradas() FROM PUBLIC;
-- 0046: instalações existentes podem usar licite_core também no serviço de IA.
GRANT EXECUTE ON FUNCTION hexa_limpar_respostas_expiradas() TO licite_ai, licite_core;
