# Migrations

As migrations são SQL versionado e são aplicadas em ordem lexicográfica. Em um volume PostgreSQL novo, o `docker-compose.yml` monta este diretório no entrypoint do container.

Para aplicar manualmente:

```bash
for file in db/migrations/*.sql; do
  psql "$DATABASE_URL" --set ON_ERROR_STOP=1 --file "$file"
done
```

O teste de integração `services/core-api/tests/rls.integration.test.ts` é executado quando `TEST_DATABASE_URL` está configurada. Sem essa variável, ele fica explicitamente marcado como skipped, evitando que testes locais dependam de um banco externo.

## Fase A — áreas e acessos (0015 e 0016)

- `0015_platform_role.sql` só acrescenta o valor `plataforma` ao enum `papel_usuario`. Fica em
  arquivo próprio porque o PostgreSQL não deixa usar um valor novo de enum na mesma transação.
- `0016_platform_access.sql` cria `plataforma_tenants`, as políticas de leitura da plataforma,
  o catálogo compartilhado, `turmas`, `matriculas`, `convites` e a proteção dos leads.

Depois de aplicar as duas, promova o administrador existente:

```bash
MIGRATION_DATABASE_URL=... PLATFORM_ADMIN_EMAIL=voce@exemplo.com pnpm admin:promote-platform
```

A pessoa precisa sair e entrar de novo. Em banco novo, `BOOTSTRAP_PLATFORM=true` no bootstrap
cria a conta da equipe direto.

## Fases B a E e coleta (0017 a 0022)

- `0017_radar_completo.sql`: campos do órgão, histórico de mudanças do edital, estado do usuário
  por edital e perfil do Radar (compatibilidade explicável).
- `0018_municipios_ibge_dados.sql`: carga dos municípios (código IBGE, UF, região, coordenadas
  aproximadas) para busca por proximidade.
- `0019_alertas_completos.sql`: frequência, tipos e destinatários dos alertas, preferências,
  registro das rodadas do motor e função `alertas_motor_alvos()`.
- `0020_aluno_mentor_completo.sql`: plano de 30 dias, práticas com edital, devolutivas, notas,
  sessões e certificados internos.
- `0021_empresa_completo.sql`: decisão e histórico das oportunidades, documentos da empresa
  com validade, lembretes enviados e função `lembretes_alvos()`.

- `0022_coleta_pncp.sql`: registro das execuções da coleta nativa do PNCP e a função
  `coleta_gravar_editais(jsonb)` (SECURITY DEFINER, só para a empresa-catálogo da plataforma).

## Cobrança e detalhes do edital (0023 e 0024)

- `0023_cobranca.sql`: planos com preço/ciclo/benefícios/limites (curso e assinaturas, nascem
  desativados), cobranças, pagamentos e eventos do Asaas (RLS pelo sinalizador `app.billing_flow`),
  e as funções `billing_liberar_curso()` e `billing_definir_assinatura()` (SECURITY DEFINER, só
  para o `licite_core`). Assinatura passa a poder existir antes do cadastro da empresa.
- `0024_detalhes_edital.sql`: benefício ME/EPP e situação do item, data da última coleta de
  detalhes e a função `coleta_gravar_detalhes()` (itens e documentos do edital do catálogo).

## Teste grátis, cupons e assinantes (0025)

- `planos.trial_dias` e os planos de exemplo ainda desativados passam a ter só o que o sistema
  entrega hoje, com 7 dias de teste.
- Tabela `cupons` (RLS: leitura no fluxo de cobrança, escrita só da plataforma); `cobrancas`
  guarda `cupom_codigo` e `desconto_centavos`.
- `billing_iniciar_teste()` (a empresa começa o teste, uma vez por conta) e
  `admin_ajustar_assinatura()` (a equipe estende, cancela ou reativa). Leitura de `assinaturas`
  para a plataforma.

## Aluno: materiais e encontros (0026)

- Materiais de apoio, diagnóstico do aluno e encontros ao vivo da turma, com prazo de acesso.

## Colaboradores da LicitAI Pro (0027 e 0028)

- `0027`: novo valor `colaborador` no tipo `papel_usuario`. Fica em arquivo próprio porque um
  valor novo de enum só pode ser usado depois de confirmado (cada migration roda numa transação).
