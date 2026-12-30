# Carteira estratégica integrada

## Objetivo e navegação

Ampliar a Carteira Gerencial existente sem novo menu, duplicação de pipeline ou substituição das telas atuais. O painel da empresa e do colaborador habilitado oferece um atalho para a carteira expandida, inicialmente por UF. A navegação comum continua fechada por padrão, com a visão geral ao expandir. A nova consulta só é feita quando o usuário abre uma dimensão estratégica.

- UF, modalidade (código) e órgão contratante (CNPJ) agrupam toda a carteira salva da empresa vinculada, inclusive registros além do limite do quadro.
- Indicadores gerais, grupos e registros são lidos juntos de uma única fotografia do banco, sem depender de contagens da lista visível.
- Os grupos são ordenados por número de resultados finais registrados, depois volume e chave; sem identificação fica no fim e tem um filtro direto. Cada página carrega até dez grupos; selecionar um deles combina o filtro com etapa e decisão da tabela de editais existente (25 por página).
- Os indicadores e grupos são gerais, independentes dos filtros da tabela. A taxa de cada grupo identificado é ganhas / (ganhas + perdidas) quando existem pelo menos cinco resultados finais; sem identificação e amostras menores não exibem taxa. Não é probabilidade, ranking preditivo ou receita realizada.
- Grupo selecionado, limpeza do filtro, acesso direto aos editais, paginação independente e retorno à visão geral preservam a consulta e a navegação existentes. Estados de erro, falta de empresa e vazio confirmado não são confundidos.

## Contrato e segurança

- `GET /opportunities/carteira/estrategia` com dimensão obrigatória e grupo, etapa, decisão e páginas opcionais. Os identificadores são validados, as páginas limitadas e a SQL parametrizada.
- Apenas admin, operador e colaborador; tenant, empresa e usuário da sessão autenticada. Empresa e vínculo ativo são revalidados no mesmo snapshot da leitura, sob as políticas RLS. Sem vínculo, não há indicadores nem registros.
- Consulta somente leitura com timeout local de cinco segundos, resposta privada sem cache, sem serviços externos e sem consumo de créditos.
- Sem alterações de schema, dependências, parâmetros de ambiente, lógica do ranking, cobrança, notificações, decisões ou resultados da carteira. A nova rota é independente da rota geral legada.
- O frontend valida o contrato, a consistência básica dos totais e a associação dos registros ao grupo pedido. Uma versão anterior da API ou falha da nova consulta não impede o usuário de voltar à visão geral e ao pipeline.

## Validação local

- Core API: 1.143 testes passaram (76 arquivos), executados contra PostgreSQL real e 52 migrations existentes; cinco novos testes abrangem 525 registros, filtros, paginação, homônimos, dados faltantes, escopo e revogação de vínculo.
- Shared: 157 testes passaram (19 arquivos).
- Web: 123 testes passaram (34 arquivos), incluindo sete novos testes de contrato e renderização.
- TypeScript, ESLint, build Core API/Shared/Web, formatação e contrato de ambiente passaram. CI remota e smoke autenticado ainda dependem do commit/push e publicação.

## Publicação e gates

Aplicar o ZIP sobre a versão anterior, conferindo o diff; commit e push. Aguardar CI integral verde, redeploy Core API, validar `/ready`, redeploy Web e validar as funções existentes e novas em conta empresarial vinculada, com e sem registros. Testar troca de dimensões, combinação de filtros, grupo sem identificação, paginação, voltar à visão geral e link do painel. Não registrar resultados fictícios em produção. Em caso de falha, interromper o rollout ou reverter para o último commit saudável.

A entrega é candidata à publicação, não implantada. Não se pode garantir ausência absoluta de regressões; a validação completa e o smoke de produção são necessários.
