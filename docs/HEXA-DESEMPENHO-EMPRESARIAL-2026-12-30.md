# Hexa — experiência empresarial

## Objetivo

Complementar as indicações do Hexa com os resultados efetivamente marcados na carteira da própria empresa, sem usar essa informação para modificar a nota, ordenação, projeções de valor homologado, margem, lucro ou qualquer cálculo de chance de vitória.

## Implementação

- `GET /analise/desempenho-empresa?ids=<lista>` aceita de 1 a 10 UUIDs, sem seleção de empresa por parâmetro e sem acesso de aluno, mentor ou plataforma.
- Identidade e papel são verificados pela camada global de autenticação. A rota exige o identificador empresarial da sessão e revalida no PostgreSQL o vínculo ativo da pessoa à empresa ativa no tenant.
- Os alvos usam os filtros de catálogo do ranking, incluindo nicho quando aplicável. O histórico usa somente registros da carteira com o mesmo tenant e empresa, situação atual `ganha` ou `perdida`, mesma UF e código de modalidade; exclui o identificador do edital alvo.
- Trata os casos de empresa não vinculada, ausência de UF/modalidade, carteira sem resultados, carregamento e falha como estados distintos. Uma falha na consulta não bloqueia as indicações.
- A consulta usa timeout local de 5 segundos, em lote, sem chamadas a fornecedores externos. Não altera dados da carteira nem consome créditos de IA.
- A tela é exibida apenas para sessões de empresa e colaborador com o papel correspondente; visualizar como empresa em uma sessão de plataforma não libera o novo acesso.
- O histórico é descritivo: registros marcados na carteira em todo o período disponível, não verificação de adjudicação, participação efetiva, probabilidade, margem ou garantia. Registros excluídos da carteira não são considerados.

## Validação

- PostgreSQL real com as 52 migrations já existentes: suíte integral da Core API (1.138 testes) e isolamento por tenant e empresa, ausência de vínculo, revogação, limite de IDs, papéis, dados faltantes, edital atual excluído e estados não finais excluídos.
- Shared: 157 testes.
- Web: 116 testes, incluindo estados de experiência empresarial e cenário histórico anterior.
- TypeScript, ESLint, build, formatação e contrato de ambiente.
- Nenhuma migration, dependência, configuração secreta, alteração de cobrança ou envio de mensagens nesta entrega.

## Publicação

Aplicar o pacote sobre o repositório na mesma base do último push, revisar o diff, commit e push. Aguardar os seis jobs da CI; redeploy Core API e validar `/ready`; redeploy Web após a API saudável. Validar a interface das indicações em conta empresarial vinculada, com resultados registrados e sem resultados, respectivamente. Não registrar resultados fictícios em produção para testar.

A entrega é candidata a publicação, não foi implantada no ambiente de produção. A próxima publicação depende do commit/push deste pacote. Não há garantia absoluta de ausência de regressão; a suíte e o smoke pós-publicação são gates de redução de risco.