- `0028`: o convite e o "ver como" aceitam `colaborador`; a trava que mantém a equipe na conta
  da plataforma passa a valer para `plataforma` e `colaborador`; as regras de alerta aceitam o
  tipo `sessao` (aviso de sessão de disputa ao vivo), e as entregas também.
- O colaborador usa as mesmas políticas de linha (RLS) do operador, dentro da conta da
  plataforma. Os nichos dele ficam em `usuarios.nicho_preferencias` e só a Administração altera.

## Usuários e registro de uso (0029)

- O convite aceita o tipo `equipe` (administrador do sistema, papel `plataforma` na conta da
  plataforma).
- `atividade_usuario` e `atividade_buscas`: o que cada usuário usou e buscou, para a ficha da
  Administração. Isolamento por conta (RLS) e leitura liberada à sessão da plataforma.

## Módulos Curso e Profissional (0030)

- `usuarios.visualizar_como` passa a aceitar `curso` (Administração da mentoria, só para a equipe
  "ver como"). Nenhum dado muda: o financeiro, os leads e os cupons de cada módulo são separados
  nas consultas, por `cobrancas.tipo`, `planos.tipo` e `leads.perfil`.
- `licite_core` ganha leitura de `schema_migrations`: a Administração mostra um aviso quando há
  migrations por aplicar (`GET /platform/migracoes`).

## Escopo da equipe (0031)

- `usuarios.escopo_equipe` (`tudo`, `curso` ou `profissional`) e `convites.escopo`: a equipe
  administrativa pode ser só do Painel admin ou só do Painel da mentoria. Contas e convites
  existentes ficam em `tudo`, como sempre foi. O escopo vale na API (`escopo-equipe.ts`), não só
  na tela.

Todas rodam em ordem pelo `migrate.sh`, cada uma na sua transação. O CI confere que as 35
foram aplicadas. Migration já aplicada nunca é editada: mudança vira arquivo novo.

## 0032 — limpeza de registros técnicos

Cria `limpar_registros_tecnicos()`, chamada pelo core-api a cada 6 horas (`LOG_RETENTION_DAYS`,
`HISTORY_RETENTION_DAYS`). Apaga rodadas antigas da coleta do PNCP e do motor de alertas, histórico
de alterações de edital e avisos já lidos. Guarda sempre as 20 rodadas mais recentes e a última
coleta concluída. Não apaga editais, preços, auditoria, cobrança nem o registro de entregas dos alertas.

## 0033 — segmentos no perfil

`perfis_radar.segmentos` e `perfis_radar.itens` (listas, vazias por padrão): segmentos e
produtos/serviços escolhidos no perfil do Radar. Só acrescenta colunas; nada existente muda.

## 0034 — endereço da empresa

`empresas` ganha cep, logradouro, numero, complemento, bairro, telefone, email_contato, cnae_principal,
cnae_descricao, situacao_cadastral, data_abertura e natureza_juridica (todas opcionais). Servem ao
preenchimento automático por CNPJ e CEP. Só acrescenta colunas; nada existente muda.

## 0035 — coleta ao acessar

`coleta_pncp_execucoes.origem` passa a aceitar também `acesso`: rodada rápida do PNCP disparada quando
alguém entra no sistema e os dados estão velhos. Só amplia os valores aceitos.

## 0036 — portais de compras

`editais.portal_slug` (identificador do portal de origem) e índice por portal. `sistema_origem` passa a
guardar o nome do portal. A função `coleta_gravar_editais` aceita `portal_slug` e regrava a linha quando
o portal passa a ser conhecido. Preenche os editais já coletados cujo link de origem é de um portal
conhecido. Só acrescenta coluna e índice; nada existente muda.

## 0037 — acessos da equipe

`usuarios.acessos_bloqueados` e `convites.acessos_bloqueados` (lista de funções que o superadmin bloqueou
para cada acesso da equipe; vazia = tudo liberado). O convite de equipe carrega a lista e a conta criada
herda. Só acrescenta colunas; nada existente muda.

## 0041 e 0045 — nome da marca

A 0041 trocou o nome antigo pelo intermediário nos textos já gravados no banco (planos, turmas e
nome da conta da plataforma). A 0045 troca qualquer um dos dois nomes anteriores por "LicitAI Pro".
Só atualiza nomes; códigos e endereços internos não mudam.

## 0046 — Hexa com o usuário do core-api

