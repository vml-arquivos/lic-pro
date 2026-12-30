# LicitAI Pro — Execução contratual: entregas, medições e recebimentos

30/12/2026. Incremento sobre Gestão Contratual, commit **a07a0f3**
(CI #139, seis jobs concluídos com sucesso). O ZIP base foi recuperado
por versão e comparado byte a byte com os 839 arquivos locais. SHA-256
`a3175b59d1ff74c7fe7cfccef361c30f3d0abb404c793c7fdf8dc585ab4685f3`.

## Escopo e decisões de produto

- O botão **Execução** da lista de contratos e atas abre a página
  `/oportunidades/contratos/[id]/execucao`. O instrumento continua separado
  do resultado do processo licitatório. A página não dispara operações de
  execução de contrato, faturamento, cobrança, pagamento ou conciliação.
- Registros manuais de entrega, medição e recebimento: descrição, referência
  opcional, valor informado opcional, data prevista opcional, situação
  (previsto, realizado, cancelado), data realizada obrigatória somente quando
  realizado. Recebimento realizado exige referência e valor positivo.
  Data realizada futura é recusada pelo Core com a data civil de Brasília.
- O valor informado é inteiro em centavos; a consolidação inclui somente
  recebimentos realizados, somados no PostgreSQL e retornados como string
  decimal para exibição exata, mesmo acima do limite seguro de inteiros JS.
  Não soma entregas/medições nem valores previstos/cancelados; zero registros
  aparece como ausência de recebimentos, não como receita ou saldo confirmado.
- Indicadores prévios aos filtros: previstos, realizados, cancelados
  (retorno da API), datas previstas ultrapassadas, até sete dias corridos,
  previstas sem data e recebimentos manuais. Sem alterações automáticas do
  estado jurídico do contrato ou criação de tarefas/notificações.
- Consulta de 25 registros por página, filtros de tipo/situação e ordem
  determinística por atualização e ID. Cada consulta obtém os metadados do
  instrumento e indicadores em um único snapshot PostgreSQL.
- Instrumentos encerrados, cancelados ou em formalização podem receber registros
  históricos/previstos, com aviso explícito: o cadastro não autoriza execução.
  Edição usa versão inteira e bloqueio de linha; referências declaradas
  duplicadas no mesmo tipo/instrumento retornam 409. A interface bloqueia
  submissões concorrentes na mesma sessão. Não há DELETE do registro via API
  ou grant de serviço; cancelamento é registrado manualmente.
- Controle de acesso por tenant e empresa explícita, inclusive administração
  do tenant. Parent ID conferido tanto no Core quanto pela RLS. A empresa,
  tenant, vínculo com pai e datas de criação são imutáveis pelo Core;
  nenhuma role de IA, ingest, bid ou realtime recebe acesso à nova tabela.
  Auditoria de ações e versões, sem copiar descrições, referências, datas ou
  valores para a metadata. Não é um ledger financeiro imutável nem histórico
  de cada versão dos campos: edições são registros operacionais corrigíveis.
- Conserva a origem histórica quando a oportunidade é removida. Sem
  preenchimento artificial de produção, novos serviços, dependências,
  mudanças de variáveis de ambiente ou chamadas de IA paga.

## Migration e compatibilidade

`0051_execucao_contratual.sql` cria uma tabela vazia, FKs, três índices,
policies e grants. Preserva as 50 migrations anteriores byte a byte, código
dos serviços não afetados e os contratos das APIs legadas. A CI passa a
esperar 51 migrations e verifica RLS habilitada e forçada nas tabelas
0050 e 0051. A exclusão administrativa de empresa/instrumento (não exposta
pela nova API) conserva a semântica de cascade; a exclusão de oportunidade
não elimina contrato nem execução.

## Verificação local isolada

| Controle                              | Resultado                                                            |
| ------------------------------------- | -------------------------------------------------------------------- |
| Core com PostgreSQL real              | 70 arquivos; 1.112 testes aprovados                                  |
| Web                                   | 29 arquivos; 105 testes aprovados                                    |
| Shared                                | 18 arquivos; 154 testes aprovados                                    |
| Total JS/TS                           | 1.371 testes aprovados                                               |
| Core lint, TypeScript build           | Aprovados                                                            |
| Web lint, TypeScript e Next.js build  | Aprovados; 95/95 estáticas geradas e nova rota dinâmica confirmada   |
| Contrato de ambiente                  | Aprovado                                                             |
| Caminho 50 → 51 e repetição           | Aprovados; nova tabela vazia; RLS ativa/forçada                      |
| Upgrade de clone de banco populado    | 92 tabelas anteriores com contagens e hashes idênticos               |
| Backup e restauração de fixture local | 94 tabelas incluindo schema_migrations, contagens e hashes idênticos |

A suíte nova cobre autenticação, isolamento em dois tenants e duas empresas
do mesmo tenant, permissões diretas do banco, validação temporal e monetária,
duplicidade, ausência de exclusão, conflito de versões simultâneas, agregação
exclusiva de recebimentos realizados, paginação e preservação da oportunidade.
A Web testa bloqueio de rota, precisão monetária, datas civis e distinção
entre vazio e indisponível.

A instância PostgreSQL descartável não dispunha de pgcrypto; na **cópia
temporária de teste** usada para as migrations anteriores foi omitida somente
a instrução de criação da extensão. As 0050 e 0051 foram aplicadas sem
alteração. A pipeline GitHub utiliza a imagem de produção pgvector; sua
aprovação é obrigatória após o push. O ensaio de restauração foi pg_dump
custom/pg_restore em banco isolado local de fixtures, não o backup real
de produção. Sem dados de produção no teste.

## Sequência de publicação

1. Extrair o ZIP sobre o repositório main no commit a07a0f3, preservando
   .git, .env e configurações locais. Commit/push e aguardar CI integral.
2. Verificar backup atual e capacidade de restauração em instância separada;
   não restaurar sobre produção. Backup local não substitui cópia externa.
3. Executar recurso de migrations; confirmar 0051 e total 51. Verificar
   ausência de erros e estado dos serviços. Depois Core e sua readiness,
   depois Web e sua readiness/diagnóstico.
4. Testar o novo botão e a página com sessão de empresa e dados reais
   autorizados; utilizar ambiente de homologação para gravações de teste.
   Não criar entregas/medições/recebimentos fictícios em produção.
5. Em caso de falha, interromper rollout, preservar os registros, retornar
   ao código anterior aprovado do Core/Web. Não remover a tabela nova.

## Próxima evolução

Controle de aditivos, alterações de vigência e renovações documentadas,
com trilha temporal própria e comparação entre os termos originais e os
registrados; responsáveis, evidências, obrigações e prazos de execução;
painel de carteira contratual com alertas e consolidação por empresa.
Nenhuma ação deve inferir validade jurídica, contratação ou pagamento.
