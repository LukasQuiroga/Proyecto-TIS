-- La tabla conserva el examen y todas sus relaciones para auditoría.
ALTER TABLE academico.examen
    ADD COLUMN IF NOT EXISTS eliminado_en TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS eliminado_por BIGINT;

CREATE OR REPLACE VIEW academico.examen_visible AS
SELECT *
FROM academico.examen
WHERE eliminado_en IS NULL
  AND id_materia IN (SELECT id_materia FROM academico.materia_visible);
