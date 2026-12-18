-- Mercado Pago, contrato de assinatura e visão geral mais rápida. Só acrescenta: nenhuma tabela,
-- coluna, permissão ou dado existente é removido. Pode rodar mais de uma vez.

-- 1. Aceite do contrato de assinatura: quem aceitou, qual versão, quando e de onde.
CREATE TABLE IF NOT EXISTS contrato_aceites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cobranca_id UUID REFERENCES cobrancas(id) ON DELETE SET NULL,
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  usuario_id UUID,
  versao TEXT NOT NULL CHECK (length(trim(versao)) > 0),
  ip TEXT,
  aceito_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS contrato_aceites_tenant_idx ON contrato_aceites (tenant_id, aceito_em DESC);

ALTER TABLE contrato_aceites OWNER TO licite_owner;
ALTER TABLE contrato_aceites ENABLE ROW LEVEL SECURITY;
ALTER TABLE contrato_aceites FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contrato_aceites_acesso ON contrato_aceites;
CREATE POLICY contrato_aceites_acesso ON contrato_aceites
  USING (
    current_setting('app.billing_flow', true) = 'true'
    OR app_is_platform_session()
    OR (tenant_id = app_tenant_id() AND app_role() = 'admin')
  )
  WITH CHECK (
    current_setting('app.billing_flow', true) = 'true'
    OR app_is_platform_session()
  );
GRANT SELECT, INSERT ON contrato_aceites TO licite_core;

-- 2. Visão geral do painel admin: contar editais novos e achar a última captura sem varrer a
--    tabela inteira.
CREATE INDEX IF NOT EXISTS editais_tenant_criado_idx ON editais (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS editais_tenant_atualizado_idx ON editais (tenant_id, updated_at DESC);

-- 3. Planos das empresas. Continuam DESATIVADOS: a equipe confere o preço e ativa em
--    Planos e preços. Plano que a equipe já ativou não é tocado.
UPDATE planos SET
  descricao = replace(descricao, 'a Ana', 'o Hexa'),
  beneficios = replace(beneficios::text, 'Ana para apoio', 'Hexa, o assistente de IA, para apoio')::jsonb,
  updated_at = now()
WHERE ativo = false AND (descricao LIKE '%Ana%' OR beneficios::text LIKE '%Ana para apoio%');

INSERT INTO planos (slug, nome, descricao, limites, tipo, preco_centavos, ciclo, beneficios,
                    ordem, ativo, trial_dias)
VALUES
  ('empresa-equipe', 'Empresa',
   'Para equipes que disputam várias licitações por mês: tudo do Profissional, com mais buscas salvas.',
   '{"buscas_salvas": 150}'::jsonb, 'assinatura', 29900, 'mensal',
   '["Tudo do plano Profissional","Até 150 buscas salvas com alerta","Passo a passo da licitação e planilha da documentação","Hexa, o assistente de IA, para apoio na leitura do edital","Equipe com acessos por pessoa"]'::jsonb,
   40, false, 7)
ON CONFLICT (slug) DO NOTHING;
