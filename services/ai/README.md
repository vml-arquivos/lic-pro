# IA, Reader e Hexa

A Fase 3 transforma este serviço em uma base segura para Reader/RAG e Hexa:

- `POST /reader/ingest` extrai texto de PDF, preserva página, identifica headings/cláusulas, cria chunks estruturais e embeddings por provider configurável; o pedido de OCR retorna `ocr_not_configured` enquanto não houver worker habilitado, sem fingir fallback;
- `POST /reader/analyze` recupera chunks apenas dentro do tenant/edital e devolve resumo, riscos, pontos de atenção, checklist, perguntas e evidências;
- `POST /ana/chat/stream` devolve SSE, respeita rate limit/cotas e usa somente as ferramentas de leitura `buscar_editais`, `ler_analise_edital` e `explicar_conceito`;
- **Hexa por painel (v2):** o Hexa fala de um jeito para cada painel (empresa, aluno, mentoria, administração, colaborador; `src/personas.py`). O painel vem do cabeçalho `x-acting-as` repassado pelo site, e só a equipe da plataforma pode "ver como" outra área. Com `CORE_API_INTERNAL_URL` configurado, o Hexa lê o resumo da conta (`GET /ana/contexto` do core-api) e busca licitações abertas reais (`GET /editais`) **com o token do próprio usuário**: valem as mesmas permissões, o isolamento por conta e os nichos que ele teria nas telas. Sem essa URL, ou se o core-api não responder, o Hexa continua com respostas gerais e nunca inventa dados. Ferramentas novas, todas só leitura: `resumo_do_painel`, `guia_do_sistema` (`src/guia.py`, textos fixos e links reais) e `buscar_editais` (agora consulta de verdade);
- o provider de LLM inicial é `fake`, substituível por configuração após revisão de prompt, custos e privacidade; o prompt enviado pelo usuário (`pergunta`) é separado da fonte persistida e toda resposta deve citar evidências;
- o texto do Hexa deixa claro que a saída não é conclusão jurídica nem promessa de vitória;
- `ANA_HISTORY_RETENTION_DAYS` configura `python -m src.retention`, job que exclui histórico expirado, grava contadores/status em `ana_retencao_execucoes` e registra falhas. Ele deve ser agendado fora do processo web, por cron/Coolify Job ou scheduler operacional revisado.

A implementação usa stores em memória para testes e adapters PostgreSQL em `src/postgres.py`. Em produção, as conexões usam a role `licite_ai`, configuram `app.tenant_id`/`app.user_id` em cada transação e gravam chunks, análises, mensagens e tool calls nas tabelas protegidas por RLS.

Dados pessoais desnecessários não devem ser enviados ao LLM. `src/privacy.py` mascara CPF e e-mail antes de argumentos de auditoria. Os documentos LGPD são rascunhos em `docs/legal/` e precisam de revisão por advogado.

```bash
pip install -e '.[dev]'
ruff check src tests
mypy src
pytest
uvicorn src.main:app --reload --port 8000
```

## Gemini pela Vertex AI (conta pós-paga do Google Cloud)

Com `LLM_PROVIDER=vertex` e `EMBEDDING_PROVIDER=vertex`, o serviço chama o Gemini pela Vertex AI
(no console aparece como "Agent Platform API", `aiplatform.googleapis.com`). A cobrança vai para a
conta de faturamento do Google Cloud, sem crédito pré-pago do AI Studio.

1. No projeto do Google Cloud, ative a Agent Platform API (antiga Vertex AI API).
2. Crie uma conta de serviço com o papel "Usuário da Vertex AI" e gere uma chave JSON.
3. No licite-ai: `VERTEX_PROJECT_ID` (ID do projeto), `VERTEX_CREDENTIALS_JSON` (conteúdo do .json),
   `LLM_MODEL` (por exemplo `gemini-2.5-flash`; o prefixo `google/` é posto sozinho) e, se quiser,
   `VERTEX_LOCATION` (padrão `global`) e `VERTEX_EMBEDDING_LOCATION` (padrão `us-central1`).

O token de acesso da conta de serviço dura 1 hora e é renovado sozinho 5 minutos antes de vencer.
