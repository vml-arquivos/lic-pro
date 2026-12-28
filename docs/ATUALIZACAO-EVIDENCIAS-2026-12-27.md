# LicitAI Pro — evidências navegáveis, originais e prazos confiáveis

Base funcional: pacote `lic-pro-main-estabilizacao-2026-12-27.zip`, enviado pelo responsável ao GitHub. Durante o redeploy, o Coolify identificou o HEAD `34de02f84bbfdea9a3941b68f2bb0c01ca5d7aef` da branch main. Este pacote pressupõe que o conteúdo enviado corresponde ao pacote de estabilização; se houve outras alterações depois, comparar e integrar em vez de sobrescrever.

## O que foi aprimorado

- O trecho de cada fato extraído mantém seu arquivo e número de página. Quando há correspondência inequívoca com um arquivo lido, o botão **Conferir página X no documento** abre o leitor na página indicada, levando o foco até ela. Se houver ambiguidades de nome ou páginas ausentes, não cria um atalho incorreto.
- Leitor com seletor de páginas, pesquisa no texto, realce, feedback para pesquisas sem resultados e botão de nova tentativa em caso de erro.
- Abertura explícita do arquivo original publicado, inclusive quando não foi selecionado para a leitura ou quando o formato não é suportado. Para PDFs dentro de ZIPs, o link aponta ao arquivo original publicado, não simula um link direto ao PDF extraído.
- Aceita somente links web sem credenciais embutidas; normaliza o host PNCP para o endereço www usado pelo backend. Se não houver URL válida, informa que o link está indisponível.
- Diferencia leitura em andamento da falha automática; os originais continuam disponíveis se a leitura falhar.
- O alerta de cobertura parcial ocupa a largura do painel, sem competir com os grupos de fatos.
- A suíte de testes web passa a usar descoberta automática de todos os testes no módulo, incluindo os testes existentes do robô de lances que não estavam na lista explícita.

## Correção de prazo no dossiê (PDF e Excel)

A homologação do edital DNIT em produção retornou início de propostas em 24/12/2026 e prazo final em 22/02/2027. O dossiê anterior mostrava um alerta de abertura já passada, embora o recebimento ainda tivesse prazo futuro. Foi corrigida a análise compartilhada pelo PDF e Excel:

- Usa o encerramento informado, com hora e fuso, para calcular tempo disponível. O início do recebimento é apenas contextual.
- Distingue prazo futuro, encerramento em até 24 horas, instante exato do encerramento e prazo já terminado; evita arredondar minutos vencidos como prazo restante.
- Se houver data final ausente, sem hora/fuso, datas incoerentes ou situação impeditiva (suspensão, revogação, anulação, encerramento etc.), orienta confirmar no portal antes de preparar proposta. Não afirma que o recebimento está aberto apenas porque existe uma data futura.
- Não muda os dados da fonte nem a API pública contratada; corrige texto, classificação e próximos passos da análise no dossiê.

## Compatibilidade e validação

- Atualiza o painel web e a função de análise de oportunidade da Core API. Não muda endpoints, modelo de dados, IA, configuração de produção, banco, esquema ou migrations.
- Testes específicos do dossiê: 16 aprovados, incluindo início passado com encerramento futuro, limite de 24 horas, instante final, datas inválidas ou incompletas e situação impeditiva. Suíte completa executável sem PostgreSQL: 841 testes da API e 62 do web aprovados, sem falhas (16 testes do dossiê incluídos nos 841). 219 testes de integração dependentes de PostgreSQL foram pulados no ambiente local. Tipagem, lint dos arquivos alterados e formatação aprovados. Build da Core API e build de produção do painel (94 páginas geradas) concluídos; o build reportou avisos de autoprefixer em CSS preexistente, sem impedir a compilação.
- Testes de componentes no navegador autenticado ainda requerem sessão ativa e homologação; os testes unitários validam lógica de referência, não substituem a interação visual.
- O arquivo `pnpm-lock.yaml`, o `pnpm-workspace.yaml` e todas as migrations permanecem idênticos ao pacote anterior.

## Validação observada da versão base em produção

No Coolify os quatro recursos `licite-core-api`, `licite-ai`, `licite-web` e `licite-site` publicaram o commit `34de02f`, passaram pelos healthchecks e concluíram os rolling updates. A API respondeu pronta, com banco e Redis acessíveis; o site público abriu. Nenhum banco, worker, RabbitMQ ou migration foi redeployado.

Na sessão administrativa reconectada:

- O radar no modo livre preservou `sem_perfil=1` ao buscar e limpar filtros. A busca de "cadeira" retornou 883 editais e compatibilidades variadas, embora tenha demorado; a lentidão precisa ser investigada separadamente.
- O edital DNIT mostrou consórcio aceito, visita com alternativa por declaração e garantia adicional condicional, sem as antigas falsas conclusões de exigência de amostra, exclusividade ME/EPP ou garantia de 85% do contrato.
- Uma análise de IA foi gerada com referências ao edital e cobertura explicitamente parcial. O PDF de 36 páginas foi lido; o ZIP de anexos continuou sem download. Não se confirma a ausência de requisitos dos anexos.
- As abas Visão geral, Documentos, Mercado, Histórico e Análise IA abriram. O relatório foi montado e liberou o botão Salvar em PDF. O problema de prazo do relatório motivou a correção desta nova versão, que ainda depende de push e redeploy. O Excel e todos os perfis de acesso não foram homologados ponta a ponta nesta rodada.

## Implantação

Copiar a nova versão para o repositório previamente atualizado, conferir os arquivos no GitHub Desktop e publicar manualmente. Após o push, fazer redeploy de `licite-core-api` e, após verificar o healthcheck e a prontidão, de `licite-web`. Não reiniciar bancos, IA, serviços de ingestão, site ou migrations.

Homologar no edital DNIT da auditoria: aba Documentos, abrir a evidência, conferir página original, navegar pelo seletor, procurar termo que existe/não existe, abrir originais de PDF e ZIP, validar aviso de leitura parcial e erro de leitura. Conferir também o PDF e o Excel: o prazo final futuro não pode gerar alerta de prazo vencido. Em caso de falha, reverter o serviço afetado, sem substituir dados.
