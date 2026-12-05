-- Renombra el permiso existente y conserva su identificador y asignaciones.
-- Si CONSULTAR_USUARIOS ya existe, transfiere las asignaciones antes de quitar
-- el registro anterior para evitar permisos duplicados.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM seguridad.permiso
        WHERE nombre_permiso = 'GESTIONAR_USUARIOS'
    ) AND EXISTS (
        SELECT 1 FROM seguridad.permiso
        WHERE nombre_permiso = 'CONSULTAR_USUARIOS'
    ) THEN
        INSERT INTO seguridad.rol_permiso (id_rol, id_permiso)
        SELECT rp.id_rol, consulta.id_permiso
        FROM seguridad.rol_permiso rp
        JOIN seguridad.permiso anterior
          ON anterior.id_permiso = rp.id_permiso
        JOIN seguridad.permiso consulta
          ON consulta.nombre_permiso = 'CONSULTAR_USUARIOS'
        WHERE anterior.nombre_permiso = 'GESTIONAR_USUARIOS'
        ON CONFLICT (id_rol, id_permiso) DO NOTHING;

        DELETE FROM seguridad.rol_permiso rp
        USING seguridad.permiso anterior
        WHERE rp.id_permiso = anterior.id_permiso
          AND anterior.nombre_permiso = 'GESTIONAR_USUARIOS';

        DELETE FROM seguridad.permiso
        WHERE nombre_permiso = 'GESTIONAR_USUARIOS';
    ELSE
        UPDATE seguridad.permiso
        SET nombre_permiso = 'CONSULTAR_USUARIOS'
        WHERE nombre_permiso = 'GESTIONAR_USUARIOS';
    END IF;
END $$;

UPDATE seguridad.permiso
SET descripcion = 'Consultar listado y detalle de usuarios'
WHERE nombre_permiso = 'CONSULTAR_USUARIOS';

-- La edición tiene su propio permiso configurable desde Roles y Permisos.
INSERT INTO seguridad.permiso (nombre_permiso, descripcion)
VALUES ('EDITAR_USUARIOS', 'Editar información de usuarios')
ON CONFLICT (nombre_permiso) DO UPDATE
SET descripcion = EXCLUDED.descripcion;

-- Inicialmente solo el administrador conserva la edición. El administrador
-- podrá asignar EDITAR_USUARIOS a otros roles desde la interfaz.
INSERT INTO seguridad.rol_permiso (id_rol, id_permiso)
SELECT r.id_rol, p.id_permiso
FROM seguridad.rol r
CROSS JOIN seguridad.permiso p
WHERE UPPER(r.nombre_rol) = 'ADMINISTRADOR'
  AND p.nombre_permiso = 'EDITAR_USUARIOS'
ON CONFLICT (id_rol, id_permiso) DO NOTHING;
