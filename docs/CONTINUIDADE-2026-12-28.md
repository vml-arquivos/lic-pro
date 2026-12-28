# LicitAI Pro | 28 de dezembro de 2026

## Estado da entrega

Código completo para homologação. A referência da main no GitHub e no comentário do ZIP é
`8299990bae57f344cc36004cbe4bdbd9234355cd`. Os 788 arquivos originais coincidiram byte a byte com o pacote de 27/12.
SHA-256 do ZIP recebido `0975249bf0957375ccc0e7a6bb8e420437d4078e805265bc049206fbc4ea5369`.
Nenhum novo commit, push ou deploy nesta revisão. O proprietário faz commit e push manualmente.

No Coolify, projeto licite-comigo, produção, os registros mais recentes consultados de licite-web e licite-core-api indicavam a revisão 8299990, deploy concluído e serviço em execução. O histórico de licite-ai mostrou sucesso em 34de02f84bbfdea9a3941b68f2bb0c01ca5d7aef. Comparar as alterações acumuladas do serviço desde essa revisão antes de qualquer atualização. Uma diferença de SHA entre serviços não demonstra, por si só, incompatibilidade. A navegação nos quatro painéis usou uma conta administrativa e a versão já publicada. Ela não substitui testes por perfil da versão entregue.

## Mudanças e impacto

- Web. Análise e relatório liam chaves diferentes. O relatório anterior usava só o edital. A versão nova compartilha texto, início e término em sessionStorage na mesma aba. O identificador deriva da sessão, tenant, empresa, usuário, área e papel. A credencial não vai para o cache. As chaves antigas ficam intactas e são ignoradas. Pode ser preciso gerar uma nova análise mediante ação explícita, com consumo de cota.
- Troca de conta. As novas chamadas de ficha, dossiê e geração enviam o identificador de escopo. Se divergir da sessão atual, o proxy devolve 409 antes de encaminhar a operação. Clientes sem esse cabeçalho continuam sujeitos à autenticação original. A verificação adicional depende do serviço de contas. Uma falha de consulta pode exigir recarregar a página.
- A empresa vem do vínculo ativo devolvido por /me, que seleciona o primeiro vínculo por data. O seletor de oportunidade não determina esse campo. Um vínculo explicitamente nulo mantém o escopo individual dentro do tenant. Campo ausente impede a leitura da análise. Verificar em homologação empresas com múltiplos vínculos e contas de plataforma.
- O PDF imprime o parecer exibido. Excel e o histórico do servidor foram preservados. O cache é temporário, em texto legível pelo navegador. O logout não remove dados de abas antigas nem recolhe conteúdo já aberto. O identificador muda com o token. Não há persistência nova no servidor.
- IA. A cota cadastrada em cotas_ia já é por tenant. A implementação anterior comparava o limite com o consumo de um usuário. Em PostgreSQL a transação agora bloqueia a linha da cota, soma todos os usuários do mês e grava o consumo individual. O modo em memória sincroniza as chamadas no processo. Nenhum preço, permissão, migration, dependência de aplicação ou limite configurado foi alterado. Contas com consumo agregado já acima do limite poderão ficar bloqueadas até a renovação. Conferir os contratos antes de ativar.
- CI. A execução 131 da base falhou no Prettier de dois documentos e no Mypy do ingest. Foram formatados os documentos e removido o comentário de supressão obsoleto na importação do pika. O código executável da ingestão foi preservado.

## Evidência local

| Grupo                                     | Aprovados | Ignorados |
| ----------------------------------------- | --------: | --------: |
| Core API, inclusive integrações e Excel   |      1072 |         0 |
| Web                                       |        72 |         0 |
| Shared, UI, bid-engine e realtime-gw      |       151 |         0 |
| IA                                        |        67 |         0 |
| Ingestão                                  |        24 |         1 |
| Verificações Node de cache e concorrência |         6 |         0 |
| Total                                     |      1392 |         1 |

Nenhuma falha nas execuções finais. O teste de publicação e consumo real no RabbitMQ foi ignorado por falta de broker de teste. A execução antiga no GitHub não valida este pacote. Passaram build, lint, typecheck, Prettier, contrato de ambiente, Ruff e Mypy. Houve avisos de compatibilidade CSS, depreciações de bibliotecas e avisos de comprimento de chaves das fixtures de teste. Não foram examinadas credenciais de produção.

PostgreSQL 16.2 com pgvector local descartável. Os 47 arquivos de migration foram executados com uma adaptação apenas no ambiente de teste. A instalação de pgcrypto foi omitida na cópia temporária por indisponibilidade da extensão. O pacote preserva os originais. Não houve ensaio com a imagem Docker de produção.

