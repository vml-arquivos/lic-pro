# LicitAI Pro — Central de prioridades de gestão e acompanhamento

29/12/2026. Incremento sobre o pacote anterior de confiabilidade e central operacional
(d45aa8b, GitHub Actions CI nº 136: seis jobs aprovados). A cópia de trabalho foi comparada
byte a byte com os 819 arquivos do ZIP anterior, SHA-256
`793696311f2e45f6e1ad7066f2cccd556947bcd8858599b0e2fed72535dd38b3`.

## Entrega

- Central de prioridades no pipeline e na agenda, somente leitura dos registros operacionais
  existentes. Mostra total de prazos e tarefas em aberto, vencidos (inclusive antigos),
  próximos 7 dias, tarefas de prioridade alta/urgente fora dessa janela e tarefas sem data.
  Datas de vencimento são comparadas ao relógio do banco; o período é de 168 horas corridas,
  não dias úteis. A data de atualização e os destaques usam horário de Brasília.
- Novo GET `/agenda/prioridades`: uma consulta agregada, com filtros de tenant e empresa
  autenticados, policies RLS existentes e autorização das mesmas áreas de operação.
  Contagens integrais do escopo e até 10 registros por grupo; grupos de destaque exclusivos
  (vencido, próximo, prioritário). Tarefas sem data também são contabilizadas, podendo
  coincidir com o grupo prioritário. Cada grupo tem ordenação determinística.
  Itens concluídos/cancelados ficam de fora; prioridade alta/urgente sem vencimento
  entra no grupo prioritário. Vínculos de oportunidade exigem o mesmo tenant e empresa.
- Agenda padrão mantém o contrato e o período anterior; novo filtro opt-in
  `/agenda?somente_atrasados=true` inclui todos os vencimentos em aberto, sem recorte
  inferior de dias. Até 500 por tipo, do mais antigo ao mais recente, com aviso
  quando o teto é atingido. O estado histórico `atrasado` também é considerado
  no novo filtro se a data tiver passado. A lista de tarefas sem data continua
  na agenda padrão.
- A interface impede exibir dados de outro filtro em uma troca rápida e rejeita
  a visualização nova caso um Core anterior não confirme o filtro. O fluxo
  padrão continua disponível. Atualização da central após ações da agenda.
- Os mesmos botões e rotas de conclusão, criação, edição e remoção permanecem.
  Não há decisão automática de participar, alteração de prazo, contratação ou cobrança.
- Nenhuma migration, dependência, configuração de gateway ou regra de permissão mudou.
  A central utiliza registros existentes; não inicia análises pagas nem cria dados de teste
  na produção. Não substitui a leitura de fonte oficial nem garante habilitação.

## Validação da nova entrega (ambiente isolado)

| Verificação                          | Resultado                           |
| ------------------------------------ | ----------------------------------- |
| Core com PostgreSQL real descartável | 67 arquivos, 1.094 testes aprovados |
| Web                                  | 26 arquivos, 93 testes aprovados    |
| Shared                               | 18 arquivos, 154 testes aprovados   |
| Total JavaScript/TypeScript          | 1.341 testes aprovados              |
| Core lint e build                    | aprovados                           |
| Typecheck Web e lint                 | aprovados                           |
| Build Web                            | 94/94 páginas geradas               |

Cinco novos cenários de integração verificam contagens e ordenação, limite por grupo,
acesso por perfil, tenants e duas empresas do mesmo tenant, vínculo incompatível,
preservação da agenda anterior, filtro de vencidos inclusive estado histórico, conclusão
e lista acima de 500 registros. Quatro testes Web cobrem URL legada, compatibilidade
com Core anterior, resposta incompleta e seleção/recarga concorrentes. As 49 migrations
originais não foram modificadas. No PostgreSQL local, somente a instrução que cria
a extensão pgcrypto indisponível foi omitida em cópia de teste; a CI oficial nº 136
validou o caminho de migrations original. Dependências instaladas previamente foram
reutilizadas; a instalação congelada foi validada pela CI nº 136, não foi novamente
homologada para este novo commit. Python, Site, RabbitMQ, infraestrutura e lockfile
permanecem inalterados; a futura CI integral continua obrigatória.

## Publicação segura da nova entrega

1. Confirmar que a main continua em d45aa8b ou reconciliar alterações posteriores.
   Extrair o ZIP sobre o repositório Git, preservando .git, .env e arquivos locais.
2. Fazer commit/push pelo fluxo habitual; esperar todos os seis jobs da nova CI.
3. Deploy Core antes do Web, sem migration. Confirmar `/ready`, depois Web
   e `/api/diagnostico`. Conferir quatro painéis, pipeline, agenda padrão, novo
   filtro, dados vazios, registros de homologação e isolamento de empresas.
4. Se houver regressão, restaurar os deploys anteriores de Core/Web e verificar
   prontidão. Nenhuma alteração de esquema é necessária para rollback.
5. O limite de 500 registros da lista detalhada e o limite de 10 por grupo são
   explícitos; futura paginação da fila de trabalho e teste de carga são recomendados.
   Backup externo com restauração, gateway sandbox, RBAC com sessões independentes
   em homologação e módulos de contratos seguem pendentes.
