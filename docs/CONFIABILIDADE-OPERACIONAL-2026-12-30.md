# Confiabilidade operacional — 30/12/2026

## Base e escopo

Base implantada informada/verificada na rodada anterior:
`3c82e4e5d46da724970a20e9391631423629552c` (main, CI #141).
O pacote de aditivos/renovações usado como base foi conferido byte a byte.
As 52 migrations são mantidas integralmente; não é necessário criar banco nem
alterar dados de contratos para publicar esta versão. Core e Web devem ser
publicados no mesmo commit. Não há novas variáveis obrigatórias.

## Coleta PNCP: cobertura observada e retenção de progresso

- Rodadas agendadas, acesso e sincronização manual no painel dividem as janelas
  em dias civis de Brasília, por feed e modalidade. Cada página é gravada
  idempotentemente antes do checkpoint.
- A rodada completa atende também à pendência mais antiga de cada
  feed/modalidade. Todas as janelas planejadas são registradas antes de sair
  para a fonte, inclusive as que um HTTP 429 impediria de consultar.
- O orçamento por feed/modalidade continua limitado a 200 páginas configuradas,
  com mínimo de uma página por dia planejado (até 31 dias incluindo backlog);
  sondagens da primeira página contam no orçamento. Concorrência continua
  limitada a 6 e a pausa/Retry-After é respeitada. Não aumentar o limite sem medir.
- O cursor v2 fica em `cache_fontes` com expiração infinita até reconciliação.
  O cursor v1 ainda existente é reaberto desde a página 1 por dia, sem presumir
  que a página anterior era uma evidência suficiente.
- Uma varredura segmentada só é encerrada após duas observações coerentes e
  convergentes (fingerprints, metadados e contagens quando fornecidas). Mudança de
  primeira página, paginação contraditória ou contagem divergente mantém a
  pendência. Uma varredura completa em uma só execução pode encerrar a janela.
- Dados com data de atualização estritamente anterior à versão gravada não
  sobrescrevem os mais recentes. Datas ausentes ou iguais não permitem deduzir
  qual versão é mais nova; mantêm-se as regras do catálogo.
- Execuções órfãs por crash/redeploy são encerradas somente após obter a trava
  exclusiva de coleta. O painel Fontes informa número e data da pendência mais antiga.
  A inatividade de uma modalidade removida da configuração não apaga suas pendências.
- **Limite:** PNCP não fornece snapshot imutável para estes endpoints. Duas
  leituras convergentes são evidência observacional, não garantia absoluta de
  inexistência de registros omitidos pela fonte. A ausência de pendências não
  comprova cobertura histórica anterior às janelas registradas.

### Operação após publicação

1. Conferir o commit e a CI. Verificar backup recente, recursos e espaço antes do
   rolling redeploy de Core e Web. Migrations existentes devem continuar em 0052.
2. Em Administração > Fontes, conferir execução após inicialização; selecionar
   7/15/30 dias em “Sincronizar agora” se houver lacunas históricas conhecidas.
   Uma janela de 30 dias é deliberadamente parcelada para não sobrecarregar o PNCP;
   não iniciar várias coletas em paralelo. Observar a redução das pendências ao
   longo das rodadas completas (especialmente dias já encerrados).
3. Conferir catálogo, data de atualização, detalhes, portal de origem, propostas,
   alertas, dossiê e exportações. Comparar amostra com a fonte oficial.
4. Se pendências antigas crescerem continuamente, observar status HTTP, tempo por
   feed/modalidade, idade das janelas, volume e capacidade antes de ajustar limites.
   Não limpar as chaves v2 para “zerar” o painel.

## Diagnóstico de integrações

O teste de preços aceita CATMAT de 4 a 9 dígitos, padronizado em 460789.
Resultado parcial, vazio e falha são distintos. Vazio em um CATMAT não comprova
indisponibilidade do Compras.gov.br. O teste PNCP valida a lista e trata HTTP 204
como resposta sem dados, não como erro JSON. O teste SMTP negocia conexão e
autenticação (se configurada), fecha a conexão e não envia mensagem.

Na última verificação de produção anterior a esta entrega, PNCP lista/detalhes
responderam; Compras.gov respondeu sem preços no CATMAT da amostra. Asaas e
SMTP não estavam configurados. A nova versão não inventa preços ou credenciais.

### Ativar pagamentos: decisão do proprietário

Não ativar cobrança sem chaves e decisão sobre provedor/ambiente. Inserir
segredos diretamente nos campos protegidos do recurso Core no Coolify:

- Asaas: `PAYMENT_PROVIDER=asaas`, `ASAAS_ENV=sandbox`, `ASAAS_API_KEY`,
  `ASAAS_WEBHOOK_TOKEN` (mínimo 16 caracteres). Webhook: `<API_URL>/webhooks/asaas`.
- Alternativa Mercado Pago: `PAYMENT_PROVIDER=mercadopago`,
  `MERCADOPAGO_ACCESS_TOKEN` (credencial de teste inicialmente),
  `MERCADOPAGO_WEBHOOK_SECRET` (mínimo 16 caracteres). Webhook:
  `<API_URL>/webhooks/mercadopago` (pagamentos, planos e assinaturas).

Somente um provedor escolhido. Confirmar ping, webhook autenticado e ciclo
sandbox idempotente antes de habilitar venda real. Não colocar segredos em Git,
ZIP, logs ou mensagens de chat. Não criar cobrança real apenas para testar.

### Ativar e-mail

Definir `EMAIL_PROVIDER=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` e, quando
exigido pelo provedor, `SMTP_USER` e `SMTP_PASSWORD` juntos. Usar TLS (porta 465
ou STARTTLS na porta 587) com remetente/domínio verificado no provedor.
Confirmar diagnóstico e depois enviar um convite/alerta controlado a destinatário
autorizado. O teste de conexão não comprova entrega na caixa de entrada.
Manter cadastro aberto desligado enquanto SMTP estiver indisponível.

## Backup e recuperação

CI passa a exigir a restauração real de um pg_dump custom de um banco de teste
em outro banco local descartável. Compara tabelas, contagens, linha-fixture,
migrations, donos, ACLs efetivas, RLS, políticas e constraints. O script recusa
URLs que não sejam as permitidas de teste, e falha se a base-alvo já existir.
Nunca rodar esse script diretamente em produção.

O último backup produtivo visto antes desta atualização era local
(aproximadamente 55,25 MB, retenção de três cópias). Isso não protege contra
perda integral do servidor. Configurar destino externo autorizado e cifrado,
com retenção conforme RPO/RTO definidos pela operação; acesso mínimo, MFA,
segregação e alertas de falha. Testar restauração do arquivo produtivo em uma
instância isolada, com pgvector e roles apropriadas (roles/globals precisam de
procedimento de recuperação próprio). Validar dados, RLS e smoke autenticado
sem ligar schedulers/SMTP/cobrança do ambiente restaurado; medir RTO
e verificar o ponto recuperado (RPO). Nunca restaurar por cima da base ativa.

O alerta SSH de mudança de identidade exige verificar o fingerprint do host por
um canal administrativo independente antes de atualizar known_hosts. Não
desabilitar StrictHostKeyChecking, nem aceitar chave nova cegamente.

## CI e compatibilidade

- Python 3.12 e openpyxl 3.1.5 no job JS/TS; a ausência do leitor passa a falhar
  a suíte de XLSX quando `REQUIRE_OPENPYXL_TESTS=1`. Os documentos gerados são
  efetivamente abertos por um leitor independente.
- Novo ensaio de backup/restore no job Production migration path.
- Nenhuma migration anterior alterada. O arquivo de configuração é somente
  documentado; o lockfile permanece intacto.
- Validação local utiliza PostgreSQL 16 e arquivo de migrations de teste
  compatível com o servidor descartável (pgcrypto suprimido apenas na cópia
  local; a imagem oficial de migration permanece responsável pela CI).
- O próximo aceite produtivo exige o CI do novo commit e smoke em HTTPS,
  sessão com escopo de empresa, testes de integrações reais e monitoramento
  da reconciliação PNCP. Não há garantia absoluta de ausência de regressão
  em produção sem essa etapa.

## Evidência da validação desta entrega

| Suíte / verificação                     | Resultado local                                                 |
| --------------------------------------- | --------------------------------------------------------------- |
| Core API: PostgreSQL 16, fonte simulada | 1.128 testes, 73 arquivos, nenhum pulado                        |
| Web                                     | 110 testes, 30 arquivos; build Next.js (95 páginas)             |
| Shared                                  | 154 testes, 18 arquivos; build TypeScript                       |
| UI, bid-engine e realtime gateway       | 4 testes; builds TypeScript                                     |
| Retentativas de análise (Node)          | 6 testes                                                        |
| Exportação XLSX                         | openpyxl 3.1.5 presente, 7 testes nas duas suítes de exportação |
| Site público                            | Lint, tipos e build Next.js                                     |
| Core/Web                                | Lint, tipos e build aprovados                                   |
| Contrato de variáveis e formatação      | Aprovados                                                       |
| pg_dump/pg_restore descartável          | Comparação de dados e metadados aprovada                        |

Total: 1.396 testes Vitest e 6 testes Node aprovados, sem testes pulados nessas
suítes. Os testes de integração não acessam credenciais nem dados produtivos.
O proprietário confirmou que ainda não dispõe de credenciais de pagamento e
SMTP: nesta entrega a preparação permanece sem ativar cobrança ou envio.
A sessão administrativa expirou na tentativa de revalidação ao vivo, e o painel
redirecionou corretamente para login. Novo smoke autenticado após commit/push
e redeploy; o código deste ZIP ainda não está implantado.
