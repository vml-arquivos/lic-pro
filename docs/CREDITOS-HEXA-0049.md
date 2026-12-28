# LicitAI Pro — continuidade Hexa 0049 (28/12/2026)

## Status da entrega

Candidato completo para revisão manual, **não liberado para produção**. Base: ZIP
`lic-pro-main (2).zip` (802 arquivos) e main observada no commit `33f21be`. A migration 0048
já constava no sistema auditado; o Core estava no SHA 33f21be, e Web/IA haviam sido observadas
em f055b74. Essas são observações da auditoria, não aprovação da versão implantada.
Nenhum commit, push, migration contra produção, redeploy ou chamada paga ao provedor foi feito
nesta entrega. A documentação 0048 permanece como histórico.

## Alterações entregues

- A migration 0049 acrescenta `hexa_limite_plano()`, `hexa_execucoes`, controle de leitura,
  e função de expurgo. Não reescreve assinaturas, preços, nem contadores legados.
- O campo `hexa_chamadas_mes` é opcional, de 0 a 100.000, em Administração → Planos. Vazio
  mantém a cota técnica de chamadas; zero explicitamente configurado impede novas operações.
  O snapshot da assinatura, e não o plano livremente editável, rege o crédito comercial.
  Planos antigos, contratos sem chave e contas sem assinatura continuam com a cota técnica
  existente. A alteração não migra assinaturas antigas em massa; os fluxos existentes de
  contratação/atualização do snapshot determinam a entrada em vigor. Planos à venda anunciam
  a cota configurada. A quantidade e o preço de cada plano requerem decisão comercial.
- O limite explícito substitui somente a cota mensal de chamadas. O teto técnico de tokens
  continua adicional. O mês de contabilização é UTC, o mesmo do extrato da empresa.
  Cancelamento, expiração ou trial vencido bloqueiam novas operações com limite explícito;
  pagamento em atraso segue a política existente. Recebidos confirmados continuam
  recuperáveis na janela de 24 horas, mesmo com a cota ESGOTADA. A reserva ainda ocorre
  antes de detectar que um edital não tem documento; sem saldo, a solicitação pode ser
  recusada antes de chegar ao Reader. Se o Reader confirmar ausência de documento, não
  chama o provedor e não consome crédito.
- Telemetria por tentativa finalizada: confirmação, débito, chamadas ao provedor, respostas,
  contagem reportada pelo provedor e estimativa quando faltam dados. Não armazena prompt,
  resposta, credencial ou documento nessa tabela. As métricas de tokens não são uma fatura,
  não substituem o teto técnico legado, não representam custos de embeddings/indexação
  e não cobrem tentativas interrompidas por queda antes da liquidação da reserva.
- Múltiplas réplicas compartilham limite móvel de 60 segundos por tenant e usuário via operação
  atômica Lua no Redis. Em produção, a IA exige REDIS_URL. Redis indisponível devolve 503,
  sem liberar geração por fora do controle. Desenvolvimento sem Redis usa controle local.
- Verificação do identificador de escopo da aba antes/depois de chat/diagnóstico. Uma
  resposta de sessão diferente não é exibida. Uma conferência temporariamente indisponível
  mantém a chave para tentativa de recuperação. Clientes antigos que não enviam escopo
  continuam compatíveis. Não revoga fisicamente conteúdo que já foi exibido na aba.
- Expurgo em lotes de até 500 respostas cifradas vencidas, a cada minuto, sem apagar os
  comprovantes de idempotência. Não altera a retenção das conversas e relatórios existentes.
  A tabela de métricas e os recibos precisam de política operacional de retenção a longo prazo.
- Painel de assinatura mostra os créditos consumidos e o saldo conhecido, não a quantidade
  de reservas abertas ou o teto de tokens. Administração global mostra métricas agregadas
  do mês para superadmin, com leitura auditada e escopo de equipe no Core. Contas restritas
  não têm acesso global. Nenhum novo acesso à área de cliente/aluno/mentor foi concedido.

## Validação local

