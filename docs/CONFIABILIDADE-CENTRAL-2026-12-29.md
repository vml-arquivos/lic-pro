# LicitAI Pro — confiabilidade e Central Operacional de Oportunidades

29/12/2026. Base do anexo auditado: conteúdo equivalente à entrega transformação SaaS,
main `3ff1541` (CI nº 135). Incorpora também a entrega separada de conciliação de cobrança
de 28/12 (ver `docs/COBRANCA-CONCILIACAO-2026-12-28.md`).

## O que foi implementado

- **Cobrança:** confirmação de vínculo, valor e identidade no gateway, eventos idempotentes,
  proteção de estados terminais e testes de Asaas e Mercado Pago com fontes simuladas.
  Não se alterou preço, plano, checkout ou configuração dos gateways.
- **Disputa:** classificação explícita de fechado e misto, sem aplicar uma orientação
  exclusiva de fechado ao modo Aberto-Fechado. Modos desconhecidos são encaminhados à
  conferência oficial. O valor total estimado também não prova exclusividade de ME/EPP:
  o sistema distingue indicação de benefício por item de mera possibilidade.
- **Documentos:** diferencia menção em página efetivamente lida (arquivo/página), texto
  do PNCP e indício em metadados. A heurística não confirma obrigatoriedade ou habilitação.
  Páginas da versão anterior não são servidas se a assinatura dos documentos mudou;
  conclusão atrasada de leitura antiga não substitui o trabalho mais recente. Reaproveita
  o leitor PDF/ZIP seguro e as tentativas/cache existentes, sem novo custo de IA.
- **Preços:** decimal de API em texto com ponto ou vírgula é interpretado corretamente.
  A opção do catálogo é rotulada como mediana estimada; preços de referência e resultados
  homologados não são pagamentos. Resposta malformada não significa zero registros;
  falhas e teto de três páginas mostram resultado parcial. Cache de preços de mercado
  muda de versão para não reutilizar dados calculados com o parser anterior. O frontend
  ignora resposta de pesquisa antiga depois que o usuário trocou item/filtro.
  O serviço de pesquisa externa implementado é o de materiais: não prometemos
  cobertura equivalente de CATSER. Comparabilidade por unidade, período, quantidade e
  modalidade deve continuar sob revisão; não é uma certificação de preço de mercado.
- **Coleta PNCP:** coletas agendadas salvam a próxima página, depois da gravação, usando
  o cache público persistente já existente (0040), por catálogo, janela, feed e modalidade.
  A retomada é limitada ao mesmo recorte e só dura 30h; ao completar, o próximo ciclo
  volta à primeira página. Coletas manuais e de acesso começam do início, como antes.
  Uma retomada nunca é marcada como cobertura completa da janela, porque paginação
  da fonte pode mudar. Erros e respostas sem lista válida não viram sucesso vazio.
  Ainda é necessária reconciliação histórica por janelas fixas e cobertura por fonte.
- **Central da oportunidade:** painel read-only da própria oportunidade, com etapa,
  decisão, checklist, obrigatórios pendentes, tarefas abertas e atrasadas, prazos da
  agenda, atalhos do edital/Hexa/documentos/mercado/Mesa/histórico/relatório.
  Os checklists, decisões, prazos e observações existentes permanecem como fonte
  de verdade. Nenhuma operação automática, nova rota ou registro de produção.
- **Radar:** explica que compatibilidade mede somente os critérios cadastrados,
  não a chance de vencer nem habilitação.

## Validação local (código desta entrega)

