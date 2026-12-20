-- Em produção o serviço de IA conecta ao banco com o mesmo usuário do core-api (licite_core).
-- Esse usuário só lia as tabelas da IA, então toda pergunta ao Hexa falhava ao registrar o uso
-- ("permission denied for table cotas_ia"). Aqui o licite_core recebe as mesmas permissões que
-- o licite_ai já tem nas tabelas da IA. O isolamento por empresa continua: todas essas tabelas
-- têm RLS forçada pelo tenant da sessão.
GRANT SELECT, INSERT, UPDATE ON cotas_ia, uso_ia TO licite_core;
GRANT SELECT, INSERT, UPDATE ON edital_chunks TO licite_core;
GRANT SELECT, INSERT, UPDATE ON analises_ia TO licite_core;
GRANT SELECT, INSERT, UPDATE, DELETE ON ana_conversas TO licite_core;
GRANT SELECT, INSERT, DELETE ON ana_mensagens, ana_tool_calls TO licite_core;
GRANT SELECT, INSERT, UPDATE ON ana_retencao_execucoes TO licite_core;
GRANT SELECT ON glossario_termos, edital_versoes TO licite_core;
GRANT SELECT ON trilhas, modulos, aulas, quizzes, quiz_questoes TO licite_core;
