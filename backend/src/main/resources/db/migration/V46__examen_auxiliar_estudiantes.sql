CREATE TABLE IF NOT EXISTS academico.examen_auxiliar (
    id_examen BIGINT NOT NULL
        REFERENCES academico.examen (id_examen)
        ON DELETE CASCADE,
    id_usuario BIGINT NOT NULL
        REFERENCES seguridad.usuario (id_usuario)
        ON DELETE CASCADE,
    fecha_asignacion TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (id_examen, id_usuario)
);

CREATE INDEX IF NOT EXISTS idx_examen_auxiliar_usuario
    ON academico.examen_auxiliar (id_usuario);
