# LicitAI Pro — Gestão pós-vitória: contratos e atas

30/12/2026. Incremento sobre Carteira Gerencial (commit 8188573, CI nº 138
aprovada). O código inicial foi comparado byte a byte com os 831 arquivos do
pacote anterior, SHA-256
`91838bf43a871523fb88ef25e3f99b3b0a33d22655bd64aa03b42b1649dd0fe9`.

## Escopo entregue

- Página `/oportunidades/contratos`, acessível pelo botão **Contratos e atas**
  do pipeline. No detalhe de uma oportunidade, painel opt-in **Ver instrumentos**.
  O pipeline, a carteira, as análises, os prazos e as demais ações legadas
  conservam seus contratos de API. O painel do detalhe só consulta quando aberto.
- Cadastro explícito de contratos e atas, com número/referência, objeto,
  situação registrada (formalização, vigente, encerrado, cancelado),
  datas civis de início e fim, valor informado em centavos inteiros opcionais
  e observações. Não se preenche valor automaticamente a partir de estimativa
  ou proposta; um ganho registrado não comprova contratação, homologação,
  assinatura, pagamento ou receita.
- Criação permitida exclusivamente a partir de uma oportunidade marcada como
  ganha e da empresa identificada na sessão. A criação obtém bloqueio
  compartilhado sobre a oportunidade para evitar mudança concorrente da etapa.
  Duplicidade do tipo/número na mesma oportunidade é rejeitada; edição concorrente
  usa um número de versão e bloqueio de linha, devolvendo 409 em conflito.
  A oportunidade continua com a etapa que estava registrada. A exclusão legada
  da oportunidade preserva o instrumento com vínculo nulo, título e órgão
  copiados no momento do cadastro. O instrumento não tem endpoint de exclusão;
  encerramento e cancelamento são registros explícitos.
- Consolidação paginada (25 registros), filtros de tipo/situação e contagem
  do escopo completa, em uma consulta PostgreSQL, com ordem determinística
  por atualização e ID. Indicadores de instrumentos vigentes registrados,
  formalização, fim ultrapassado, fim até 30 dias corridos e fim não informado,
  comparados à data civil de Brasília. Os indicadores não inferem nem alteram
  a situação jurídica ou contratual. Não representam notificação automática.
- API com escopo estrito do tenant **e da empresa explícita da sessão**,
  mesmo para administração do tenant. Sessão sem empresa identificada não
  recebe registros nem pode cadastrar; aluno/mentor não recebem permissões
  operacionais. A nova rota fica sob o prefixo antigo do pipeline e respeita
  os bloqueios de acesso desse recurso. RLS forçada, roles específicas,
  ausência de grant DELETE, origem e escopo não editáveis pelo Core.
  Auditoria de criação/atualização sem copiar valor, objeto ou observações
  para a metadata de auditoria. Respostas privadas e sem cache.
- Sem automação de contratação, pagamento, cobrança, ingestão de contratos,
  upload de documentos ou execução de atos. A próxima etapa poderá incluir
  entregas, medições, aditivos, responsáveis, recebimentos, documentos e alertas
  agendados, com segregação de valores previstos/realizados e registros auditáveis.

## Alteração do banco

A migration `0050_instrumentos_contratuais.sql` cria uma tabela vazia, três
índices, policies RLS, FKs e grants. Não modifica as 49 migrations anteriores,
nem popula, converte ou remove linhas das tabelas existentes. O fluxo de
migrations e o marcador de versão do Core passam a esperar 50 migrations.
O teste da CI confere o total e RLS ativa/forçada na nova tabela. Não se alteram
dependências, configuração de ambiente, Site, ingest, Python ou lockfile.

## Validação local isolada

| Verificação                          | Resultado                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------- |
| Core com PostgreSQL real descartável | 69 arquivos, 1.106 testes aprovados                                                      |
| Web                                  | 28 arquivos, 101 testes aprovados                                                        |
| Shared                               | 18 arquivos, 154 testes aprovados                                                        |
| Total JavaScript/TypeScript          | 1.361 testes aprovados                                                                   |
| Core lint / TypeScript build         | aprovados                                                                                |
| Web lint / TypeScript / build        | aprovados; 95/95 páginas                                                                 |
| Contrato de ambiente                 | aprovado                                                                                 |
| Caminho 49 → 50 e repetição          | aprovados                                                                                |
| Upgrade de cópia local populada      | 91 tabelas antigas com contagens/hashes idênticos; nova tabela vazia e RLS ativa/forçada |

Sete cenários de integração novos verificam autorização e ausência de empresa,
cadastro condicionado à vitória, duplicidade, validação de campos, preservação de
etapa, versionamento otimista, atualização concorrente real, isolamento entre
tenants e duas empresas do mesmo tenant, RLS e grants por consulta direta com
role licite_core, paginação e datas, preservação pós-exclusão da oportunidade.
Quatro testes Web cobrem conversão exata de valor, datas civis e alertas,
proteção de página/API e diferenciação entre resposta vazia/indisponível.

As migrations locais usaram cópia de teste dos 49 arquivos anteriores na qual
somente a instrução de criação da extensão pgcrypto indisponível no ambiente
local foi omitida. A 0050 foi aplicada sem alteração. A CI nº 138 do commit
anterior passou com as migrations originais. A nova CI integral, incluindo
caminho oficial do PostgreSQL/pgvector, permanece obrigatória.

A comparação de dados foi feita num **clone local de fixtures**, não no banco de
produção. A repetição do migrador não alterou os hashes dessas tabelas. Não houve
criação de contratos ou execução da 0050 em produção nesta entrega.

## Publicação segura após o novo push

1. Confirmar que a main ainda corresponde ao commit 8188573. Extrair o pacote
   sobre o repositório Git, preservando `.git`, `.env` e os arquivos locais.
2. Commit/push; aguardar todos os jobs da nova CI (inclusive 50 migrations e RLS).
   Não iniciar deploy se algum teste não passar.
3. Antes de executar a migration em produção: verificar backup atual e
   restauração em ambiente separado. Confirmar a disponibilidade do mecanismo
   de migrations e de capacidade/recursos. Não restaurar sobre o banco ativo.
4. Implantar primeiro o recurso de migrations, confirmar `0050_instrumentos_contratuais.sql`
   aplicada, verificar as 50 migrations e o estado do banco. Só depois publicar
   Core, confirmar readiness, publicar Web e verificar readiness/diagnóstico.
5. Conferir a nova tela, carteira, agenda e demais painéis com sessão real;
   validar fluxos com dados de homologação e contas independentes. Não criar
   contratos fictícios em produção, não inferir valores.
6. Se houver falha após a migração, interromper o rollout e republicar o código
   aprovado anterior de Core/Web. A nova tabela não precisa ser removida.
   Se já houver instrumentos cadastrados, preservá-los; nenhuma operação
   destrutiva deve ser usada como rollback de código.

A gestão de contratos é um registro operacional da empresa e não comprova o
estado jurídico de um instrumento público. Conferir documentos e fonte oficial
antes de tomar decisões.
