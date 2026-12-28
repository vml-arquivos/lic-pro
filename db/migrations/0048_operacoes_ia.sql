-- Reservas ficam separadas do uso confirmado. A chave nunca contém a pergunta.
CREATE TABLE operacoes_ia (
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  usuario_id UUID NOT NULL REFERENCES usuarios(id),
  chave UUID NOT NULL,
  recurso TEXT NOT NULL,
  assinatura TEXT NOT NULL,
  tentativa UUID NOT NULL,
  mes DATE NOT NULL,
  entrada INTEGER NOT NULL CHECK (entrada >= 0),
  saida INTEGER NOT NULL CHECK (saida >= 0),
  estado TEXT NOT NULL CHECK (estado IN ('reservada', 'confirmada', 'liberada')),
  validade TIMESTAMPTZ NOT NULL,
  resposta BYTEA,
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, usuario_id, chave),
  CHECK (estado = 'confirmada' OR resposta IS NULL)
);
CREATE INDEX operacoes_ia_reservas ON operacoes_ia (tenant_id, mes, validade)
  WHERE estado = 'reservada';
CREATE INDEX operacoes_ia_limpeza ON operacoes_ia (tenant_id, validade)
  WHERE resposta IS NOT NULL;
ALTER TABLE operacoes_ia ENABLE ROW LEVEL SECURITY;
ALTER TABLE operacoes_ia FORCE ROW LEVEL SECURITY;
CREATE POLICY operacoes_ia_tenant ON operacoes_ia
  USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE operacoes_ia OWNER TO licite_owner;
GRANT SELECT, INSERT, UPDATE ON operacoes_ia TO licite_ai, licite_core;
