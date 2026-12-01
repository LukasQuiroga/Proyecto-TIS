-- Asegura que exista el rol PERSONAL DE INGRESO.
INSERT INTO seguridad.rol (
    nombre_rol,
    descripcion_rol
)
VALUES (
    'PERSONAL DE INGRESO',
    'Apoya el control de ingreso a examenes'
)
ON CONFLICT (nombre_rol) DO NOTHING;

-- Mueve los usuarios que tenian el rol AUXILIAR.
UPDATE seguridad.usuario
   SET id_rol = (
       SELECT id_rol
         FROM seguridad.rol
        WHERE nombre_rol = 'PERSONAL DE INGRESO'
   )
 WHERE id_rol = (
       SELECT id_rol
         FROM seguridad.rol
        WHERE nombre_rol = 'AUXILIAR'
   );

-- Mueve los permisos del rol AUXILIAR.
INSERT INTO seguridad.rol_permiso (
    id_rol,
    id_permiso
)
SELECT
    (SELECT id_rol FROM seguridad.rol WHERE nombre_rol = 'PERSONAL DE INGRESO'),
    rp.id_permiso
FROM seguridad.rol_permiso rp
WHERE rp.id_rol = (
    SELECT id_rol FROM seguridad.rol WHERE nombre_rol = 'AUXILIAR'
)
ON CONFLICT (id_rol, id_permiso) DO NOTHING;

-- Elimina el rol AUXILIAR ya migrado.
DELETE FROM seguridad.rol_permiso
WHERE id_rol = (
    SELECT id_rol FROM seguridad.rol WHERE nombre_rol = 'AUXILIAR'
);

DELETE FROM seguridad.rol
WHERE nombre_rol = 'AUXILIAR';

-- Asegura el permiso CONTROL_INGRESO para PERSONAL DE INGRESO.
INSERT INTO seguridad.rol_permiso (id_rol, id_permiso)
SELECT r.id_rol, p.id_permiso
FROM seguridad.rol r
CROSS JOIN seguridad.permiso p
WHERE r.nombre_rol = 'PERSONAL DE INGRESO'
  AND p.nombre_permiso = 'CONTROL_INGRESO'
ON CONFLICT (id_rol, id_permiso) DO NOTHING;
