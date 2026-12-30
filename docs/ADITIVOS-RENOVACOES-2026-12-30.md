# LicitAI Pro — Aditivos, prorrogações e renovações

30/12/2026. Incremento sobre Execução Contratual, commit **f2f5779**
(CI #140, seis jobs aprovados). Base integral de 847 arquivos:
SHA-256 `f35f5958cff0ef5b662eeb89304138fd545ba04bd504598b0405f219d0825832`.

## Escopo e decisões de produto

- O botão **Aditivos e renovações** na carteira de contratos e atas abre
  `/oportunidades/contratos/[id]/alteracoes`. A navegação liga carteira,
  execução e alterações. Registros documentais por instrumento: aditivo,
  prorrogação ou renovação; referência obrigatória única sem distinção de
  maiúsculas/minúsculas (inclusive após cancelamento); descrição, previsão,
  formalização e termos anteriores e novos informados manualmente.
- Valores em centavos, apresentados lado a lado com diferença por documento,
  sem soma entre alterações, sem atualização automática do valor ou vigência
  do instrumento, sem cálculo de saldo, receita, autorização ou faturamento.
  Datas e valores de comparação devem vir em pares ou ambos ausentes.
  Prorrogação exige novo fim posterior ao anterior. Datas civis seguem
  Brasília; formalização informada não pode estar no futuro.
- Situações em análise, formalizado (registro) e cancelado. Somente registros
  em análise podem ser editados; formalização manual torna os termos
  imutáveis. Cancelamento exige motivo, conserva termos e data de formalização,
  registra hora de Brasília na interface e encerra definitivamente o registro.
  Não equivale a cancelamento jurídico. Corrigir documento formalizado por
  cancelamento justificado e novo registro com referência distinta, sem
  sobrescrever o histórico. Anexos/evidências e aprovação formal não fazem
  parte desta entrega.
- Indicadores do instrumento antes dos filtros: total, em análise, formalizados,
  cancelados, previsão ultrapassada, próximos 30 dias corridos e sem previsão.
  Filtros por tipo e situação; paginação de 25 e ordenação estável. Sem criação
  automática de alertas enviados, tarefas, contratos, pagamentos ou cobranças.
- Controle de acesso por tenant, empresa explícita e instrumento pai na API e
  RLS. Administrador sem empresa explícita não ganha acesso transversal.
  Versão otimista e Row Lock nas mutações, transações com auditoria de ações e
  versões sem copiar termos/documentos para a metadata. Trigger de banco
  também bloqueia alterações diretas dos campos formalizados, reabertura,
  mudança de escopo, cancelamento que reescreva termos ou versão inválida;
  timestamps controlados pelo servidor. INSERT por coluna exclui ID, versão,
  timestamps e dados do cancelamento; Core sem DELETE. A exclusão
  administrativa do pai/empresa conserva a semântica de cascade anterior.
- Não há novos serviços, dependências, variáveis ou chamadas de IA. Não há
  preenchimento automático de dados de produção.

## Migration e compatibilidade

`0052_alteracoes_contratuais.sql` é aditiva; cria apenas a tabela nova,
índices, trigger, policies e grants. As 51 migrations anteriores são idênticas
à base. A CI passa a esperar 52 e inclui a verificação de RLS da nova tabela.
A nova tabela começa vazia. Os registros existentes de instrumentos, execução,
oportunidades, cobrança e demais módulos são preservados.

## Validação isolada

| Controle                             | Resultado                                                                                                       |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Core com PostgreSQL real             | 71 arquivos; 1.118 testes aprovados                                                                             |
| Web                                  | 30 arquivos; 110 testes aprovados                                                                               |
| Shared                               | 18 arquivos; 154 testes aprovados                                                                               |
| Total JS/TS                          | 1.382 testes aprovados                                                                                          |
| Core lint e TypeScript build         | Aprovados                                                                                                       |
| Web lint, TypeScript e Next.js build | Aprovados                                                                                                       |
| Contrato de ambiente                 | Aprovado                                                                                                        |
| Upgrade 51 → 52 e repetição          | 93 tabelas preexistentes com contagens e hashes idênticos; tabela nova vazia; RLS ativa e forçada               |
| Backup e restauração de fixture      | 95 tabelas incluindo schema_migrations com contagens e hashes idênticos; 30 registros de alterações preservados |

Os seis testes de integração novos incluem permissões do Core e de outras roles,
escopo sem empresa, empresas de um mesmo tenant e tenants distintos, validações
de valores e datas, data futura inclusive via SQL, referência única, versões
otimistas concorrentes, imutabilidade até via SQL direto, cancelamento preservando
termos, ausência de DELETE, filtros, paginação e preservação do contrato pai.
Os novos testes Web cobrem cálculo e exibição da diferença, datas previstas,
cancelamento no fuso de Brasília, permissões de edição e cancelamento, construção
da rota e validação de resposta da API.

O ensaio HTTP com Core compilado, Web compilado e banco de fixtures restaurado
confirmou as páginas de contratos, execução e alterações (HTTP 200 autenticado),
a resposta do proxy com instrumento e totais coerentes e cache no-store, a
rejeição anônima pela API (401) e o redirecionamento da página ao login.
O ensaio HTTP não substitui interação visual e gravação em homologação.

A instância PostgreSQL descartável não dispunha de pgcrypto; somente na
**cópia temporária de teste** da migration de fundação omitimos a instrução
de criação da extensão. As migrations 0050, 0051 e 0052 foram aplicadas sem
alteração. A CI com imagem pgvector continua obrigatória após o push.
O backup restaurado foi um pg_dump custom de fixtures locais, não os dados
reais de produção. Verificar e restaurar o backup produtivo em instância
independente continua sendo requisito operacional.

## Sequência de publicação

1. Extrair o ZIP sobre main em f2f5779, preservando .git, .env e configurações
   locais. Commit/push e CI integral com seis jobs aprovados.
2. Verificar backup atual e restauração separada. Não restaurar sobre produção.
   Cópia local não substitui backup externo.
3. Publicar migrations e confirmar 0052; publicar Core e sua readiness;
   depois Web e sua readiness/diagnóstico. Testar com empresa autorizada.
4. Não gravar alterações fictícias em produção. Usar homologação para
   formalização/cancelamento de teste e evidenciar a trilha.
5. Se houver falha, interromper rollout, voltar ao código anterior aprovado
   e preservar a tabela e os registros; não reverter dados destrutivamente.

## Próxima evolução

Obrigações contratuais: responsáveis, evidências autorizadas, datas de execução,
estado e histórico, alertas de prazo e carteira por empresa. Evolução posterior:
vínculos documentais de aditivos com evidências, revisão explícita dos termos
vigentes, projeções financeiras separadas de valores efetivamente realizados,
painel da carteira contratual. Sem inferência automática de validade jurídica
ou movimentação financeira.
