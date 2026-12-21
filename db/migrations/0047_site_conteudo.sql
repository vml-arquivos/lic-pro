-- Gestor do site: conteúdo da página inicial, blog e notícias, licitações em destaque e fotos.
--
-- Regras desta migration:
-- * Só cria tabelas novas. Nenhuma tabela existente muda.
-- * Leitura aberta (o site público lê sem sessão); escrita só da equipe da plataforma, conferida
--   de novo pelo banco com app_is_platform_session(). As políticas de escrita são separadas por
--   comando, para a leitura pública não depender da sessão.
-- * O site filtra o que é público (só posts publicados); rascunhos nunca saem pela API pública.
-- * Licitação em destaque guarda uma cópia dos dados do edital no momento da escolha: o site não
--   precisa ler a tabela de editais (que é isolada por conta).

-- 1. Fotos do site (guardadas no banco, até 3 MB cada; o painel reduz fotos grandes antes).
CREATE TABLE IF NOT EXISTS site_midia (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('image/jpeg', 'image/png', 'image/webp')),
  tamanho INTEGER NOT NULL CHECK (tamanho > 0 AND tamanho <= 3145728),
  largura INTEGER,
  altura INTEGER,
  texto_alternativo TEXT NOT NULL DEFAULT '',
  dados BYTEA NOT NULL,
  criado_por UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Conteúdo editável por chave (hoje: 'inicio', a página inicial).
CREATE TABLE IF NOT EXISTS site_conteudo (
  chave TEXT PRIMARY KEY CHECK (chave ~ '^[a-z0-9_-]{1,40}$'),
  conteudo JSONB NOT NULL DEFAULT '{}'::jsonb,
  atualizado_por UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Blog e notícias.
CREATE TABLE IF NOT EXISTS site_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) <= 80),
  tipo TEXT NOT NULL DEFAULT 'artigo' CHECK (tipo IN ('artigo', 'noticia')),
  titulo TEXT NOT NULL,
  resumo TEXT NOT NULL DEFAULT '',
  categoria TEXT NOT NULL DEFAULT 'atualizacoes',
  corpo JSONB NOT NULL DEFAULT '[]'::jsonb,
  capa_midia_id UUID REFERENCES site_midia(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'publicado')),
  publicado_em TIMESTAMPTZ,
  leitura_min INTEGER NOT NULL DEFAULT 1 CHECK (leitura_min >= 1),
  criado_por UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS site_posts_publicados_idx
  ON site_posts (status, publicado_em DESC);

-- 4. Licitações em destaque na página inicial (vitrine).
CREATE TABLE IF NOT EXISTS site_destaques (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  edital_id UUID NOT NULL UNIQUE,
  ordem INTEGER NOT NULL DEFAULT 100,
  titulo TEXT NOT NULL,
  orgao TEXT,
  uf TEXT,
  municipio_nome TEXT,
  modalidade TEXT,
  valor_estimado NUMERIC,
  data_encerramento TIMESTAMPTZ,
  url_origem TEXT,
  criado_por UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE site_midia OWNER TO licite_owner;
ALTER TABLE site_conteudo OWNER TO licite_owner;
ALTER TABLE site_posts OWNER TO licite_owner;
ALTER TABLE site_destaques OWNER TO licite_owner;

-- 5. Segurança: leitura aberta, escrita só da equipe da plataforma.
DO $$
DECLARE
  tabela TEXT;
BEGIN
  FOREACH tabela IN ARRAY ARRAY['site_midia', 'site_conteudo', 'site_posts', 'site_destaques']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tabela);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', tabela || '_leitura', tabela);
    EXECUTE format('CREATE POLICY %I ON %I FOR SELECT USING (true)', tabela || '_leitura', tabela);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', tabela || '_inclusao', tabela);
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR INSERT WITH CHECK (app_is_platform_session())',
      tabela || '_inclusao', tabela);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', tabela || '_alteracao', tabela);
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR UPDATE USING (app_is_platform_session()) WITH CHECK (app_is_platform_session())',
      tabela || '_alteracao', tabela);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', tabela || '_exclusao', tabela);
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR DELETE USING (app_is_platform_session())',
      tabela || '_exclusao', tabela);
  END LOOP;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON site_midia, site_conteudo, site_posts, site_destaques
  TO licite_core;
