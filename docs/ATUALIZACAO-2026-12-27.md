# LicitAI Pro — pacote de estabilização de 27/12/2026

**Status:** candidato à publicação. Homologação em banco isolado e backup recuperável são bloqueios obrigatórios antes do redeploy. Não foi publicado em produção.

## Base e integridade

- ZIP original recebido: `lic-pro-main.zip`.
- Commit de origem indicado pelo comentário do ZIP: `1bd076f0ba2e8cb0dbaa4fde6da30c45ee4158b0`.
- O último deploy bem-sucedido observado para a API central no Coolify era `2696e25`. Portanto, não se deve supor que os containers existentes executam a mesma versão do ZIP.
- Não houve acesso de escrita ao GitHub, alteração de migrations, banco, credenciais, domínios, planos ou serviços em produção.
- As 47 migrations existentes são preservadas. A checagem do CI foi ajustada de 46 para 47. Lockfile e versões das dependências preservados.
- O ZIP de entrega mantém a árvore completa original, mais as correções e testes. Não inclui dependências instaladas, caches, builds, configuração local nem backups.

## Alterações e limites

| Área               | Modificação                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Radar              | Preserva modo sem perfil ao buscar/limpar e ao reabrir buscas salvas; reinicializa controles ao mudar a URL; o modo livre da plataforma não altera o escopo de papéis restritos.                                                                                                                                                                                                             |
| Compatibilidade    | Baseia a nota nos nichos e preferências efetivas da conta. Se não há critério sobre objeto, item ou palavra de interesse, não apresenta uma nota de aderência. Não é probabilidade de sucesso.                                                                                                                                                                                               |
| Buscas e alertas   | Preserva escolhas múltiplas; evita filtros conhecidos inválidos; ao salvar o mesmo nome, a regra de alerta recebe os filtros novos sem mudar canal, horário, frequência ou destinatários. Buscas antigas incorretas precisam ser revisadas e salvas novamente; não foram alteradas em massa.                                                                                                 |
| Consultas ativas   | Alinha visualização dos registros permitidos à tela de buscas salvas e usa janela real de 24 horas. Continua usando os filtros autorizados no servidor.                                                                                                                                                                                                                                      |
| Leitura jurídica   | Diferencia garantia adicional e contratual, dispensa/condição de amostra, exclusividade, consórcios e alternativas à vistoria. Cláusulas distintas são marcadas para revisão. Ausência de evidência não significa ausência de exigência.                                                                                                                                                     |
| ZIP e cobertura    | Lê PDFs armazenados em ZIP simples em memória, com CRC e limites de tamanho/quantidade. Não extrai para disco, não segue redirecionamento externo ao PNCP. Arquivos não processados e páginas ilegíveis são indicados. ZIP64, ZIP criptografado, Office, outros formatos e OCR completo continuam fora do escopo. Mantém limites da leitura automática; a fonte oficial continua necessária. |
| Hexa               | Contextualiza cobertura das fontes, preserva até 30 fatos documentais na coleta de contexto e orienta o modelo a verificar valor, trecho e página; reforça que documento é dado, não instrução. Não garante resposta correta do modelo ou substitui revisão especializada.                                                                                                                   |
| Quadro e relatório | Mostra leitura parcial e evita interpretar amostra facultativa/dispensada como obrigação ou múltiplos itens como julgamento necessariamente por item.                                                                                                                                                                                                                                        |
| PNCP               | Retry-After em segundos/data, espera maior para 429, pausa compartilhada dentro da rodada, parada quando limitação persiste e espera na coleta agendada. Registra limite de páginas como incompletude. Sem checkpoint durável novo; não garante que a fonte externa responda ou que a coleta fique completa.                                                                                 |
| Concorrência       | Quando consulta bem-sucedida pelo CNPJ não traz dados, pode usar o nome conhecido vindo da pesquisa de assunto; mantém CNPJ exato como filtro e sinaliza amostra. A consulta detalhada de CPF não é disponibilizada. Falhas na origem ainda podem acontecer.                                                                                                                                 |
| Site/CI            | Correção equivalente de sanitização NUL para satisfazer ESLint, sem alteração visual; CI conta 47 migrations.                                                                                                                                                                                                                                                                                |

## Gate obrigatório: zero regressões conhecidas

Verificações realizadas na cópia isolada, sem banco de produção:

- 1.037 testes TypeScript aprovados nos cinco módulos executados por diretório; 219 testes dependentes de PostgreSQL não executados.
- 64 testes Python da IA aprovados; Ruff e Mypy aprovados.
- Casos adicionais focados em leitura, cache e relatório aprovados após os últimos ajustes.
- TypeScript, formato e lint verificados. Builds de produção locais do painel (94 páginas geradas) e site (20 páginas geradas) concluídos. Repetir no CI com o ambiente alvo.
- Nenhum teste novo em produção e nenhuma geração nova de IA foi disparada.
- Não se pode afirmar ausência absoluta de regressão: falta execução do CI com PostgreSQL 16/pgvector, testes de permissão/isolamento, smoke tests dos papéis e validação da infraestrutura.

