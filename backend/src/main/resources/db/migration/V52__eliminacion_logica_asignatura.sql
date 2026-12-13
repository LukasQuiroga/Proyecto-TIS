ALTER TABLE academico.asignatura
    ADD COLUMN eliminado_en TIMESTAMPTZ,
    ADD COLUMN eliminado_por BIGINT;

CREATE VIEW academico.materia_visible AS
SELECT m.*
FROM academico.materia m
JOIN academico.asignatura a USING (id_asignatura)
WHERE a.eliminado_en IS NULL;