Em produção o serviço de IA usa o mesmo usuário de banco do core-api (`licite_core`). A 0046 dá a
esse usuário as permissões que o `licite_ai` tem nas tabelas da IA (uso e cota, conversas,
mensagens, trechos e análises). Sem ela, toda pergunta ao Hexa falhava com
`permission denied for table cotas_ia`. O RLS por empresa continua valendo.

## 0047 — gestor do site

Cria as tabelas do conteúdo editável do site: `site_conteudo` (página inicial), `site_posts`
(blog e notícias), `site_destaques` (licitações na vitrine, com cópia dos dados do edital) e
`site_midia` (fotos, até 3 MB cada). Leitura aberta, porque o site lê sem sessão; escrita só da
equipe da plataforma, conferida pelo banco. Só cria tabelas novas; nada existente muda. Sem ela,
o site continua com o texto padrão e as telas do gestor avisam que falta rodar a migration.

## 0048 — reservas e recibos da Hexa

Cria `operacoes_ia` com RLS obrigatório por tenant e concessões a `licite_ai` e `licite_core`.
O consumo confirmado continua em `uso_ia`. O registro de operação preserva a chave contra
repetições e a resposta cifrada tem janela de recuperação limitada. Aplicar antes de atualizar
a IA. Em reversão, manter a tabela e seus dados. Ver `docs/CREDITOS-HEXA-0048.md`.

## 0049 — planos da Hexa, telemetria e retenção

Acrescenta a cota comercial opcional `hexa_chamadas_mes` ao snapshot da assinatura (sem
reescrever os contratos), a tabela `hexa_execucoes` com RLS obrigatório, métricas de operação e
provedor, e uma função restrita para limpar respostas cifradas vencidas. Mantém os recibos e
`uso_ia`, o limite técnico de tokens e as permissões compatíveis com a 0046. Aplicar antes de
atualizar o Core, a IA ou a Web. Ver `docs/CREDITOS-HEXA-0049.md`.

## 0050 — instrumentos contratuais

Cria a tabela `instrumentos_contratuais` de forma aditiva, sem converter resultados
de oportunidades nem modificar registros existentes. RLS habilitada e forçada
para a empresa explícita da sessão; somente o Core recebe grants de leitura,
criação e atualização das colunas editáveis (sem DELETE). Remover a oportunidade
mantém o instrumento e seu contexto histórico, com vínculo nulo. O estado do
instrumento é manual; não há alteração automática de etapa ou validação jurídica.

Antes de publicar o Core e o Web que usam esta tabela, validar backup/restauração
em ambiente apropriado e executar o recurso de migrations. Confirmar 0050 em
`schema_migrations` (total de 50 migrations). Uma reversão de código não requer
apagar a tabela nem seus registros. Ver `docs/GESTAO-CONTRATUAL-2026-12-30.md`.

## 0051 — execução contratual

Acrescenta `registros_execucao_contratual` para entrega, medição e recebimento
manual, vinculado ao instrumento de 0050. O escopo do pai, tenant e empresa
explícita são conferidos pela API e pelas policies RLS habilitadas e forçadas.
Sem DELETE para o Core; referências declaradas são únicas por instrumento/tipo.
O histórico permanece quando a oportunidade de origem é removida. A exclusão
administrativa da empresa mantém a semântica de cascade das tabelas existentes.

A nova tabela começa vazia. Não altera instrumentos, oportunidades, cobranças
ou outras tabelas legadas. Aplicar e conferir 51 migrations antes de publicar
Core e Web, após backup verificado e teste de restauração separado. Para rollback
de código, preservar a tabela e seus registros.
Ver `docs/EXECUCAO-CONTRATUAL-2026-12-30.md`.

## 0052 — aditivos, prorrogações e renovações

Acrescenta `alteracoes_contratuais`, com referência documental única por
instrumento, termos informados antes/depois, datas, situação e cancelamento
justificado. RLS habilitada e forçada por tenant, empresa explícita e
instrumento pai; grants restritos ao Core sem DELETE. Trigger impede edição
dos termos formalizados, reabertura, alteração de escopo e cancelamento que
reescreva o histórico. O instrumento original e a execução permanecem
inalterados; a tabela começa vazia. Não implica autorização jurídica, alteração
de vigência efetiva nem movimentação financeira.

Aplicar e conferir 52 migrations antes de publicar Core e Web, após backup
verificado e teste de restauração separado. Reverter código sem apagar a tabela.
Ver `docs/ADITIVOS-RENOVACOES-2026-12-30.md`.
