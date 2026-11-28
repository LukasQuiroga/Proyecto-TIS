ALTER TABLE academico.ingreso_examen
    ADD COLUMN metodo_registro VARCHAR(20);

ALTER TABLE academico.ingreso_examen
    ADD CONSTRAINT chk_ingreso_examen_metodo_registro
    CHECK (
        metodo_registro IN ('QR', 'CODIGO', 'DOCUMENTO')
    );
