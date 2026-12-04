-- Garantiza que DOCENTE pueda consultar usuarios sin concederle edición.
-- ADMINISTRADOR conserva ambos permisos; no se retiran otros permisos existentes.
INSERT INTO seguridad.rol_permiso (id_rol, id_permiso)
SELECT r.id_rol, p.id_permiso
FROM seguridad.rol r
CROSS JOIN seguridad.permiso p
WHERE UPPER(BTRIM(r.nombre_rol)) IN ('DOCENTE', 'ADMINISTRADOR')
  AND p.nombre_permiso = 'CONSULTAR_USUARIOS'
ON CONFLICT (id_rol, id_permiso) DO NOTHING;

INSERT INTO seguridad.rol_permiso (id_rol, id_permiso)
SELECT r.id_rol, p.id_permiso
FROM seguridad.rol r
CROSS JOIN seguridad.permiso p
WHERE UPPER(BTRIM(r.nombre_rol)) = 'ADMINISTRADOR'
  AND p.nombre_permiso = 'EDITAR_USUARIOS'
ON CONFLICT (id_rol, id_permiso) DO NOTHING;