| Verificação                                                   | Resultado                                                        |
| ------------------------------------------------------------- | ---------------------------------------------------------------- |
| Core: PostgreSQL descartável novo, aplicação como licite_core | 66 arquivos; **1.089 testes aprovados**, nenhum pulado informado |
| Web                                                           | 25 arquivos; **89 testes aprovados**, nenhum pulado informado    |
| Shared                                                        | 18 arquivos; **154 testes aprovados**, nenhum pulado informado   |
| Total Core + Web + Shared                                     | **1.332 testes aprovados**                                       |
| Script de retentativa de análise                              | 6 testes aprovados                                               |
| TypeScript (shared, UI, Core, Web, Site)                      | aprovado                                                         |
| Lint (shared, UI, Core, Web, Site)                            | aprovado                                                         |
| Prettier e contrato de ambiente                               | aprovados                                                        |
| Build compartilhados, Core, Web e Site                        | aprovados; Web gerou 94/94 páginas                               |
| Python da IA (inalterado)                                     | 77 aprovados, 4 pulados por dependências/serviços de teste       |
| Python ingest (inalterado)                                    | coleta de testes bloqueada por ausência de Celery local          |

A instalação congelada offline foi tentada em cópia isolada. O ambiente possui pnpm
11.25.0 (projeto especifica 9.15.4) e faltam metadados offline de dependências de outra
plataforma. Não foi possível concluí-la. Os testes JS utilizaram os binários previamente
instalados. A CI oficial com a versão especificada é obrigatória. A aplicação local das
49 migrations ocorreu em cópia de teste com apenas a instrução de criação de pgcrypto
omitida por indisponibilidade da extensão no Postgres local; **arquivos originais das
migrations na entrega intactos**. A primeira execução com o servidor local encerrado
falhou por conexão recusada; a execução final com novo banco e servidor mantido durante
toda a suíte passou. Não houve alteração na infraestrutura de produção para testar.

## Publicação segura

1. Confirmar a main atual e comparar com o ZIP (base 3ff1541). Se houver commits
   posteriores, reconciliar; nunca sobrescrever trabalho novo. Preservar o diretório
   .git, .env, segredos e dados locais. O pacote não contém .git, node_modules ou
   dependências geradas.
2. Copiar os arquivos para o repositório (sem apagar outros arquivos), revisar diff
   no GitHub Desktop, commit e push conforme `COMMIT.txt`.
3. Esperar a nova CI e todos os seis jobs, incluindo PostgreSQL original, Python,
   RabbitMQ e builds. Se algo falhar, não reimplantar. No Coolify, registrar hashes e
   últimos deploys verdes.
4. Sem migration nova. Reimplantar apenas Core, aguardar /ready; depois Web e conferir
   /api/diagnostico, os quatro painéis, fontes, Radar, um edital misto, documentação,
   preços, comparação, central de oportunidade de homologação e permissões.
   Não ativar vendas nem testar transação real. Não gerar parecer pago sem necessidade.
5. Se falhar, restaurar a imagem anterior de cada serviço afetado; nenhum dado novo
   de schema foi introduzido. Não apagar cache de outras funcionalidades; o prefixo
   de checkpoint público é exclusivo. Verificar logs e reimplantar correção revisada.

## Critérios ainda pendentes de homologação ou módulo futuro

- Backup externo autorizado/criptografado com restauração ensaiada em novo banco;
  SMTP e gateway sandbox com credenciais legítimas, webhooks e casos de conciliação
  reais; 2 empresas e 4 papéis em homologação; teste de carga, logs e SLOs.
- Coleta histórica com janelas fixas, reconciliação de paginação mutável, cobertura de
  todos os conectores e acompanhamento de fontes externas; OCR worker e formatos
  adicionais, pipeline documental persistente e cobertura por página.
- Perfil empresarial rico, elegibilidade baseada em evidências, diferenciação
  de local do órgão/execução, unidades comparáveis, inteligência concorrencial
  e preço contratado/pago com respectivas evidências.
- Evolução da central para colaboração, custos persistentes, aprovações, dossiê
  versionado e acompanhamento pós-vitória. Agentes especializados reais e
  avaliação de qualidade da Hexa; gestão de atas, contratos, obrigações, aditivos,
  entregas, faturamento, recebimentos e BI são etapas seguintes.
- Controle comercial: planos permanecem desativados até critérios de homologação.

Este é um incremento funcional e conservador, não uma promessa de ausência absoluta
de erros nem uma homologação de produção sem CI. Nenhum dado de empresa, valor,
crédito, permissão, preço ou migration existente foi removido/modificado na produção.
