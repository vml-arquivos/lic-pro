# Prontidão empresarial prévia — 31/12/2026

## O que mudou

A conferência preventiva aparece no painel existente "Passo a passo" da oportunidade ativa, sem adicionar menu. Antes de criar um checklist, consulta o modelo sugerido pela modalidade, sem gravar nada. Quando existe checklist de habilitação, usa suas linhas reais (inclusive uma lista vazia). A lista mostra cinco itens por página e mantém todos acessíveis; os itens obrigatórios da lista com sinais de atenção vêm primeiro.

## Critérios e limites

- Compara possíveis cadastros por tipo do documento e datas civis em America/Sao_Paulo. Não lê o conteúdo do arquivo nem valida o emissor.
- Havendo data cadastrada ainda não ultrapassada, considera a mais distante; uma data ausente nunca equivale a validade ilimitada. Mantém contagens de cadastros com datas ultrapassadas.
- Distingue falta de cadastro, vencido, vence antes, vence no mesmo dia, ausência de validade, falta de referência de prazo e data posterior ao encerramento informado.
- Atestados, declarações e itens não reconhecidos sempre exigem conferência humana, inclusive quando há cadastro com o mesmo tipo. Marcações existentes são mostradas separadamente; não comprovam adequação.
- Encerramento ausente, já decorrido, divergência entre os dois campos ou fonte que indica suspensão/resultado impedem usar a data como referência. Datas divergentes são apresentadas sem escolher uma delas.
- O perfil exibido é o cadastro da empresa da sessão (segmento, atividade CNAE, porte, UF); a UF do edital não implica lugar de entrega. Não estima capacidade produtiva ou logística, pontuação de habilitação ou chance de vencer.
- A marcação de checklist, a geração de tarefas, a agenda, a decisão e a automação legada de preparação permanecem inalteradas. Na esteira existente, a contagem visual de documentos "com data em dia" deixa de incluir os sem validade.

## Arquitetura e segurança

GET /opportunities/:id/prontidao: somente leitura, cache privado/no-store, timeout de consulta de cinco segundos, autorização operacional, UUID, query estrita, empresa explícita da sessão, vínculo e empresa ativos, isolamento tenant/empresa e RLS. Usa uma consulta consistente para oportunidade, perfil, checklist e documentos, sem trazer números de documentos ou URLs para a nova tela. Agrupa documentos por tipo e reaproveita as classificações. Retorna 404 genérico para oportunidades inacessíveis. Não usa o questionário de perfil por tenant como se fosse perfil de uma empresa específica.
A interface tem carregamento/erro independente; não bloqueia o passo a passo. O painel é ocultado após proposta, ganho, perda, arquivamento ou decisão de não participar.

## Validação/publicação

Testes unitários para prazos/validade e apresentação, integração PostgreSQL real com empresas do mesmo tenant, outro tenant, papel e vínculo revogado, além da suíte integral e build. Não há migração, variável, dependência ou container novo. Após commit/push, redeploy apenas Core API e Web. A validação final autenticada em produção requer acesso à empresa da sessão.
