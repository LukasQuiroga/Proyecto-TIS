INSERT INTO seguridad.rol (
    nombre_rol,
    descripcion_rol
)
VALUES (
    'AUXILIAR',
    'Apoya el control de ingreso a examenes'
)
ON CONFLICT (nombre_rol) DO NOTHING;

INSERT INTO seguridad.rol_permiso (
    id_rol,
    id_permiso
)
SELECT
    r.id_rol,
    p.id_permiso
FROM seguridad.rol r
CROSS JOIN seguridad.permiso p
WHERE r.nombre_rol = 'AUXILIAR'
  AND p.nombre_permiso = 'CONTROL_INGRESO'
ON CONFLICT (id_rol, id_permiso) DO NOTHING;
