# PNCP — orçamento adaptativo e reconciliação histórica (30/12/2026)

## Diagnóstico em produção

Base confirmada: `5acc23b6d3069b1ac126b71ebaa33e2726c59112` (main, CI #145,
seis jobs aprovados). IA e Web reimplantados, healthchecks positivos,
12 recursos Running e smoke autenticado do portal/Admin. Não houve mudança
de código em Core nessa implantação (apenas testes), nem novas migrations.

No painel Fontes, as pendências diárias passaram de 10 a 16 e depois a 25
durante o acompanhamento, com registros parciais por orçamento esgotado.
Há coleta efetiva (por exemplo, 7.995 registros lidos em uma das rodadas),
mas isso não prova cobertura completa. A fila é um risco operacional
independente do isolamento de conversas Hexa.

A inspeção do coletor revelou dois desperdícios reproduzíveis:

- A quota de um dia era fixa. Uma janela que terminava antes do limite
  deixava páginas ociosas, mesmo com outros dias ainda incompletos.
- A rodada completa atendia no máximo um dia histórico por modalidade/feed,
  mesmo se sobrasse capacidade para outros dias já registrados.

## O que muda

- Cada dia originalmente planejado continua tendo sua reserva de páginas.
  A sobra real acumulada passa à próxima janela, na ordem original: dia
  atual, demais dias recentes e a pendência histórica mais antiga.
- Depois dessas janelas, a sobra ainda existente é usada para outras
  pendências históricas na ordem de antiguidade, até 31 dias no total.
  Não se descobrem novas janelas históricas arbitrárias; somente chaves
  existentes anteriores ao início da janela corrente são elegíveis.
- A tentativa lógica de página é debitada antes de consultar a fonte,
  inclusive a sondagem da primeira página ou uma falha. As retentativas
  continuam limitadas separadamente conforme a política anterior.
- O teto total original por feed/modalidade é preservado:
  `max(maxPaginas, número de dias originalmente planejados)`;
  não compartilhamos orçamento entre modalidades ou feeds.
- A coleta rápida continua consultando apenas o dia corrente; a manual
  sem cobertura mantém o comportamento anterior. Concorrência, pausa,
  tratamento de HTTP 429, checkpoint persistente, dupla convergência de
  retomadas, deduplicação e monotonicidade das atualizações preservados.

Exemplo simulado: com seis páginas, hoje e ontem consomem uma cada; o
dia mais antigo recebe quatro. Antes, recebia apenas duas e as outras
duas ficavam ociosas. Em uma segunda simulação, cinco páginas permitem
observar cinco dias (dois correntes e três históricos), sem visitar
uma sexta janela que continua explicitamente pendente.

## Limites da melhoria e aceite operacional

A redistribuição não acelera uma janela anterior com saldo que só venha
a sobrar depois dela, nem resolve alterações reais na paginação da fonte.
Quando todos os dias esgotam suas quotas, a capacidade permanece a mesma.
Não elevar limites, limpar cursores, disparar coletas extras ou declarar
cobertura completa para reduzir artificialmente o indicador. A origem
externa não oferece snapshot imutável.

Após push/CI verde, reimplantar somente `licite-core-api` em rolling update;
não há nenhuma alteração de schema, configuração, IA ou Web. Conferir
healthcheck, sessão autenticada e coleta. Observar ao menos três rodadas
completas e a próxima virada de dia de Brasília. Comparar pendências por
idade, atualidade da última publicação, lidos/novos/atualizados, duração e
falhas HTTP. Se o backlog não reduzir, instrumentar o consumo por feed e
modalidade antes de reavaliar a capacidade ou estratégia. Não prometer
redução da fila em produção antes de medir.

## Validação

- Dois testes de integração com PostgreSQL real e fonte simulada falharam
  na versão anterior e passaram após a mudança. Exercitam reaproveitamento
  do orçamento e avanço de várias pendências antigas com saldo limitado.
- Suíte específica PNCP: 27 testes aprovados (integração, cobertura e
  retentativas), sem testes pulados.
- TypeScript (tipos e build), ESLint e Prettier dos arquivos alterados:
  aprovados.
- Migrations: as 52 mantidas sem alteração; nenhuma nova variável, credencial
  ou dependência. Os testes locais usam PostgreSQL 16 descartável; a CI
  verifica o caminho oficial das migrations.
- Este pacote ainda não está em produção. Não foram acionadas cobranças,
  envios SMTP, consultas pagas de IA nem coletas manuais produtivas.
- Suíte completa Core API: 1.130 testes em 73 arquivos, todos aprovados,
  sem testes pulados (inclui os dois novos). O PostgreSQL local descartável
  não contém dados de produção.
