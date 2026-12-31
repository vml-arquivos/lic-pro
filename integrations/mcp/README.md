# Conector MCP local — LicitAI Pro

Servidor MCP via STDIO para clientes que permitem executar um subprocesso local. Somente leitura, para a empresa autorizada. Não é uma URL MCP remota.

## Preparar o conector

Com Python 3.12, crie um ambiente virtual dedicado e instale:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r integrations/mcp/requirements.txt
```

O administrador habilita a integração no Core API. Em Conta, selecione a empresa ativa, dê consentimento e gere a credencial de 30 minutos. Configure o ambiente protegido do cliente MCP:

- `LICITAI_API_URL`: origem HTTPS oficial do Core API, sem caminho, credenciais nem consulta.
- `LICITAI_MCP_TOKEN`: credencial temporária emitida na conta.

Configure o cliente para iniciar o comando local `.venv/bin/python` com argumento de caminho absoluto de `integrations/mcp/server.py` e transporte STDIO. A convenção de configuração depende do cliente; use caminhos absolutos e seu recurso seguro de variáveis/segredos (não salve token em arquivo compartilhado). Se o cliente não dispõe de execução local, esta versão não é compatível. O processo recebe a credencial por ambiente e não a imprime.

Ferramentas: `consultar_carteira`, `consultar_estrategia`, `consultar_prioridades`. Não permitem alteração da empresa, consultas arbitrárias ou operações de escrita. Ao expirar ou revogar, reinicie o conector com nova credencial autorizada. Dados retornados podem permanecer no cliente; use apenas aplicativos confiáveis e autorizados. Não compartilhe segredo/token em conversas.

## Testes de protocolo

```sh
.venv/bin/python -m unittest discover -s integrations/mcp/tests -v
```

O teste abre sessão MCP real em subprocesso e usa API simulada, sem credenciais ou dados de produção. Testes de API com PostgreSQL ficam no serviço Core API. A integração não adiciona container nem dependências ao runtime da aplicação.
