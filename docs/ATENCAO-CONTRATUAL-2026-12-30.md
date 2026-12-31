# Atenção contratual integrada — 30/12/2026

## Objetivo

Transformar os dados da gestão pós-vitória em próximas ações, aproveitando a página de contratos e atas e o painel da empresa. A consulta é determinística, somente leitura e não consome créditos de IA.

## Critérios

- Instrumentos vigentes: fim informado hoje ou anterior, nos próximos sete dias, nos próximos 30 dias ou ausente.
- Instrumentos em formalização: conferência da formalização.
- Execução prevista: datas hoje ou anteriores, até sete dias à frente ou ausentes.
- Alterações em análise: datas hoje ou anteriores, até 30 dias à frente ou ausentes.
- Instrumentos encerrados/cancelados permanecem na gestão existente, mas não geram esses sinais.
- Uma ação principal por instrumento, ordenada por urgência, data cadastrada e identificador estável. As contagens consideram todos os instrumentos sinalizados, e não só a página atual.
- O painel apresenta até dois itens quando a empresa possui oportunidades ganhas e a área de estratégia está disponível. A fila completa está sempre na página de contratos para perfis com acesso.

## Segurança e compatibilidade

GET /empresa/atencao-contratual?pagina=1: autenticação, papel operacional, empresa da sessão, vínculo ativo, escopo explícito de tenant e empresa, RLS, limite de cinco itens por página, timeout de consulta de cinco segundos. A consulta não modifica registros. As datas são civis em America/Sao_Paulo e não confirmam situação jurídica, inadimplência, pagamento ou formalização.
O filtro opcional instrumento_id de GET /opportunities/contratos restringe a lista, sem alterar os totais gerais, a autorização ou o comportamento de consultas sem filtro. Links reutilizam as telas existentes.
Nenhuma migração, dependência, variável de ambiente ou serviço novo. Erros da fila não bloqueiam a gestão existente.

## Publicação e validação

Redeploy apenas de Core API e Web após commit/push e confirmação de que a implantação anterior terminou. Validar acesso autenticado, isolamento entre empresas, links, ausência de dados e ordenação, além de testes de integração em PostgreSQL e build Web. Se necessário, reverter o commit sem alteração de esquema de banco.
