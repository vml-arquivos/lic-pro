# Próximas ações da carteira

A evolução potencializa o painel existente, sem novo menu, registro duplicado, chamada de IA paga ou automação de atos externos. A empresa recebe uma ação sugerida por oportunidade ainda ativa, oriunda de uma única fotografia do banco: prazo oficial informado, situação da fonte, decisão, etapa, agenda interna e itens obrigatórios do checklist existente.

## Como usar

No painel da empresa, dentro de **O que fazer agora**, a fila organiza cinco oportunidades por página, com contagem total e nível de atenção. A ação abre a seção real de decisão, checklist ou agenda da oportunidade. Permanecem disponíveis os avisos antigos, o radar, a central de prioridades e a carteira completa. O painel não muda decisões, não envia propostas, não renova documentos e não cria tarefas por conta própria.

## Regras transparentes

- Apenas oportunidades salvas ainda não finalizadas e sem decisão de não participar.
- Atenção imediata: prazo interno vencido ou nas próximas 72 horas, ou encerramento informado nas próximas 24h, nas condições aplicáveis.
- Alta atenção: encerramento até 72h; situação suspensa/encerrada/homologada a conferir; divergência entre campos de datas, ou encerramento recente informado (últimos sete dias). A situação da fonte pode estar desatualizada; conferir na origem.
- Uma ação principal por oportunidade: conferir situação/resultado, tratar agenda, acompanhar proposta, conferir datas/encerramento, decidir participação, completar checklist, revisar análise ou preparar proposta. O checklist indica somente itens cadastrados, não certifica habilitação.
- Datas ausentes ou divergentes são explicitadas, nunca substituídas por estimativa. Prazos em horário de Brasília. Listagem é paginada e não limita contagem às cinco linhas da página.
- Consulta GET separada, admin/operador/colaborador, empresa selecionada na sessão, vínculo ativo revalidado em RLS e escopo explícito de tenant/empresa. Cliente não pode fornecer empresa/tenant. Tempo máximo de consulta de 5s, respostas sem cache.
- Não usa score probabilístico nem faz promessas de êxito. As prioridades são heurísticas operacionais propostas, não previsão de resultados. A decisão final é sempre humana.

## Implantação

Nenhuma alteração de banco/migration, dependência, variável de configuração ou container adicional. Deploy Core API antes do Web; manter todos os demais serviços. Validar a conta empresarial e a visão da equipe de operação, acesso aos links, retornos de dados e ausência de vazamento entre duas empresas. Em falha da consulta, a antiga tela continua disponível e oferece tentativa de recarga. Rollback: voltar Web e Core API para o commit MCP anterior sem necessidade de migração/reversão do banco.

A fila ainda não faz agendamento automático de tarefas ou envio de proposta, não garante cobertura de todos os portais e não demonstra economia de tempo medida. Medir em piloto autenticado antes de afirmar ganhos; próxima evolução pode ampliar a fila para obrigações de contratos, revisão de documentos e regras de integração MCP autorizadas.

## Validação local desta versão

- Core API: 1.147 testes, 77 arquivos de testes, PostgreSQL real com 52 migrations aplicadas em banco novo. A suite específica da fila verifica prioridades, ausência de duplicatas, escopo de tenant/empresa, vínculo revogado, paginação, dados ausentes, situação suspensa/homologada e registros finais excluídos.
- Web: 125 testes em 35 arquivos; Shared: 157 testes em 19 arquivos; MCP: dois testes de protocolo. Total: 1.431 testes aprovados.
- TypeScript Core/Web, ESLint dos arquivos de código alterados, formatação, contrato de ambiente e build Next.js (95 páginas estáticas) aprovados.
- Não foram detectadas regressões na suíte. Teste autenticado em produção, desempenho sob carga do conjunto de dados real e economia de tempo do usuário ainda não foram medidos. A implantação MCP anterior foi solicitada separadamente e não depende desta fila.
