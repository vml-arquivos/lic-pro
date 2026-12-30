#!/usr/bin/env bash
# Só para PostgreSQL descartável/local. Nunca apontar para produção.
set -euo pipefail
: "${CI_BACKUP_TEST:?Defina CI_BACKUP_TEST=1 somente em um cluster de testes descartável}"
test "$CI_BACKUP_TEST" = 1
: "${BACKUP_TEST_DATABASE_URL:?URL PostgreSQL local de teste obrigatória}"
case "$BACKUP_TEST_DATABASE_URL" in
  postgresql://licite_admin@127.0.0.1:*/licite_comigo|postgresql://licite_admin@127.0.0.1:*/licite_confiabilidade_backup) ;;
  *) echo 'Recusado: URL não corresponde a um banco local de testes.' >&2; exit 1 ;;
esac
src="$BACKUP_TEST_DATABASE_URL"
target="${src%/*}/licite_restore_ci"
maintenance="${src%/*}/postgres"
tmp="$(mktemp -d)"
created=0
fixture=0
cleanup() {
  if [ "$created" = 1 ]; then
    psql "$maintenance" -X -v ON_ERROR_STOP=1 -c 'DROP DATABASE licite_restore_ci' >/dev/null
  fi
  if [ "$fixture" = 1 ]; then
    psql "$src" -X -v ON_ERROR_STOP=1 -c "DELETE FROM tenants WHERE id='00000000-0000-0000-0000-0000000000cc'" >/dev/null
  fi
  rm -rf "$tmp"
}
trap cleanup EXIT
psql "$src" -X -v ON_ERROR_STOP=1 <<'SQL'
INSERT INTO tenants (id,nome,slug) VALUES ('00000000-0000-0000-0000-0000000000cc','Backup CI','backup-ci-fixture');
SQL
fixture=1
# A criação falha sem modificar qualquer banco já existente.
psql "$maintenance" -X -v ON_ERROR_STOP=1 -c 'CREATE DATABASE licite_restore_ci TEMPLATE template0'
created=1
pg_dump --format=custom --file="$tmp/db.dump" "$src"
pg_restore --exit-on-error --single-transaction --dbname="$target" "$tmp/db.dump"
# Compare dados de todas as tabelas públicas e metadados críticos de segurança.
cat > "$tmp/check.sql" <<'SQL'
SELECT format('SELECT %L, count(*) FROM public.%I', tablename, tablename) FROM pg_tables WHERE schemaname='public' ORDER BY tablename \gexec
SELECT filename FROM schema_migrations ORDER BY filename;
SELECT id,nome,slug FROM tenants WHERE id='00000000-0000-0000-0000-0000000000cc';
SELECT c.relname,c.relkind,pg_get_userbyid(c.relowner),c.relrowsecurity,c.relforcerowsecurity
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relkind IN ('r','S','v','m','p') ORDER BY c.relname;
-- ACL nula e ACL padrão explícita são semanticamente equivalentes.
SELECT c.relname,a.grantor::regrole::text,a.grantee,a.privilege_type,a.is_grantable
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault(CASE WHEN c.relkind='S' THEN 'S'::"char" ELSE 'r'::"char" END,c.relowner))) a
  WHERE n.nspname='public' AND c.relkind IN ('r','S','v','m','p') ORDER BY 1,2,3,4,5;
SELECT tablename,policyname,permissive,roles,cmd,qual,with_check FROM pg_policies WHERE schemaname='public' ORDER BY tablename,policyname;
-- O parser do PostgreSQL achata AND associativo no restore destes três CHECKs.
-- Preserve a comparação textual integral para todas as demais constraints.
SELECT conrelid::regclass::text,conname,contype,convalidated,condeferrable,condeferred,
 CASE WHEN conname IN ('alteracoes_contratuais_referencia_check','instrumentos_contratuais_numero_check','registros_execucao_contratual_referencia_check')
      THEN regexp_replace(pg_get_constraintdef(oid),'[()]','','g') ELSE pg_get_constraintdef(oid) END
 FROM pg_constraint
 WHERE connamespace='public'::regnamespace ORDER BY 1,2;
SQL
psql "$src" -X -At -v ON_ERROR_STOP=1 -f "$tmp/check.sql" > "$tmp/source.txt"
psql "$target" -X -At -v ON_ERROR_STOP=1 -f "$tmp/check.sql" > "$tmp/restored.txt"
diff -u "$tmp/source.txt" "$tmp/restored.txt"
test "$(psql "$target" -XAt -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM tenants WHERE id='00000000-0000-0000-0000-0000000000cc'")" = 1
test "$(psql "$target" -XAt -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM schema_migrations")" = "$(psql "$src" -XAt -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM schema_migrations")"
echo 'Backup CI: restauração isolada, tabelas, contagens, fixture, migrations, ownership, ACLs, RLS, políticas e constraints conferidos.'
