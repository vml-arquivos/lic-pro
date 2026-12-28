# Hexa | Créditos e repetição de pedidos | 28/12/2026

## Situação

Candidato local para homologação. Base de referência da main e do último deploy de web e IA
`f055b740e9134768f8a61d241728140fdc897614`. O código de partida é o pacote completo anterior
que deu origem ao push de 24 arquivos. Não houve novo checkout do remoto neste ciclo.
Não foram feitos commit, push, migration em produção ou deploy. A entrega anterior continua
documentada em CONTINUIDADE-2026-12-28.md.

## Como o consumo funciona

1. Chat, análise de edital, diagnóstico e Reader enviam um UUID no cabeçalho Idempotency-Key. O proxy o encaminha para a IA. Clientes antigos sem chave mantêm o contrato e recebem uma operação independente em cada chamada.
2. A IA valida a sessão e mantém o limite de requisições por minuto. Uma repetição ainda pode receber 429 temporário. O banco usa a chave composta por tenant, usuário e UUID, com assinatura do conteúdo, rota, papel, empresa e painel. Uma chave com conteúdo diferente retorna 409.
3. A transação bloqueia a cota do tenant, soma uso confirmado e reservas válidas do mês e cria a reserva. A chamada externa ocorre fora da transação. O serviço não prende conexão durante a geração.
4. A resposta válida e a atualização de uso são confirmadas juntas no PostgreSQL. Exceções, timeout do provedor, resposta vazia e dados não encontrados liberam a reserva sem débito. Uma reserva abandonada deixa de contar em 15 minutos. A tentativa antiga não pode confirmar após a retomada. O mês é o da reserva. Nenhuma cota, preço ou regra de estimativa de tokens foi redefinida.
5. A mesma operação confirmada pode recuperar sua resposta na mesma sessão por 24 horas. A biblioteca Fernet já está disponível por PyJWT[crypto]. A chave de leitura deriva da sessão, do pedido e do UUID. Não se grava a credencial nem a pergunta em texto aberto na tabela. RLS limita a tabela ao tenant. A consulta individual filtra também usuário e chave.
6. Após 24 horas uma repetição da chave confirmada retorna 409 sem nova cobrança. As respostas expiradas são removidas em lotes de até 50 nas próximas reservas do tenant. Em contas inativas o conteúdo cifrado pode permanecer fisicamente por mais tempo. O recibo é mantido para impedir nova cobrança. Definir política de retenção e acompanhar crescimento antes de expansão em escala.

## Limites e decisões operacionais

- O navegador mantém a chave pendente na aba até obter resposta válida. Uma nova geração explicitamente solicitada após sucesso recebe outra chave e pode consumir crédito. Nova aba independente, sessão trocada, pedido modificado, armazenamento bloqueado após recarga e clientes sem chave não têm garantia de reaproveitamento. O chat depende também do mesmo identificador de conversa e caminho da página.
- A repetição não é automática. Em 409 por pedido em curso, aguardar e repetir o mesmo pedido. Se a sessão mudou ou o prazo acabou, conferir a conta e o histórico antes de iniciar nova geração. A resposta recuperada contém os dados da geração original. Conferir a vigência do edital.
- Confirmação ocorre quando a resposta está pronta no servidor, antes da transmissão. Se a rede cair depois da confirmação, o crédito permanece contabilizado uma vez. Cancelar a aba não cancela o processamento. A queda após o provedor responder e antes do commit pode exigir nova geração. Não há garantia de execução única no provedor nem de atomicidade com gravações de histórico, auditoria e Reader. Respostas válidas do fluxo alternativo já existente continuam sujeitas à regra anterior. Não houve estorno retroativo.
- O modo sem banco é apenas para desenvolvimento. A proteção entre processos depende do PostgreSQL. O limitador por minuto continua local ao processo. O passo seguinte é avaliar Redis para esse limite e monitorar tempo de espera, reservas vencidas, custo real de tokens e retenção.

## Verificação local

| Grupo                                        | Aprovados | Ignorados |
| -------------------------------------------- | --------: | --------: |
| Core API com integrações e Excel             |      1072 |         0 |
| Web, inclusive propagação da chave e recarga |        75 |         0 |
| Shared, UI, bid-engine e realtime-gw         |       151 |         0 |
| Serviço de IA                                |        75 |         0 |
| Ingestão                                     |        24 |         1 |
| Testes Node adicionais                       |         6 |         0 |
| Total                                        |      1403 |         1 |

Nenhuma falha nas execuções finais. Build, lint, typecheck, Prettier, contrato de ambiente,
Ruff e Mypy verificados. O teste real de RabbitMQ depende do job dedicado da CI. Houve avisos
de CSS, depreciações e chaves curtas em fixtures. O provedor de IA foi simulado nos testes.
Não houve uso de conta de cliente, provedor pago ou banco de produção.