Teste adicional fora da contagem, com tabelas do projeto e papéis licite_ai e licite_core separadamente. Em cada execução quatro usuários do mesmo tenant disputaram sete chamadas em 40 tentativas. Sete foram aceitas e o total foi de 21 tokens de teste. O segundo tenant usou sua própria cota de 30 tokens. O pedido seguinte foi recusado e o primeiro tenant não enxergou a cota do segundo. O teste incluído em test_usage_concurrent.py usa tabelas isoladas e testa concorrência independentemente desse ensaio.

## Aplicação e validação

1. Extrair em uma pasta separada. Conferir no GitHub Desktop a revisão base, a branch e as alterações locais. Se a main avançou, reconciliar o diff antes de copiar. Preservar .git, .env, segredos e configurações locais. Não sobrepor diretórios de produção. Este pacote já incorpora as alterações dos patches anteriores.
2. Revisar a lista abaixo. Usar Node 22.18+ ou 24, pnpm 9.15.4 e Python 3.12. Preparar banco descartável com todas as extensões, roles e migrations pelo fluxo de CI. Configurar apenas URLs de teste para TEST_DATABASE_URL, TEST_ADMIN_DATABASE_URL, LICITAI_TEST_POSTGRES e RABBITMQ_URL. A variável LICITAI_TEST_POSTGRES requer um banco descartável com criação de schema. Usar TEST_APP_ROLE=licite_core e instalar openpyxl no ambiente de testes de Excel.
3. Repetir as verificações abaixo e validar a integração com o RabbitMQ. Commit e push são manuais. Conferir a CI da nova revisão antes de qualquer deploy.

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
  (cd "services/$servico" && python -m pip install -e '.[dev]' && ruff check src tests && mypy src && python -m pytest -q -rs)
done
```

## Critérios para liberar e reverter

- Em homologação, testar os quatro painéis com contas reais de teste de cada perfil. Validar o mesmo edital em duas empresas, colaboradores, usuário sem empresa, troca de painel, logout, navegação de retorno, aba antiga, impressão e indisponibilidade da sessão. Conferir reuso sem novo POST, alertas de vigência e ações autorizadas.
- Validar o primeiro consumo concorrente, tokens, virada do mês, planos e tempo de espera do bloqueio. A consolidação não resolve duplicação por retry ou recarga. A rota ainda registra consumo antes da resposta do provedor. A deduplicação no navegador cobre requisições simultâneas da mesma chave no mesmo módulo. A próxima etapa é definir reserva, confirmação, estorno e idempotência no servidor, seguida da revisão do limitador em memória.
- Manter a publicação bloqueada até resolver divergências relevantes. Em uma eventual implantação manual, registrar imagem e SHA anteriores de cada serviço. Validar primeiro a web e depois a IA separadamente, sem misturar versões de contabilização. Nenhuma mudança funcional em Core API ou ingestão exige redeploy nesta entrega. Conferir saúde, logs, autenticação, consumo e relatórios após cada etapa.
- Se necessário, interromper a liberação, restaurar a imagem previamente validada do serviço afetado e reverter manualmente a alteração correspondente no repositório. Mitigar o risco da chave antiga antes de reabrir relatórios compartilhados. Não apagar tabelas nem contadores. Reverter o código não desfaz consumo já contabilizado.

## Arquivos alterados

- `COMMIT.txt`
- `apps/web/app/api/ana/analise-edital/route.ts`
- `apps/web/app/api/core/[...path]/route.ts`
- `apps/web/app/radar/[editalId]/AnaliseCompleta.tsx`
- `apps/web/app/radar/[editalId]/EditalWorkspace.tsx`
- `apps/web/app/radar/[editalId]/analise-vigencia.test.ts`
- `apps/web/app/radar/[editalId]/analise-vigencia.ts`
- `apps/web/app/radar/[editalId]/page.tsx`
- `apps/web/app/radar/[editalId]/relatorio/RelatorioDoEdital.tsx`
- `apps/web/app/radar/[editalId]/relatorio/page.tsx`
- `apps/web/lib/session.ts`
- `docs/ATUALIZACAO-MESA-MONITOR-2026-12-27.md`
- `docs/ATUALIZACAO-RADAR-CONFERENCIA-2026-12-27.md`
- `services/ai/src/limits.py`
- `services/ai/src/usage.py`
- `services/ai/tests/test_limits.py`
- `services/ingest/src/events.py`

## Arquivos novos

- `apps/web/app/radar/[editalId]/analise-sessao.ts`
- `apps/web/lib/escopo-analise.ts`
- `apps/web/lib/sessao-analise.test.ts`
- `apps/web/lib/sessao-analise.ts`
- `docs/CONTINUIDADE-2026-12-28.md`
- `scripts/validar-analise.mjs`
- `services/ai/tests/test_usage_concurrent.py`