| Validação                                       | Resultado                                                                   |
| ----------------------------------------------- | --------------------------------------------------------------------------- |
| Core API (PostgreSQL real, role licite_core)    | 1.072 passaram                                                              |
| Web                                             | 77 passaram                                                                 |
| IA (PostgreSQL real, licite_ai e licite_core)   | 80 passaram; Redis real saltado                                             |
| Shared / UI / Bid / Realtime                    | 147 / 2 / 1 / 1 passaram                                                    |
| Ingestão (sem worker Celery/RabbitMQ)           | 23 passaram                                                                 |
| Testes Node de armazenamento e repetição        | 6 passaram                                                                  |
| **Total de testes aprovados**                   | **1.409**                                                                   |
| Aplicação e repetição das 49 migrations         | aprovadas localmente                                                        |
| Typecheck Core, Web e Site; Mypy IA             | aprovados                                                                   |
| Build Core, Web e Site                          | aprovados (build Web seguido por typecheck, lint e testes da última edição) |
| Lint Core e Web; Prettier; contrato de ambiente | aprovados                                                                   |

O PostgreSQL 16 descartável local não trazia pgcrypto; a linha CREATE EXTENSION foi omitida
**somente na cópia temporária de teste**, gen_random_uuid nativo foi usado. A migration entregue
permanece íntegra. A CI de produção executará a imagem oficial com pgvector, pgcrypto e as roles
reais. Ruff local não dispõe do binário, portanto sua execução continua pendente. O ambiente
não dispõe de Redis server, Celery ou RabbitMQ para executar os cenários de integração reais.
Foi acrescentado Redis real descartável no job de migration da CI, com teste de concorrência.
Os testes reais de banco verificam cota 1, replay, bloqueio após cancelamento e trial, não cobrança
sem documento, isolamento, telemetria e expurgo sem apagar o comprovante, nas duas roles
de IA utilizadas historicamente (inclusive licite_core, conforme 0046). Nenhuma validação
automatizada garante ausência absoluta de regressões.

## Critérios de liberação e ordem de implantação

1. Conferir se a main continua no SHA de referência. Extrair o ZIP em pasta separada,
   comparar no GitHub Desktop e preservar .git, .env e arquivos locais não versionados.
   Commit e push manuais pelo proprietário; não substituir se houver avanços não conciliados.
2. Aguardar CI integralmente verde (incluindo Ruff, Redis, RabbitMQ, migrations e builds).
   Conferir backup validado, disponibilidade/conectividade da REDIS_URL sem expor credenciais,
   role atual da IA, capacidade do banco e plano de reversão. Validar em ambiente de homologação.
3. Testar os quatro painéis com perfis independentes. Confirmar que preço/contrato legado
   não mudam; testar aluno, mentor, empresa, equipe e superadmin, duas empresas distintas,
   contrato explícito com zero/créditos, cancelamento, concorrência, rede interrompida, troca
   de conta, replay e Reader sem documentação. Testar provedor real somente com orçamento
   autorizado, conferindo métricas retornadas e ausência de débito duplicado.
4. Após autorização e CI, aplicar `licite-migrate` (0049), confirmar 49 registros em
   schema_migrations, RLS obrigatório e concessões das duas roles. A seguir `licite-core-api`,
   `licite-ai` e finalmente `licite-web` (aguardar as instâncias antigas da IA saírem).
   Evitar geração durante a transição. Os demais recursos não precisam de redeploy por
   causa destas mudanças. Verificar SHA, health, ready, logs, consumo e navegação.
5. Se alguma verificação crítica falhar, interromper a atualização. Não repetir solicitações
   de resultado incerto automaticamente.

## Reversão

Interromper novas gerações, aguardar liquidação ou expiração das reservas; registrar SHA e
imagens anteriores de cada serviço. Reverter o código dos recursos afetados de maneira
coordenada, preservando 0048/0049, `uso_ia`, `operacoes_ia` e `hexa_execucoes`.
Não apagar dados nem restaurar contadores antigos cegamente. Versão anterior a 0048 não
reconhece recibos; não permitir novas gerações até reconciliar o consumo. Se reverter para
0048, não considerar as cotas por plano ativas enquanto não reimplantar 0049.

## Próximos marcos do produto

A arquitetura de assistente com contexto e ferramentas somente de leitura já existente
foi preservada. Inteligência competitiva, personalização mais profunda, automações
de oportunidades e precificação e indicadores avançados não foram reescritos neste ciclo:
são entregas que exigem critérios de negócio, controle de permissões, custos e datasets de
homologação. Não implantar automação autônoma de lances, decisões jurídicas ou pagamentos.
