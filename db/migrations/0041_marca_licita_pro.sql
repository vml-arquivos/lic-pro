-- Nome novo da marca: Licita Pro. Troca só os nomes já gravados com o nome antigo;
-- códigos e endereços internos (slug) continuam iguais.
UPDATE planos SET nome = 'Curso Licita Pro' WHERE nome = 'Curso Licite Comigo';
UPDATE planos SET turma_nome = 'Curso Licita Pro' WHERE turma_nome = 'Curso Licite Comigo';

UPDATE turmas t
   SET nome = 'Curso Licita Pro'
 WHERE t.nome = 'Curso Licite Comigo'
   AND NOT EXISTS (
     SELECT 1 FROM turmas o WHERE o.tenant_id = t.tenant_id AND o.nome = 'Curso Licita Pro'
   );

UPDATE tenants SET nome = 'Licita Pro', updated_at = now() WHERE nome = 'Licite Comigo';
