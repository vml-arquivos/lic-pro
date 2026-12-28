# LicitAI Pro — etapa de transformação SaaS: identidade e privacidade

## Base e limites

A etapa parte do pacote completo de 28/12 e da revisão `e196ba7` da main, homologada em
produção com a migration 0049. A alteração atual foi feita localmente e não foi enviada ao
GitHub nem implantada. Antes de copiar o pacote, compare a main: se houver novos commits,
reconcilie as mudanças, preserve `.git`, `.env`, segredos, dados e configurações locais.

Não há migration 0050, alteração de schema, dependência nova, preço, contrato, cota, chamada
paga ao provedor ou ajuste de credencial nesta entrega.

## Melhorias

- Core API: antes de executar qualquer rota autenticada com banco configurado, verifica por
  RLS se o usuário existe no tenant do token, está ativo e mantém o papel do token. Se não,
  responde 401 `session_revoked`; se a consulta falhar, responde 503 `session_unavailable`
  sem executar a rota. Não altera o fluxo público de login, convite, recuperação ou pagamento.
  Um papel alterado exige novo login. A consulta adicional usa a pool existente: monitorar
  latência e capacidade antes de alta concorrência; requisições já em andamento não são
  canceladas, nem a alteração revoga permanentemente todos os JWTs após reativação.
- Proxy público do Hexa/Reader: antes de enviar qualquer chamada à IA, inclusive clientes
  antigos que usam Bearer sem escopo, verifica a mesma credencial no Core. Sem sessão válida,
  sem comunicação com o Core ou sem configuração do Core, não encaminha a chamada ao provedor.
  A IA continua privada; a validação direta do JWT dentro do serviço Python não foi modificada.
- Comparação de editais: Radar, Pregões e Análise guardam a seleção por escopo autenticado
  de sessão, empresa, usuário, área e papel. A seleção de outro escopo não é lida. A chave
  antiga sem proprietário não é migrada; seleções anteriores podem precisar ser refeitas.
  A memória da busca e do perfil usa o mesmo escopo, preservando a busca de volta na sessão.
- Saída da conta: apaga somente caches transitórios da aba atual (Radar, comparação e
  análises em cache), após sucesso do logout. Não apaga preferências, rascunhos de proposta
  explicitamente salvos, chaves de recibos idempotentes nem informações no banco.
  Dados já exibidos em outra aba ou origem não podem ser recolhidos. Salve/exporte análises
  e propostas necessárias antes de sair; relatórios que só existiam no cache deixam de ficar
  disponíveis. A proteção não substitui a segurança do dispositivo.

## Evidência e publicação

- A versão anterior está em produção com os quatro painéis e os 12 recursos em execução.
  Uma chamada real ao Hexa foi homologada: 1 operação/1 crédito/1 chamada, 2.229 tokens
  reportados, sem operação pendente. Esta entrega não repete essa chamada.
- No ambiente local descartável, os testes da API usam PostgreSQL com a role licite_core e
  banco recém-migrado, incluindo duas empresas independentes, token de conta revogada e
  token com papel obsoleto. Os testes de análise e alertas usam contas reais distintas
  para aluno e mentor em vez de simular um papel que não existe na base.
- Web: testes de comparação multi-sessão, saída seletiva, proxy com sessão inválida,
  indisponibilidade do Core e encaminhamento correto da chave de idempotência.
- Use a CI oficial no commit novo. Se ficar verde, redeploy do Core primeiro, depois Web.
  Não é necessário redeploy de migrate, IA, ingestão, Redis, PostgreSQL ou site.
  Verificar as versões e `/ready`, quatro painéis, comparação, continuidade do radar e
  acesso de conta válida. Desativar conta de homologação e verificar rejeição sem chamadas
  pagas. Caso falhe, interrompa e reimplante os recursos anteriores de forma coordenada.

## Critérios restantes para abertura comercial

