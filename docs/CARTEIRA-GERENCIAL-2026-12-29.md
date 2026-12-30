# LicitAI Pro — Carteira gerencial de licitações

29/12/2026. Incremento da Central de Prioridades (commit 3d99213, CI nº 137
aprovada). A cópia de trabalho inicial foi conferida byte a byte com os 825
arquivos do pacote anterior, SHA-256
`fc57695916f2d811d83df2207204ac53cc9663578e30706ad05d536980dfab00`.

## Entrega e limites

- Visão opt-in no pipeline, botão **Ver carteira completa**, sem interromper
  a central de prioridades, monitor de alterações ou quadro de oportunidades.
  O quadro continua usando seu endpoint existente e sinaliza seu teto de 500
  registros, quando atingido.
- Novo GET autenticado `/opportunities/carteira` com contagem integral da carteira
  visível, etapas, decisões registradas, propostas na etapa atual, ganhas,
  perdidas, arquivadas e oportunidades sem decisão. As etapas não finais
  incluem todas as etapas exceto ganha, perdida e arquivada, mesmo que exista
  decisão de não participar. Não é uma projeção financeira.
- Taxa de vitória registrada = ganhas / (ganhas + perdidas). Sem resultados
  registrados, a taxa é indisponível (não 0%). Arquivadas ficam fora do
  denominador. O estado atual do pipeline não prova adjudicação, homologação,
  assinatura contratual ou pagamento.
- Indicadores globais independentes dos filtros de etapa e decisão; lista
  paginada com 25 registros, ordenada por atualização descendente e ID
  ascendente. Página fora do total é ajustada ao fim da lista (página 1
  para lista vazia). O total e a página usam a mesma consulta PostgreSQL.
  Cada consulta é uma fotografia do momento; alterações entre páginas
  podem mudar sua composição, não se trata de exportação congelada.
- Filtros validados; não aceitam tenant, empresa ou limite arbitrário da URL.
  O escopo vem da sessão e das policies RLS existentes. A resposta privada
  usa `Cache-Control: private, no-store`. Mesmas permissões de operação
  que o pipeline; perfil aluno não pode acessá-la.
- A interface só carrega o recurso quando expandido, descarta respostas
  de consultas antigas em trocas de filtros/páginas e consulta novamente
  após uma movimentação ou decisão bem-sucedida no quadro. Se o Core
  antigo ou uma falha impedir a consulta, a carteira informa indisponibilidade
  sem confundi-la com uma carteira vazia; as demais funções seguem disponíveis.
- Nenhuma mudança de esquema, dependência, configuração, rota antiga ou
  concessão de permissões. Nenhum efeito automático em decisão, prazo,
  proposta, resultado, cobrança ou dados de produção.

## Validação em ambiente isolado

| Verificação                          | Resultado                           |
| ------------------------------------ | ----------------------------------- |
| Core com PostgreSQL real descartável | 68 arquivos, 1.099 testes aprovados |
| Web                                  | 27 arquivos, 97 testes aprovados    |
| Shared                               | 18 arquivos, 154 testes aprovados   |
| Total JavaScript/TypeScript          | 1.350 testes aprovados              |
| Core lint e build                    | aprovados                           |
| Web lint / checagem de tipos         | aprovados                           |
| Web build                            | 94/94 páginas geradas               |
| Contrato de ambiente                 | aprovado                            |

Cinco cenários de integração exercitam 509 oportunidades, a listagem legada,
totais integrais, ordenação com datas iguais, páginas sem sobreposição,
filtros, ausência de decisão, página além do total, resposta vazia, rejeição
de filtros inválidos, autenticação, autorização e isolamento entre duas
empresas de um tenant e outro tenant. Quatro testes Web cobrem caminho da
consulta, taxa de resultados, resposta inconsistente e ajuste de página.

As 49 migrations foram preservadas. O PostgreSQL descartável usou cópia de
teste das migrations em que se omitiu somente a instrução de criação da
extensão pgcrypto indisponível localmente; a CI nº 137 aprovou o caminho
original da base anterior. Instalação de dependências prévia reutilizada;
a nova CI integral é obrigatória antes de publicar. Nenhuma alteração em
Python, Site, RabbitMQ, infraestrutura ou lockfile.

## Publicação segura

1. Confirmar que a main ainda corresponde ao commit 3d99213. Extrair
   o ZIP sobre o repositório Git, preservando .git, .env e arquivos locais.
2. Commit/push; aguardar todos os seis jobs da CI da **nova** versão.
3. Redeploy Core antes do Web; confirmar readiness e diagnóstico.
4. Verificar quadro/agenda/central de prioridades anteriores e carteira
   gerencial autenticada, filtros, paginação, estados vazios e diferentes
   sessões de homologação. Não criar dados de teste em produção.
5. Se houver problema, voltar ao deploy aprovado anterior de Core/Web;
   não há necessidade de rollback de schema.

## Próximos incrementos propostos

- Paginação da fila de pendências vencidas e visibilidade de responsáveis/SLA.
- Gestão pós-vitória: adjudicação, homologação, contratos, atas, vigências,
  execução, entregas, aditivos, garantias e recebimentos, com modelo de dados
  específico e migrações revisadas (não inferir contrato pelo estado ganha).
- Inteligência analítica por órgão, objeto, período, concorrência e histórico;
  distinguir estimativas de resultados confirmados e documentar denominadores.
- Testes de carga sobre bases grandes; backup externo com restauração
  demonstrada, testes E2E por papel com credenciais de homologação,
  homologação de gateway e observabilidade de produção.
