-- Nome novo da marca: LicitAI Pro. Troca só os nomes já gravados com o nome anterior
-- (Licita Pro ou Licite Comigo); códigos, slugs e nomes internos continuam iguais.
UPDATE planos SET nome = 'Curso LicitAI Pro'
 WHERE nome IN ('Curso Licita Pro', 'Curso Licite Comigo');
UPDATE planos SET turma_nome = 'Curso LicitAI Pro'
 WHERE turma_nome IN ('Curso Licita Pro', 'Curso Licite Comigo');
UPDATE planos SET descricao = replace(descricao, 'Licita Pro', 'LicitAI Pro'), updated_at = now()
 WHERE descricao LIKE '%Licita Pro%';

UPDATE turmas t
   SET nome = 'Curso LicitAI Pro'
 WHERE t.nome IN ('Curso Licita Pro', 'Curso Licite Comigo')
   AND NOT EXISTS (
     SELECT 1 FROM turmas o WHERE o.tenant_id = t.tenant_id AND o.nome = 'Curso LicitAI Pro'
   );

UPDATE tenants SET nome = 'LicitAI Pro', updated_at = now()
 WHERE nome IN ('Licita Pro', 'Licite Comigo');