PostgreSQL 16.2 e pgvector descartáveis. Foram exercitados o avanço de 0047 para 0048,
a segunda execução do migrador e a criação do banco com 48 migrations. Somente na cópia local
de teste foi omitida a instalação de pgcrypto na 0001 por indisponibilidade da extensão.
O arquivo original segue intacto. A imagem Docker oficial precisa passar na CI.
A CI do pacote inclui a contagem de 48 migrations, o teste Node e a concorrência em PostgreSQL.

Ensaios adicionais com os papéis licite_ai e licite_core confirmaram 7 aceitações em 40
tentativas por cota de 7, isolamento entre tenants e recusa de inicialização sem tabela.
Uma nova instância recuperou o resultado sem gerar novamente e recusou outra sessão.
O teste PostgreSQL também simula timeout, repetição concorrente da mesma chave, expiração,
reserva em disputa e chegada tardia de um processo antigo.

## Aplicação manual e homologação

1. Extrair fora do repositório e confirmar a base no GitHub Desktop. Se houver divergência, reconciliar antes de copiar. Preservar .git, .env, configurações e trabalho local. Incluir a pasta oculta .github. Conferir a relação de arquivos no fim deste documento. Commit e push são manuais.
2. Aguardar CI verde do novo commit. Usar somente banco descartável com as roles e extensões oficiais em homologação. O teste LICITAI_TEST_POSTGRES cria e remove um schema próprio e nunca deve apontar para produção. Validar backup e reversão antes da mudança.
3. Repetir em homologação com dois usuários por empresa e duas empresas. Simular queda da conexão, duplo clique, recarga, limite mensal, falha do provedor e repetição no chat, diagnóstico, edital e Reader. Conferir os totais e isolamento. Se qualquer verificação essencial falhar, interromper a liberação.
4. Após autorização de implantação, conferir se há outras alterações na main e registrar as imagens anteriores. Aplicar primeiro licite-migrate. Conferir 0048_operacoes_ia.sql em schema_migrations, RLS obrigatório e permissões de SELECT, INSERT e UPDATE para os dois papéis. A IA nova verifica a presença da tabela, RLS e permissões ao iniciar.
5. Atualizar licite-core-api para o indicador de versão do banco. Atualizar licite-ai e aguardar a saída de todas as instâncias antigas antes de atualizar licite-web. Evitar tráfego de geração durante a troca da IA, pois instâncias antigas não conhecem as reservas. Não há motivo funcional para atualizar banco, Redis, RabbitMQ, ingestão ou site.
6. Conferir SHA, estado do contêiner, logs, /health e /ready da IA, navegação nos quatro painéis e operação controlada com conta de teste. Não gerar custos reais sem alinhamento.

Comandos de teste, com Node 22.18+ ou 24, pnpm 9.15.4 e Python 3.12. Configurar os serviços
de teste da CI e as dependências de desenvolvimento em ambientes separados. O teste de Excel
requer openpyxl.

```bash
pnpm install --frozen-lockfile
pnpm env:check
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
node --test scripts/validar-analise.mjs
pnpm build
for servico in ai ingest; do
  (cd "services/$servico" && ruff check src tests && mypy src && python -m pytest -q -rs)
done
```

## Reversão

Interromper novas gerações, conferir pendências e aguardar conclusão ou expiração das reservas.
Reverter web, IA e Core API para as imagens anteriores registradas individualmente. Preservar
a migration aditiva, os recibos e uso_ia. Não apagar contadores nem repetir em lote pedidos
com confirmação incerta. A IA antiga não reconhece as chaves. Reconciliar recibos e uso
antes de liberar novas tentativas. Reverter manualmente o código se necessário.

## Arquivos alterados

- `.github/workflows/ci.yml`
- `COMMIT.txt`
- `apps/web/app/ana/useAnaChat.ts`
- `apps/web/app/api/_lib/ai-proxy.ts`
- `apps/web/app/api/reader/analyze/route.ts`
- `apps/web/app/perfil-empresa/PerfilEmpresa.tsx`
- `apps/web/app/radar/[editalId]/AnaliseCompleta.tsx`
- `apps/web/app/radar/[editalId]/EditalWorkspace.tsx`
- `apps/web/app/radar/[editalId]/analise-sessao.ts`
- `apps/web/app/radar/[editalId]/relatorio/RelatorioDoEdital.tsx`
- `db/migrations/README.md`
- `scripts/validar-analise.mjs`
- `services/ai/src/limits.py`
- `services/ai/src/main.py`
- `services/ai/src/usage.py`
- `services/ai/tests/test_usage_concurrent.py`
- `services/core-api/src/migrations-esperadas.ts`

## Arquivos novos

- `apps/web/app/api/_lib/ai-proxy.test.ts`
- `apps/web/lib/pedido-ia.test.ts`
- `apps/web/lib/pedido-ia.ts`
- `db/migrations/0048_operacoes_ia.sql`
- `docs/CREDITOS-HEXA-0048.md`
- `services/ai/src/operations.py`
- `services/ai/tests/test_operations.py`
