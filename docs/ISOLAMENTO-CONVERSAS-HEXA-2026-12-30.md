# Hexa: isolamento das conversas, exclusão e retentativas

## Base desta entrega

Base de produção verificada: `8d2a56700fbdb855d572777ca4dfda5adc818833`,
CI #144 (todos os seis jobs aprovados antes do redeploy anterior). O ZIP de
confiabilidade operacional anterior é a base local. Conservam-se as duas
correções aprovadas de compatibilidade: Ubuntu 24.04 e cliente PostgreSQL 16 no
job de restauração. A verificação de isolamento passa a ser obrigatória nesse
mesmo job, com as migrations e roles reais.

Não há nova migration, dependência, variável de ambiente ou mudança de
contrato de cobrança. Nenhuma integração de pagamento ou e-mail é ativada.

## Problema reproduzido

A persistência do chat verificava a titularidade antes de um
`INSERT ... ON CONFLICT DO NOTHING`. Quando um ID já existia em outra conta,
o conflito do identificador global podia não criar uma conversa, mas a
gravação seguinte não verificava novamente a titularidade. Uma tentativa de
outro usuário do mesmo tenant foi reproduzida como HTTP 500 nos testes
de PostgreSQL das duas roles de aplicação. A consulta de histórico na API
Python também não excluía conversas marcadas como apagadas; uma resposta
armazenada para idempotência podia ser recuperada depois da exclusão.

## Reforços

- Apenas a primeira pergunta sem identificador de conversa abre uma conversa
  nova, com UUID gerado no servidor. Um ID informado é exclusivamente uma
  tentativa de continuar uma conversa existente, ativa e do usuário autenticado.
  IDs desconhecidos, de outro usuário/tenant ou apagados retornam HTTP 404
  (`conversation_not_found`), sem dizer a quem pertence o recurso.
- A gravação de mensagens confirma simultaneamente tenant, usuário e conversa
  ativa por atualização condicional que trava a linha na mesma transação.
  Cada mensagem atualiza `updated_at`, para que histórico em uso não seja
  tratado como inativo pela retenção. A criação concorrente do mesmo UUID
  tem um único vencedor; nenhuma resposta atrasada pode recriar uma conversa.
- A auditoria de ferramentas também exige o proprietário de uma conversa ativa
  e trava a linha antes da gravação. A rejeição é propagada, não convertida
  em tentativa alternativa de resposta. O contexto da conexão é transacional.
- A leitura recente exige conversa ativa; inclusive no replay de resposta
  confirmada, o serviço revalida o proprietário e a exclusão antes da entrega.
  Em indisponibilidade dessa verificação, falha fechado com HTTP 503.
- O Web encerra a tentativa inválida, limpa o histórico da tela e permite uma
  nova pergunta explícita. Não dispara automaticamente outra operação paga.
- A reserva/contabilidade existente continua atômica e os replays válidos
  continuam sem débito adicional. Se uma exclusão ocorrer antes da resposta,
  a tentativa é liberada sem cobrança da chamada ao usuário. Não há promessa
  de cancelar uma chamada ao provedor já iniciada nem de recuperar seu custo.
  Se já houve conclusão/contabilização antes da exclusão, não há estorno
  retroativo; o replay posterior não devolve o conteúdo nem cobra de novo.
- A exclusão segue lógica (soft delete) e a política de retenção existente
  permanece responsável pela exclusão física. Esta entrega não acelera,
  altera ou certifica a política de retenção nem apaga dados em produção.

## Validação local

Executada com PostgreSQL 16 descartável, Redis descartável, JWT de teste e
provedor simulado (sem chamadas reais de IA, e-mail ou cobrança).

| Verificação                        | Resultado                                   |
| ---------------------------------- | ------------------------------------------- |
| Regressão anterior à implementação | 2 falhas reproduzidas (HTTP 500)            |
| Novos cenários de persistência     | 8 testes, todos aprovados                   |
| Python AI completo                 | 89 testes aprovados; sem testes pulados     |
| Mypy AI                            | 25 arquivos, sem erros                      |
| Core API completo                  | 1.128 testes em 73 arquivos                 |
| Core: histórico após exclusão      | Rechecado após inclusão das novas asserções |
| Web                                | 110 testes em 30 arquivos                   |
| Web: ESLint, TypeScript, build     | Aprovados; build de 95 páginas              |
| Formatação e contrato de ambiente  | Aprovados                                   |
| Migrations                         | 52, inalteradas                             |

O ensaio em banco testa com as roles `licite_ai` e `licite_core`, sem
superuser/bypass RLS, duas empresas/tenants e dois usuários do mesmo tenant.
Testa JWT real de teste, conflito de UUID simultâneo, mensagens, auditoria,
créditos, replay válido/negado, ausência e exclusão de conversa, atualização
de atividade e exclusão enquanto o provedor simulado atende a chamada.
O Core revalida que a conversa excluída não aparece no histórico nem na lista.

O binário Ruff não está instalado no executor local; o workflow Python
continua exigindo sua execução, sem exceções. As 52 migrations de origem
permanecem byte a byte iguais. O banco local usou a cópia de migrations
para testes do ambiente (sem a criação de pgcrypto indisponível nesse
PostgreSQL local); a CI usará a imagem de migração oficial. Nenhum dado de
produção foi acessado para os testes.

## Publicação segura

1. Fetch/Pull da main antes de aplicar. Confirmar que a revisão aprovada é
   ancestral e que nenhuma alteração externa posterior foi sobrescrita.
2. Aplicar o pacote, revisar o diff, fazer commit/push, aguardar os seis jobs
   do GitHub Actions incluindo o novo ensaio real de isolamento.
3. Verificar backup, espaço e estado de saúde; redeploy gradual **licite-ai**,
   validar a prontidão e só então redeploy **licite-web**. Core não precisa
   ser redeployado por esta entrega (apenas seu teste foi fortalecido).
4. Testar a navegação e sessão do Web após deploy; homologar conversa,
   exclusão e retentativas em ambiente de testes com duas contas fictícias.
   Não usar dados privados de clientes, nem consumir crédito de produção
   para simular uso sem autorização específica.

Esta entrega está validada localmente, mas ainda não foi publicada. A CI
remota e o smoke após o redeploy são os portões de aprovação da versão.
