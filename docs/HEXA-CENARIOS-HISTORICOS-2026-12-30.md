# Hexa — cenários históricos de valor homologado (30/12/2026)

## Base e motivação

Base produtiva confirmada: `4cf0acdc4b5e1b96db4375f0ba6bdc92abf2e964` (CI #146,
seis jobs aprovados). Redeploy exclusivo de Core finalizado, novo container saudável,
rolling update concluído, API/banco/Redis prontos, 12 recursos Running. Painel empresarial
e Indicações do Hexa acessíveis. Nenhuma migration ou configuração alterada.

No painel Fontes após a publicação: 166.285 editais, 9.008 com propostas abertas,
5.063 capturados em 24h, última publicação 30/12/2026. Havia 14 janelas pendentes
(comparação anterior: 25) durante a rodada de 11h40, em andamento, com 933 lidos
e 3 novos. Não atribuir toda a variação da fila ao novo código; ainda é necessário
observar rodadas completas e a virada do dia. A rodada anterior foi interrompida
pelo redeploy e registrada como parcial, com checkpoints preservados.

O ranking atual possui uma nota explicável e indicação de lucro calculada por
premissas. Para apoiar uma decisão mais informada, esta entrega acrescenta uma
faixa **descritiva** de cenários históricos de valor homologado, sem modificar a
nota, a ordenação, a simulação de margem, as recomendações nem os filtros atuais.

## Contrato e metodologia

- Nova rota somente leitura `GET /analise/projecoes?ids=uuid1,uuid2,...`.
  No máximo dez IDs; mesmos papéis da Análise e mesmo escopo de nichos e catálogo.
  Somente devolve editais acessíveis e com propostas ainda abertas. Editais já
  homologados, suspensos, revogados, anulados, cancelados, fracassados ou desertos
  não recebem cenários. Requisição independente do ranking; sem créditos, IA externa
  ou alteração de preferências, documentos, lances ou registros.
- Comparáveis: somente contratações da fonte `pncp` pertencentes ao catálogo
  compartilhado da plataforma, do mesmo CNPJ do órgão e código da modalidade.
  Registros de empresas assinantes (inclusive da empresa consultante) não entram
  na amostra. O identificador PNCP é deduplicado por órgão/modalidade, mantendo
  a versão mais recente; a deduplicação ocorre antes dos filtros de validade.
- Recorte de 365 dias corridos pelo **encerramento das propostas**, anterior à
  consulta, e valores estimado e homologado positivos. A data de encerramento
  não equivale à data real de homologação. Situações impeditivas são excluídas.
  Não utilizar registros da própria contratação consultada como comparáveis.
- A razão observada é homologado/estimado. Calcula-se P25, mediana e P75 por
  `percentile_cont` no PostgreSQL e escala-se cada razão pelo valor estimado do
  edital atual. Preserva-se inclusive valores históricos acima do estimado.
  Rejeitam-se números não finitos, quartis inconsistentes e montantes sem precisão
  monetária suficiente. Mínimo de 12 contratações, escolhido como guardrail
  inicial, não como prova de significância ou de calibração.
- Só os agregados e contagens públicos são expostos. Consultas em lote de até
  10 editais, aproveitando o índice por CNPJ; limite local de 5 segundos por
  statement. Se o complemento falhar, o ranking continua independente.
- Web exibe o resultado nos cartões da página Indicações do Hexa, a quantidade
  de comparáveis e a base histórica. Cancelamento e vínculo com a resposta do
  ranking impedem a apresentação de cenários de uma consulta anterior quando
  o usuário troca o foco. Falha, indisponibilidade ou escassez não geram valores
  fictícios. O dashboard existente não realiza a chamada adicional.

### Exemplo de teste (dados simulados)

12 contratações válidas do mesmo órgão/modalidade, com proporções históricas de
0,60, 0,80 e 1,10 (quatro de cada). Estimado atual de R$ 100.000: P25 R$ 60.000,
mediana R$ 80.000 e P75 R$ 110.000. Não é um preço recomendado de lance nem
uma faixa de confiança estatística. As contratações podem ter objetos, itens e
condições diferentes; a seleção por órgão/modalidade não comprova comparabilidade
de objeto, custo ou capacidade da empresa.

### Limites e próxima etapa

Isto não é modelo preditivo calibrado, previsão de vitória, probabilidade de
receita ou garantia de homologação. Para avançar para previsões probabilísticas,
é preciso definir rótulos, dados efetivamente disponíveis no instante da previsão,
resultados observados com controle de qualidade, recorte temporal fora da amostra,
calibração, análise de erro por segmento e monitoramento. Sem tais evidências,
não exibir percentuais de chance de ganhar. A disponibilidade de faixas depende
da quantidade de homologações válidas no catálogo produtivo.

## Publicação e aceite

Após commit/push e CI verde, redeploy primeiro `licite-core-api` e depois
`licite-web`, verificando readiness e compatibilidade entre versões. Não é
necessário reimplantar AI, banco, Redis ou outros serviços. As 52 migrations
e lockfile não mudaram. O complemento é isolado: Web antiga não o consulta;
Web nova contra Core antigo apresenta indisponibilidade sem bloquear o ranking.

Validar as indicações com contas de empresas autorizadas, escopo de nicho,
dados ausentes, histórico escasso e um edital com amostra suficiente. Confirmar
a origem dos dados e a janela antes de interpretar qualquer cenário. Medir
latência/erros da nova rota e taxa de cobertura sob carga real; não inferir
desempenho em produção pelos testes locais. A consulta histórica não usa
chaves de cobrança/SMTP/IA e não provoca gasto de créditos.

## Testes específicos

- PostgreSQL 16 descartável: quatro testes novos, com catálogo simulado,
  controle de acesso real, deduplicação de versões inclusive canceladas,
  segregação entre empresas, fontes, modalidades, janela temporal, exclusão
  de situações impeditivas, amostra mínima e limite de IDs.
- Shared: três testes de cálculo, arredondamento e validação.
- Web: três testes de renderização, cenários indisponíveis/escassos e
  advertências interpretativas.

Os testes simulados não consultam PNCP nem dados de empresas produtivas.

### Regressão completa local

| Suíte                                | Arquivos | Testes aprovados |
| ------------------------------------ | -------: | ---------------: |
| Core API (PostgreSQL 16 descartável) |       74 |            1.134 |
| Shared                               |       19 |              157 |
| Web                                  |       31 |              113 |
| Total                                |      124 |            1.404 |

Nenhum teste pulado nessas suítes. Tipos e build de Core/Shared, lint de
Core/Shared/Web, build Web (95 páginas), formatação e contrato de variáveis:
aprovados. A CI valida o caminho oficial das migrations; localmente usamos
o mesmo ambiente de teste descartável das entregas anteriores.
