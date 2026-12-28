# LicitAI Pro — Radar progressivo, conferência documental e inteligência de mercado

Base: pacote completo Evidências e Prazos (Coolify confirmou commit 6064dd6).
Aplicar somente via commit/push e redeploy da Core API antes do Web. Não há migration, alteração de dependências ou nova variável de ambiente.

## Radar

- `GET /editais?facetas=false` retorna lista, total, paginação, indicadores e itens existentes sem esperar refinamento.
- `GET /editais/facetas` usa o mesmo contexto de conta, nichos e perfil; as contagens ignoram a seleção da própria dimensão.
- Facetas com condição idêntica são agrupadas. Se a consulta agrupada falhar, um SAVEPOINT mantém a transação e permite repetir consultas originais.
- Contrato legado de `GET /editais` mantido. O painel pode pedir `resumo=1` para dispensar destaques não usados.
- A tela recusa respostas de filtros antigos, dá feedback de demora e oferece nova tentativa. A coleta intermediária tem limite de frequência; a atualização final não é perdida.
- As opções do catálogo passam a ser carregadas uma vez pela tela, não a cada alteração de filtros. Opções previamente selecionadas continuam preservadas. A pesquisa usa a última lista completa somente para a mesma chave de conta/filtros.
- Logs de consultas lentas e fallback não incluem termos de pesquisa. Não é promessa de tempo específico: medir no banco de produção.

## Documentos PNCP

- Mantidos os limites de 15 MB, PDF/ZIP, HTTPS, origem autorizada, redirecionamentos e 45 segundos por arquivo.
- Duas tentativas no máximo, no mesmo orçamento, somente para falha transitória elegível. HTTP 429 ou Retry-After não dispara nova tentativa imediata.
- Motivos distinguem indisponibilidade, acesso recusado, limite, origem inválida e timeout. Não alega leitura de documento não obtido.

## Conferência de oportunidades

- Em Oportunidades > detalhe > Conferência do edital, consultar a evidência antes de salvar.
- Endpoints GET/POST `/opportunities/:id/checklist-evidencias` conferem papel, tenant e oportunidade. Os itens vêm da leitura do servidor, não do corpo enviado pelo navegador.
- A prévia tem versão de evidências e cobertura. Se mudou, o POST exige nova consulta. Transação e trava na oportunidade evitam duplicação simultânea.
- Checklist operacional, separado da habilitação. Nenhum item é marcado automaticamente ou declarado requisito obrigatório; não altera a Esteira. A lista é um retrato da leitura no momento da gravação e não é atualizada automaticamente em retificação. Consulte o edital integral. Se necessário, revise a lista ou recrie após conferência.
- Utiliza tabelas existentes; sem alteração de schema.

## Inteligência de mercado

- Exibe número de contratos, período e códigos consultados; distingue ausência na amostra, cobertura parcial, falha e fonte não aplicável.
- Mantém resultados anteriores apenas para a mesma consulta e evita atualização quando a consulta está inativa.
- Não infere ausência de concorrentes ou preço de mercado quando a fonte não respondeu.

## Validação e implantação

1. Commit e push manual na main pelo GitHub Desktop.
2. Redeploy CORE API; verificar /health, /ready, logs e SHA. Depois redeploy WEB e verificar SHA e healthcheck.
3. Consultar uma busca por termo, com UF, modalidade, portal, filtros combinados, paginação e limpar filtros. Conferir total e facetas com a consulta integral, e ausência de lista pertencente a outra busca.
4. Abrir edital com leitura disponível, salvar oportunidade de teste, consultar evidências, salvar e marcar manualmente um ponto. Reconsultar; conferir que não duplicou. Confirmar que a habilitação normal continua disponível.
5. Abrir edital com PDF/ZIP falho e verificar diagnóstico; consultar preços e concorrência, inclusive fonte parcial ou indisponível.
6. Medir pelo painel: primeira lista, facetas e catálogo. Não usar tráfego artificial de carga pesada na produção.
7. Se regressão comprovada, rollback do web e API à versão 6064dd6. Não reiniciar banco ou workers.

Testes automatizados e builds locais realizados; integração PostgreSQL real depende de TEST_DATABASE_URL e TEST_ADMIN_DATABASE_URL e fica pendente sem ambiente de teste. Smoke test em produção é obrigatório antes de considerar a nova versão validada. Sem garantia absoluta de zero regressão.
