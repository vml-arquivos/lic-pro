# LicitAI Pro — Mesa de precificação, monitor e vigência da IA

## Base e instalação

Base local: ZIP Radar e Conferência previamente entregue. O Coolify importou o commit `4f1127afaa0205806264d45ea289ce37864c0c26` da branch main. Não foi feita leitura direta do GitHub, conforme fluxo manual. Se houver alterações próprias posteriores ao ZIP-base, preserve-as: use a lista abaixo para incorporar apenas os arquivos desta entrega. Não exclua arquivos do repositório e não substitua `.git`, configurações locais ou segredos. Revise o diff no GitHub Desktop antes do commit.

1. Extraia o conteúdo da pasta `lic-pro-main` para a pasta do repositório local, preservando `.git`, `.env` e alterações próprias.
2. Confira as mudanças listadas no GitHub Desktop; faça commit e push na main.
3. Redeploy separado de licite-core-api; aguarde healthcheck e rolling update.
4. Redeploy de licite-web na mesma SHA; aguarde saúde e teste os fluxos abaixo.
5. Não há novas migrations, variáveis, serviços, dependências ou operações de escrita no banco nesta atualização. Não é preciso redeploy de IA, ingest, Redis ou PostgreSQL.

## Fluxos

### Radar > Edital > Precificação

- Disponível para as áreas que já têm acesso à análise; não altera o simulador existente.
- Seleção paginada de até 300 itens, inclusive seleção da página, pesquisa e filtro de selecionados.
- Quantidade oficial sugerida quando válida; custo e preço devem ser informados. Copiar o preço de referência só acontece por ação explícita, sem substituir preços preenchidos. Referências não são automaticamente interpretadas como teto legal.
- Quantidade até 6 casas; preços, custos e percentuais até 4. Taxas, impostos, comissão, fixos, teto e meta são premissas declaradas pelo operador.
- Aritmética inteira decimal, total de cada linha em centavos e desconto aplicado ao preço unitário, com 4 casas. Encargos calculados no consolidado. Margem-alvo verificada sem depender do arredondamento visual. Receita/custo consolidado limitado a R$ 1 bilhão.
- Cenários de 0%, 5%, 10%, 15%, 20%, 25% e 30%, com receita, encargos, resultado, margem e atingimento da meta. Sem sugestão automática de lance, sem probabilidade inventada.
- Rascunho explícito no sessionStorage, restrito à conta e edital; restaurado somente se a versão dos itens coincidir. Não sincroniza entre dispositivos. Atualizar a fonte reinicia a mesa. Exportação CSV de premissas, itens e cenários, com mitigação de injeção de fórmulas.
- O cálculo é gerencial, não substitui regras de lote, exequibilidade, regime tributário ou arredondamento específico do instrumento convocatório.

### Oportunidades > Monitor de alterações

- Consulta GET `/opportunities/alteracoes?dias=7|30|90`, protegida pelos mesmos papéis da esteira e com isolamento por tenant e políticas RLS existentes.
- Só alterações registradas após a inclusão de oportunidades não encerradas no pipeline e dentro da janela.
- Exibe as 100 alterações recentes, indicando se há mais. Filtro de prazo/situação, antes/depois, fonte, data de registro, links ao histórico e à oportunidade.
- A consulta só ocorre ao abrir o monitor, não bloqueia o quadro principal.
- Não infere retificação nem muda o prazo da agenda, decisão ou status do pipeline; não é monitoramento em tempo real. A ausência de registros não garante ausência de mudanças no portal.

### Hexa

- Mostra a data completa de geração e sinaliza dados de ficha, histórico ou documentos com marca temporal posterior ao início da análise.
- A ausência de aviso não certifica que as fontes estão atualizadas. Não chama IA automaticamente.
- Cache de sessão novo, isolado pelo usuário e edital. Cache legado v2 não é migrado por não conter identidade do dono; análises que existiam apenas nesse cache podem precisar ser geradas novamente. Não exclui dados no banco.

## Validação local

- Shared: 147 testes aprovados.
- Core API: 849 testes aprovados, 223 ignorados por falta de banco PostgreSQL de teste (incluindo nova integração do monitor).
- Web: 68 testes aprovados.
- Total: 1.064 testes aprovados; typecheck shared/core/web, build shared/core/web, lint dos módulos alterados aprovados.
- Nenhum teste executado contra o banco de produção. Garantia absoluta de zero regressão não decorre das suítes; validar produção antes de novo ciclo.

## Smoke test pós-deploy

- Saúde de core e web e SHA iguais; login e sessão; radar lista/facetas; ficha e itens; visualização de documentos; consulta de histórico e análise anterior sem gerar novo crédito.
- Precisão: 10 un. custo R$ 10/preço R$ 20 e 5 un. custo R$ 8/preço R$ 20; impostos 10%, taxa 2% com teto R$ 5, custos fixos R$ 20, comissão 0%, margem-alvo 10%. Base: receita R$ 300, custos diretos R$ 140, encargos R$ 35, resultado R$ 105, margem 35%. Desconto 20%: receita R$ 240, encargos R$ 28,80, resultado R$ 51,20. Exportar e revisar CSV.
- Salvar/abrir rascunho, mudar de usuário, filtros e paginação de itens; testar fonte alterada em ambiente de teste.
- Pipeline sem alterações: estado vazio explícito. Com histórico válido: antes/depois e link ao edital. Não alterar produção apenas para gerar fixture.
- Hexa: verificar aviso de dados posteriores sem regenerar; geração somente se solicitada.

## Arquivos da evolução

- `COMMIT.txt`
- `apps/web/app/oportunidades/MonitorAlteracoes.tsx`
- `apps/web/app/oportunidades/OportunidadesApp.tsx`
- `apps/web/app/oportunidades/monitor-alteracoes.css`
- `apps/web/app/radar/[editalId]/AbasDoEdital.tsx`
- `apps/web/app/radar/[editalId]/AnaliseCompleta.tsx`
- `apps/web/app/radar/[editalId]/EditalWorkspace.tsx`
- `apps/web/app/radar/[editalId]/MesaProposta.tsx`
- `apps/web/app/radar/[editalId]/abas.test.ts`
- `apps/web/app/radar/[editalId]/abas.ts`
- `apps/web/app/radar/[editalId]/analise-vigencia.test.ts`
- `apps/web/app/radar/[editalId]/analise-vigencia.ts`
- `apps/web/app/radar/[editalId]/itens.css`
- `apps/web/app/radar/[editalId]/mesa-proposta-lib.test.ts`
- `apps/web/app/radar/[editalId]/mesa-proposta-lib.ts`
- `apps/web/app/radar/[editalId]/mesa-proposta.css`
- `apps/web/app/radar/[editalId]/page.tsx`
- `docs/ATUALIZACAO-MESA-MONITOR-2026-12-27.md`
- `packages/shared/src/index.ts`
- `packages/shared/src/mesa-proposta.ts`
- `packages/shared/tests/mesa-proposta.test.ts`
- `services/core-api/src/alteracoes-logic.ts`
- `services/core-api/src/empresa.ts`
- `services/core-api/tests/alteracoes-logic.test.ts`
- `services/core-api/tests/empresa.integration.test.ts`