| Frente                    | Situação e ação antes da abertura                                                                                                                                                                                                                                             |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Isolamento                | CI e testes locais cobrem RLS e permissões; homologar os quatro papéis e dois tenants em ambiente separado, com e-mails de teste autorizados.                                                                                                                                 |
| Planos e créditos         | Três planos estavam desativados. Definir limite comercial de operações por plano, preço e política de teste; validar snapshots, cotas zero, esgotamento e renovação. Manter desativados até aprovação.                                                                        |
| Cobrança                  | Validar gateway configurado em sandbox (assinatura, webhooks, pagamento, atraso, cancelamento, reembolso e não duplicação); não cobrar valores reais de teste.                                                                                                                |
| E-mail                    | Confirmar SMTP, remetente autenticado e entrega de verificação, convites e recuperação. Não abrir cadastro sem isso.                                                                                                                                                          |
| Backup                    | Há backup local de 51,82 MB em produção com rotina diária, retenção 3 cópias/7 dias. Configurar destino externo autorizado e testar restauração em banco novo, nunca sobre o banco de produção.                                                                               |
| Servidor                  | Confirmar a identidade da nova chave SSH pelo console independente do provedor. Não aceitar a chave simplesmente para remover o aviso.                                                                                                                                        |
| Operação e escala         | Medir latência, conexão da pool, tráfego e crescimento de dados (em homologação); alertas de erro, falhas de dependências, fila, custo e disponibilidade. Definir metas de recuperação RPO/RTO.                                                                               |
| Privacidade e jurídico    | Revisar termos, privacidade, transparência de uso de IA, retenção e atendimento de direitos LGPD. Aprovação jurídica não é produzida automaticamente pelo código.                                                                                                             |
| Inteligência e automações | Evoluir progressivamente a Hexa por empresa: perfil, ranking com evidências, análise documental, concorrência, custos e plano de ação. Ações que alterem dados ou vinculem a empresa exigem confirmação, permissões e trilha de auditoria. Não automatizar lances em portais. |

## Roteiro de homologação (sem custo desnecessário)

1. CI completa na main; registrar hashes, imagens anteriores e backup.
2. Em ambiente isolado, autenticar admin da plataforma, duas empresas, operador, aluno e
   mentor; tentar ler, alterar e exportar recursos privados cruzados (deve bloquear).
3. Verificar que desativar a conta rejeita seu token ainda não expirado; mudar o papel e
   exigir novo login. Conferir que outras contas continuam funcionando.
4. Em uma aba, escolher editais em uma conta e abrir Análise; trocar conta/área e verificar
   que as escolhas não são reaproveitadas. Conferir rascunho explícito da Mesa e logout.
5. Confirmar estado de produção, testes por perfil e logs. Para o Hexa, aproveitar a
   evidência anterior de consumo. Teste pago adicional apenas com autorização e necessidade.
6. Iniciar venda/cadastro somente depois dos critérios comerciais operacionais aprovados.

**Resultado pretendido:** próxima versão com segurança multiempresa reforçada, sem mudar
a operação comercial atual. Não é uma certificação de produção comercial irrestrita.

## Evidências da validação desta entrega

- Core: 66 arquivos de teste, 1.075 testes aprovados, build, lint e TypeScript aprovados.
- Web: 24 arquivos de teste, 87 testes aprovados, build (94/94 páginas), lint e TypeScript
  aprovados. Total: 1.162 testes nos dois serviços alterados.
- Formatação e contrato de variáveis de ambiente aprovados; sem alteração nas 49 migrations.
- PostgreSQL local descartável: backup em formato custom e restauração em outro banco,
  com 49 migrations, dois usuários fictícios e RLS forçada. Não é uma restauração de
  backup de produção. O ensaio usou uma cópia local das migrations, omitindo apenas o
  CREATE EXTENSION pgcrypto indisponível no ambiente; os arquivos de origem permanecem
  idênticos. A CI oficial deverá rodar as migrations originais.
- A versão de pnpm disponível no ambiente tentou reinstalar dependências e não concluiu
  o processo sem terminal interativo. Os testes, builds e verificações foram executados
  com os binários das dependências já instaladas. A instalação congelada e a CI completa
  precisam passar no novo commit antes do deploy.
