# LicitAI Pro — estratégia de liderança e integração MCP

Data: 30/12/2026. Diagnóstico de produto e engenharia; não é certificação de liderança de mercado.

## Evidências externas

- [MGI — Ano de 2025 é marcado pela inovação no mercado de compras públicas brasileiro](https://www.gov.br/gestao/pt-br/assuntos/noticias/2026/janeiro/ano-de-2025-e-marcado-pela-inovacao-no-mercado-de-compras-publicas-brasileiro): mais de um milhão de compras públicas em 2025, 481,7 mil de ME/EPP, R$ 272,6 bilhões para elas; 205 sistemas integrados ao PNCP no ano. Os dados não equivalem à receita potencial do SaaS.
- [OCDE — Digital transformation of public procurement (2025)](https://doi.org/10.1787/79651651-en): integração de ponta a ponta, adoção tecnológica e qualidade/utilização de dados são eixos estruturantes. Integração não significa concentrar todos os serviços em um processo.
- [Effecti — plataforma](https://effecti.com.br/plataforma/): divulga busca em mais de 1.400 portais, IA para edital, cadastro de propostas, monitoramento e lances. Cobertura é declarada pela empresa, não auditada aqui.
- [ConLicitação — gestão](https://conlicitacao.com.br/ferramentas/gerenciamento-de-licitacoes/): divulga distribuição de tarefas, alertas, prazos e centralização. Depoimentos comerciais não são pesquisa independente.
- [G2 — GovWin IQ x BidPrime](https://vendor.g2.com/compare/bidprime-vs-govwin-iq): referências internacionais de inteligência antecipada e dados contratuais; contexto de contratação diferente do brasileiro.
- [PNCP — dados e APIs](https://www.gov.br/pncp/pt-br/acesso-a-informacao/dados-abertos): fonte oficial de contratação pública. Validar cobertura por UF/órgão/modalidade, frescor e disponibilidade; não confundir cobertura PNCP com cobertura de todos os portais operacionais.

## Potencialização do que existe

| Módulo existente                          | Próxima evidência e evolução                                                                                                                  |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Radar, PNCP, alertas e histórico          | Matriz cobertura/frescor/falhas por fonte; PCA e rastreabilidade do edital à retificação; alerta sem duplicatas, links de origem.             |
| IA, leitores, Hexa                        | Benchmark rotulado de editais variados; evidências por documento/página; precisão, recall, abstinência, testes adversariais e revisão humana. |
| Agenda, carteira, estratégia e desempenho | Uma fotografia coerente por empresa; comparações descritivas com amostras, previsão somente após validação temporal.                          |
| Propostas, habilitação e operação         | Checklist compartilhado, responsáveis, prazos e trilha de evidências; medir tempo de operação em conta autenticada.                           |
| Contratos, execução e aditivos            | Integrar indicadores de execução, entregas, faturamento, reajustes, margens e riscos sem duplicar dados.                                      |
| Plataforma, conta e segurança             | Revisão de permissões por empresa, auditoria, recuperação e testes autenticados ponta a ponta, acessibilidade.                                |
| Integrações                               | MCP local de leitura nesta entrega; MCP remoto OAuth e conexões externas sob consentimento granular em ciclos seguintes.                      |

A liderança deve ser validada por benchmark com licitantes/consultorias de perfis distintos, tarefas idênticas, casos reais autorizados, custos, tempos, acurácia e satisfação; não declarar superioridade com base na quantidade de módulos ou marketing. Metas iniciais propostas (não medidas): pelo menos 95% de precisão dos campos críticos no conjunto rotulado, 100% de citações verificáveis para conclusões críticas, nenhuma exposição entre empresas, SLO de disponibilidade 99,9%, monitoramento p95 das consultas, execução dos testes de restauração e rollback, piloto de usabilidade e taxa de conclusão de tarefas. Definir baseline antes de prometer melhoria.

## MCP: entrega e fronteiras

O conector Python local implementa MCP real via STDIO, com SDK oficial fixado em 1.29.0 e HTTPX 0.28.1. A API usa uma credencial distinta do JWT de sessão. Não é um servidor MCP remoto HTTP; não publica endpoint /mcp e não implementa OAuth. Não permite ao LicitAI consumir servidores de terceiros nesta versão; é uma base para receber consultas de clientes MCP. Sem nova dependência no Core API ou no Web, containers ou migrations. O Python roda na máquina do cliente.

- Consulta apenas carteira gerencial, estratégia agrupada e agenda de prioridades; reutiliza consultas do produto.
- Emissão por administrador da empresa ativa com consentimento; credencial restrita às três ferramentas, 30 minutos, uma por usuário/empresa, substituível e revogável.
- RLS e associação ativa verificados novamente em cada consulta; não aceita identificador de tenant/empresa fornecido pelo aplicativo.
- Rate limiting local por processo; estabelecer limite distribuído antes de escalar a API. Auditoria registra emissão, revogação e ferramenta, sem conteúdo/credencial.
- Token é bearer e seu payload assinado (não cifrado), deve ser tratado como senha; nunca gravar em Git, logs ou prompts. A revogação bloqueia consultas futuras, não apaga informações já copiadas pelo aplicativo.
- O conector rejeita HTTP não TLS, redirecionamentos e proxies implícitos; tamanho de resposta limitado. Não executa comandos nem permite métodos de gravação.
- [MCP — transportes](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports) e [autorização](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization): STDIO e Streamable HTTP distintos; para conexão remota, implementar interoperabilidade OAuth conforme especificação vigente.
- SDK fixado nesta entrega para reprodutibilidade; validar compatibilidade com a geração seguinte antes de migrar, sem prometer suporte a todos os clientes.

## Implantação gradual

1. Commit e push desta atualização, CI verde; redeploy Core API e Web com MCP desligado. Validar /ready, sessão, navegação de empresa e módulos legados. Não trocar os outros containers nem configurar segredos durante esse redeploy.
2. Em ambiente controlado, cadastrar MCP_ENABLED=true e MCP_TOKEN_SECRET na configuração de runtime do Core API (segredo aleatório com pelo menos 32 caracteres, distinto de JWT_SECRET, guardado somente no gerenciador de segredos). API_URL deve ser a origem HTTPS oficial e pública. Redeploy apenas Core API. Nunca inserir o segredo no arquivo de exemplo.
3. Na Conta de um administrador com empresa ativa, verificar disponibilidade, aceitar consentimento e emitir credencial; executar o conector local conforme README. Testar isolamento com duas empresas e um operador, revogação e reemissão, expiração e trilha de auditoria. Não usar dados de clientes sem autorização.
4. Rollback imediato da integração: MCP_ENABLED=false e redeploy do Core API; os fluxos legados não dependem da integração. Se necessário voltar ao commit anterior, sem migrações novas.
5. Próxima fase MCP: servidor remoto Streamable HTTP com OAuth, PKCE/capacidades/escopos por ferramenta, catálogo de conexões externas com allowlist e consentimento, proteção contra SSRF e prompt injection, revisão de dados pessoais/retirada de consentimento, e testes com clientes-alvo. Não conceder escrita, acesso a credenciais ou execução autônoma por padrão.

## Validação local

- API: testes de integração PostgreSQL incluindo RLS, vínculo revogado, rejeição de JWT comum, escopo de ferramentas, troca e revogação de grant, adulteração e expiração.
- Protocolo: cliente SDK abre subprocesso STDIO, inicializa sessão, lista ferramentas, aciona as três ferramentas e verifica erros; API simulada por transporte de teste.
- Web, tipos, lint, build e contrato de ambiente: verificar resultados no relatório de entrega. Produção autenticada e clientes reais ainda precisam do teste depois do deploy e ativação.

Resultados executados nesta revisão: Core API 1.145 testes em 76 arquivos com PostgreSQL real e 52 migrações aplicadas; Web 123 testes em 34 arquivos; Shared 157 testes em 19 arquivos; conector MCP dois testes (sessão STDIO e validação de origem). TypeScript Core/Web, ESLint dos arquivos alterados, Prettier, contrato de ambiente e build Web aprovados. Build Web gerou 95 páginas estáticas. Advertências não fatais: depreciação do Vite CJS/pg e aviso Pydantic do SDK MCP. Não equivalem a teste da aplicação autenticada em produção, benchmark quantitativo de mercado ou validação de terceiros; CI da nova versão ainda precisa rodar após push.