## Antes de enviar pelo GitHub Desktop

1. No Coolify, confirmar o backup recente e restaurável da base ativa e espaço livre atual. O banco ligado à API é `licite-db-pgvector`, base `licite_comigo`.
2. Ambos os recursos de banco exibiam zero agendamentos e zero execuções de backup no Coolify. Pode existir backup externo, mas não foi confirmado.
3. A manutenção registrou 44% de disco ocupado em 27/12 às 00:00 UTC (26/12 às 21:00 em Brasília), aproximadamente 21 horas antes da vistoria. As métricas ao vivo estavam desabilitadas; a capacidade presente não foi comprovada. O terminal exibiu aviso de alteração de chave SSH. Confirmar a identidade do servidor por um canal confiável antes de usar o terminal; não ignorar o alerta nem apagar chaves.
4. A limpeza automática é diária e estava configurada para eliminar imagens antigas. Confirmar possibilidade de rollback e preservar versão anterior; a limpeza pode impedir rollback por imagem. Não foi alterada a política global.
5. Confirmar a branch de produção e se o deploy automático ao push está habilitado. Não enviar à branch que publica automaticamente antes dos itens 1–4 e do CI. Preferir branch de homologação.
6. Abrir o repositório local no GitHub Desktop, executar Fetch origin e conferir que não há alterações pendentes de outra pessoa. Conferir a base: se o HEAD não corresponder ao ZIP original, integrar as alterações por comparação em vez de sobrescrever versões mais novas.
7. Extrair a pasta `lic-pro-main` do ZIP. Copiar o conteúdo para a raiz do repositório local; não apagar a pasta `.git`, não substituir `.env` real. Usar a lista de mudanças do GitHub Desktop para conferir o escopo.
8. Criar commit com o resumo de `COMMIT.txt` e publicar primeiro numa branch segura. Verificar execução do pipeline com PostgreSQL. Só promover após resultados verdes e aprovação do backup.

## Redeploy e smoke tests

Após as condições de segurança estarem satisfeitas, confirmar o hash novo no Coolify e publicar em sequência:

1. `licite-core-api`: esperar Running e health/ready; conferir logs. Nova leitura documental usa assinatura v3, de forma que resultados anteriores sejam recalculados sem apagar todo o cache.
2. `licite-ai`: esperar saúde e analisar um único edital conhecido, com autorização para eventual crédito/custo. Usar evidências e cobertura.
3. `licite-web`: esperar saúde. Abrir os quatro painéis e testar com contas reais de cada papel conforme autorizações. O site institucional não precisa redeploy por esta alteração de sanitização equivalente.
4. Não executar nem redeployar `licite-migrate` por esta atualização, pois não há migration nova. Não reiniciar PostgreSQL, RabbitMQ ou workers de ingestão legados indiscriminadamente.

Checar o edital DNIT usado na auditoria: exclusividade, possibilidade de consórcio, garantia adicional de 85% como condição, visita substituível, ausência de prova de amostra e endereço não confundido com pagamento. Conferir o PDF oficial e anexos; este ZIP inclui regressões sintéticas, não a cópia da documentação pública do edital.

Validar radar: modo livre, busca cadeira, limpar filtros, voltar, filtros salvos, paginação, exportação, nichos de colaborador. Conferir buscas salvas e consultas ativas; testar alertas em conta de homologação, inclusive quando a busca é salva novamente. Conferir concorrentes por assunto/CNPJ com o mesmo fornecedor; validar dados e fonte, não totalizar amostra como todos os contratos. Observar coleta PNCP por pelo menos uma rodada completa, especialmente 429, quantidade de páginas, datas e retomada.

## Reversão

Se houver qualquer erro novo, interromper a sequência de deploy, registrar o serviço e log. Usar rollback para imagem anterior **somente se a imagem foi mantida** ou voltar o commit anterior e reconstruir. Não restaurar o banco inteiro para um erro de código sem avaliar impacto em dados novos. Não apagar cache global; não alterar chaves, dados de cliente ou permissões para contornar falhas.

## Pendências fora do pacote

Configuração de SMTP e pagamento deve ser homologada com as credenciais do provedor escolhido inseridas no ambiente privado. Não se deve habilitar compra, envio real ou trial antes de verificar os fluxos. Testes de todos os perfis com PostgreSQL real, OCR/Office, observabilidade da infraestrutura, indicadores de coleta/mercado e expansão de produto permanecem para a próxima etapa.
