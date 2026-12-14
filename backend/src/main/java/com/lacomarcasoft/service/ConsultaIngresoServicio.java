package com.lacomarcasoft.service;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.ArrayList;
import java.util.List;

@Service
public class ConsultaIngresoServicio {

    private static final int LONGITUD_MAXIMA_DOCUMENTO = 30;

    private static final java.util.regex.Pattern PATRON_DOCUMENTO =
            java.util.regex.Pattern.compile("^[0-9]+(?:-[A-Za-z0-9]{1,2})?$");

    private static final String FILTRO_AUXILIAR = """
            AND (
                EXISTS (
                    SELECT 1
                    FROM academico.examen_auxiliar ea
                    JOIN academico.examen_visible e
                        ON e.id_examen = ea.id_examen
                    JOIN academico.materia_estudiante me
                        ON me.id_materia = e.id_materia
                    WHERE ea.id_usuario = ?
                      AND me.id_estudiante = u.id_usuario
                )
                OR EXISTS (
                    SELECT 1
                    FROM academico.examen_visible e2
                    JOIN academico.materia_estudiante me2
                        ON me2.id_materia = e2.id_materia
                    WHERE e2.id_auxiliar = ?
                      AND me2.id_estudiante = u.id_usuario
                )
            )
            """;

    private final JdbcTemplate jdbc;
    private final AccesoExamenDocenteServicio accesoExamenDocente;

    public ConsultaIngresoServicio(
            JdbcTemplate jdbc,
            AccesoExamenDocenteServicio accesoExamenDocente) {
        this.jdbc = jdbc;
        this.accesoExamenDocente = accesoExamenDocente;
    }

    public record ExamenDisponible(
            Long idExamen,
            String codigo,
            String nombreExamen,
            String materia,
            String estado
    ) {}

    @org.springframework.beans.factory.annotation.Autowired
    private HorarioAsistencia horario;

    public record ExamenEnCurso(Long idExamen, String codigo, String nombreExamen, String materia,
            java.time.OffsetDateTime inicio, java.time.OffsetDateTime fin, String comprobanteOffline) {}

    public record EstudianteDisponible(
            Long idEstudiante,
            String codigoUniversitario,
            String nombreEstudiante
    ) {}

    public record EstudianteIdentificado(
            Long idExamen,
            Long idEstudiante,
            String documentoIdentidad,
            String codigoUniversitario,
            String nombreEstudiante,
            boolean asociadoAlExamen,
            boolean tieneFoto
    ) {
        public EstudianteIdentificado(
                Long idExamen,
                Long idEstudiante,
                String documentoIdentidad,
                String codigoUniversitario,
                String nombreEstudiante,
                boolean asociadoAlExamen) {
            this(
                    idExamen,
                    idEstudiante,
                    documentoIdentidad,
                    codigoUniversitario,
                    nombreEstudiante,
                    asociadoAlExamen,
                    false
            );
        }
    }

    public record EstudianteIdentificadoDocumento(
            Long idEstudiante,
            String documentoIdentidad,
            String codigoUniversitario,
            String nombreEstudiante,
            boolean tieneFoto
    ) {}

    @Transactional(readOnly = true)
    public List<ExamenDisponible> listarExamenes() {

        Authentication autenticacion = SecurityContextHolder
                .getContext()
                .getAuthentication();

        if (autenticacion == null ||
                !autenticacion.isAuthenticated()) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Debe iniciar sesion"
            );
        }

        boolean esAdministrador = autenticacion.getAuthorities()
                .stream()
                .anyMatch(a ->
                        "ROLE_ADMINISTRADOR".equals(a.getAuthority())
                );

        boolean tienePermisoReportes = autenticacion.getAuthorities()
                .stream()
                .anyMatch(a ->
                        "GENERAR_REPORTES".equals(a.getAuthority())
                );

        if (esAdministrador && tienePermisoReportes) {
            return jdbc.query("""
                    SELECT
                        e.id_examen,
                        e.codigo,
                        e.nombre_examen,
                        e.estado,
                        CONCAT(a.nombre_asignatura, ' - Grupo ', m.grupo) AS materia
                    FROM academico.examen_visible e
                    JOIN academico.materia m
                        ON m.id_materia = e.id_materia
                    JOIN academico.asignatura a
                        ON a.id_asignatura = m.id_asignatura
                    ORDER BY e.id_examen DESC
                    """,
                    (rs, fila) -> new ExamenDisponible(
                            rs.getLong("id_examen"),
                            rs.getString("codigo"),
                            rs.getString("nombre_examen"),
                            rs.getString("materia"),
                            rs.getString("estado")
                    )
            );
        }

        boolean esDocente = autenticacion.getAuthorities()
                .stream()
                .anyMatch(a ->
                        "ROLE_DOCENTE".equals(a.getAuthority())
                );

        boolean esAuxiliar = autenticacion.getAuthorities()
                .stream()
                .anyMatch(a ->
                        "CONTROL_INGRESO_AUXILIAR".equals(a.getAuthority())
                );

        boolean tienePermisoIngreso = autenticacion.getAuthorities()
                .stream()
                .anyMatch(a ->
                        "CONTROL_INGRESO".equals(a.getAuthority())
                        || "CONTROL_INGRESO_AUXILIAR".equals(a.getAuthority())
                );

        if (!tienePermisoIngreso || (!esDocente && !esAuxiliar)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "No tiene permisos para consultar los examenes"
            );
        }

        Long idUsuario = accesoExamenDocente.obtenerResponsableControlIngreso();

        if (esDocente && !esAuxiliar) {
            return consultarExamenes("""
                    SELECT
                        e.id_examen,
                        e.codigo,
                        e.nombre_examen,
                        e.estado,
                        CONCAT(a.nombre_asignatura, ' - Grupo ', m.grupo) AS materia
                    FROM academico.examen_visible e
                    JOIN academico.materia m
                        ON m.id_materia = e.id_materia
                    JOIN academico.asignatura a
                        ON a.id_asignatura = m.id_asignatura
                    WHERE m.id_docente = ?
                    ORDER BY e.id_examen DESC
                    """,
                    idUsuario
            );
        }

        return consultarExamenes("""
                SELECT DISTINCT
                    e.id_examen,
                    e.codigo,
                    e.nombre_examen,
                    e.estado,
                    CONCAT(a.nombre_asignatura, ' - Grupo ', m.grupo) AS materia
                FROM academico.examen_visible e
                JOIN academico.materia m
                    ON m.id_materia = e.id_materia
                JOIN academico.asignatura a
                    ON a.id_asignatura = m.id_asignatura
                WHERE m.id_docente = ?
                   OR EXISTS (
                        SELECT 1
                        FROM academico.examen_auxiliar ea
                        WHERE ea.id_examen = e.id_examen
                          AND ea.id_usuario = ?
                   )
                   OR e.id_auxiliar = ?
                ORDER BY e.id_examen DESC
                """,
                esDocente ? idUsuario : -1L,
                idUsuario,
                idUsuario
        );
    }

    private List<ExamenDisponible> consultarExamenes(
            String sql,
            Object... parametros) {

        return jdbc.query(
                sql,
                (rs, fila) -> new ExamenDisponible(
                        rs.getLong("id_examen"),
                        rs.getString("codigo"),
                        rs.getString("nombre_examen"),
                        rs.getString("materia"),
                        rs.getString("estado")
                ),
                parametros
        );
    }

    @Transactional(readOnly = true)
    public List<ExamenEnCurso> listarExamenesIdentificacionDocumento() {
        Long usuario = accesoExamenDocente.obtenerResponsableControlIngreso();
        return jdbc.query("""
            SELECT e.id_examen, e.codigo, e.nombre_examen,
                   CONCAT(a.nombre_asignatura, ' - Grupo ', m.grupo) AS materia, e.inicio, e.fin
            FROM %s e
            JOIN academico.materia m USING (id_materia)
            JOIN academico.asignatura a USING (id_asignatura)
            WHERE m.id_docente = ? OR e.id_auxiliar = ? OR EXISTS (
                SELECT 1 FROM academico.examen_auxiliar ea
                WHERE ea.id_examen = e.id_examen AND ea.id_usuario = ?)
            ORDER BY e.inicio DESC, e.id_examen DESC
            """.formatted(HorarioAsistencia.EXAMENES_EN_CURSO), (rs, fila) -> new ExamenEnCurso(rs.getLong(1), rs.getString(2), rs.getString(3),
                rs.getString(4), rs.getObject(5, java.time.OffsetDateTime.class),
                rs.getObject(6, java.time.OffsetDateTime.class),
                horario.emitir(usuario, rs.getLong(1), rs.getObject(5, java.time.OffsetDateTime.class),
                        rs.getObject(6, java.time.OffsetDateTime.class))), usuario, usuario, usuario);
    }

    @Transactional(readOnly = true)
    public List<EstudianteDisponible> listarEstudiantes(Long idExamen) {
        if (idExamen == null || idExamen <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Identificador de examen invalido"
            );
        }

        accesoExamenDocente.verificarExamenActual(idExamen);

        boolean existe = Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1
                    FROM academico.examen_visible
                    WHERE id_examen = ?
                )
                """,
                Boolean.class,
                idExamen
        ));

        if (!existe) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Examen no encontrado"
            );
        }

        return jdbc.query("""
                SELECT
                    u.id_usuario,
                    u.codigo_sis,
                    TRIM(CONCAT(u.nombre, ' ', u.apellido)) AS nombre_estudiante
                FROM academico.examen_visible e
                JOIN academico.materia_estudiante me
                    ON me.id_materia = e.id_materia
                JOIN seguridad.usuario u
                    ON u.id_usuario = me.id_estudiante
                JOIN seguridad.rol r
                    ON r.id_rol = u.id_rol
                WHERE e.id_examen = ?
                    AND u.activo = TRUE
                    AND UPPER(r.nombre_rol) = 'ESTUDIANTE'
                ORDER BY u.nombre, u.apellido
                """,
                (rs, fila) -> new EstudianteDisponible(
                        rs.getLong("id_usuario"),
                        rs.getString("codigo_sis"),
                        rs.getString("nombre_estudiante")
                ),
                idExamen
        );
    }

    @Transactional(readOnly = true)
    public EstudianteIdentificado identificarPorDocumento(
            Long idExamen,
            String documento) {

        if (idExamen == null || idExamen <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Identificador de examen invalido"
            );
        }

        String documentoLimpio = validarDocumento(documento);

        accesoExamenDocente.verificarExamenActual(idExamen);

        boolean existeExamen = Boolean.TRUE.equals(
                jdbc.queryForObject("""
                        SELECT EXISTS (
                            SELECT 1
                            FROM academico.examen_visible
                            WHERE id_examen = ?
                        )
                        """,
                        Boolean.class,
                        idExamen
                )
        );

        if (!existeExamen) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Examen no encontrado"
            );
        }

        List<EstudianteIdentificado> resultados = jdbc.query("""
                SELECT
                    u.id_usuario,
                    u.carnet_identidad,
                    u.codigo_sis,
                    TRIM(CONCAT(u.nombre, ' ', u.apellido))
                        AS nombre_estudiante,
                    EXISTS (
                        SELECT 1
                        FROM academico.examen_visible e
                        JOIN academico.materia_estudiante me
                            ON me.id_materia = e.id_materia
                        WHERE e.id_examen = ?
                        AND me.id_estudiante = u.id_usuario
                    ) AS asociado_examen
                FROM seguridad.usuario u
                JOIN seguridad.rol r
                    ON r.id_rol = u.id_rol
                WHERE u.carnet_identidad = ?
                AND u.activo = TRUE
                AND UPPER(r.nombre_rol) = 'ESTUDIANTE'
                """,
                (rs, fila) -> new EstudianteIdentificado(
                        idExamen,
                        rs.getLong("id_usuario"),
                        rs.getString("carnet_identidad"),
                        rs.getString("codigo_sis"),
                        rs.getString("nombre_estudiante"),
                        rs.getBoolean("asociado_examen")
                ),
                idExamen,
                documentoLimpio
        );

        if (resultados.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "No se encontro un estudiante con ese documento"
            );
        }

        return resultados.get(0);
    }

    @Transactional(readOnly = true)
    public EstudianteIdentificadoDocumento identificarPorDocumento(
            String documento) {

        Long idUsuario = accesoExamenDocente.obtenerResponsableControlIngreso();
        boolean esDocente = accesoExamenDocente.esDocenteAutenticado();

        String documentoLimpio = validarDocumento(documento);

        String sql = """
                SELECT
                    u.id_usuario,
                    u.carnet_identidad,
                    u.codigo_sis,
                    TRIM(CONCAT(u.nombre, ' ', u.apellido)) AS nombre_estudiante,
                    u.foto_perfil
                FROM seguridad.usuario u
                JOIN seguridad.rol r
                    ON r.id_rol = u.id_rol
                WHERE u.carnet_identidad = ?
                    AND u.activo = TRUE
                    AND UPPER(r.nombre_rol) = 'ESTUDIANTE'
                """
                + (esDocente ? "" : FILTRO_AUXILIAR)
                + " LIMIT 2";

        List<Object> parametros = new ArrayList<>();
        parametros.add(documentoLimpio);
        if (!esDocente) {
            parametros.add(idUsuario);
            parametros.add(idUsuario);
        }

        List<EstudianteIdentificadoDocumento> resultados = jdbc.query(
                sql,
                (rs, fila) -> {
                    String fotoPerfil = rs.getString("foto_perfil");

                    return new EstudianteIdentificadoDocumento(
                            rs.getLong("id_usuario"),
                            rs.getString("carnet_identidad"),
                            rs.getString("codigo_sis"),
                            rs.getString("nombre_estudiante"),
                            fotoPerfil != null && !fotoPerfil.isBlank()
                    );
                },
                parametros.toArray()
        );

        if (resultados.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "No se encontro un estudiante con ese documento"
            );
        }

        if (resultados.size() > 1) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Existen registros duplicados para ese documento"
            );
        }

        return resultados.get(0);
    }

    private String validarDocumento(String documento) {

        String documentoLimpio =
                documento == null ? "" : documento.strip();

        if (documentoLimpio.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Debe ingresar un documento de identidad"
            );
        }

        if (documentoLimpio.length() > LONGITUD_MAXIMA_DOCUMENTO) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "El documento de identidad no puede superar los "
                            + LONGITUD_MAXIMA_DOCUMENTO
                            + " caracteres"
            );
        }

        if (!PATRON_DOCUMENTO.matcher(documentoLimpio).matches()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Formato de documento invalido. "
                            + "Ingrese numeros o numeros con un "
                            + "complemento alfanumerico valido, "
                            + "por ejemplo 12345678-1A"
            );
        }

        return documentoLimpio;
    }

    private static final int LONGITUD_MAXIMA_CODIGO = 30;

    private static final java.util.regex.Pattern PATRON_CODIGO =
            java.util.regex.Pattern.compile("^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$");

    @Transactional(readOnly = true)
    public EstudianteIdentificado identificarPorCodigo(
            Long idExamen,
            String codigo) {

        if (idExamen == null || idExamen <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Identificador de examen invalido"
            );
        }

        String limpio = codigo == null ? "" : codigo.strip();

        if (limpio.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Debe ingresar un codigo universitario"
            );
        }

        if (limpio.length() > LONGITUD_MAXIMA_CODIGO) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "El codigo universitario no puede superar 30 caracteres"
            );
        }

        if (!PATRON_CODIGO.matcher(limpio).matches()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Formato de codigo universitario invalido"
            );
        }

        accesoExamenDocente.verificarExamenActual(idExamen);

        boolean existe = Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM academico.examen_visible WHERE id_examen = ?)
                """, Boolean.class, idExamen));

        if (!existe) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Examen no encontrado"
            );
        }

        List<EstudianteIdentificado> encontrados = jdbc.query("""
                SELECT u.id_usuario, u.carnet_identidad, u.codigo_sis,
                       u.foto_perfil,
                       TRIM(CONCAT(u.nombre, ' ', u.apellido)) AS nombre_estudiante,
                       EXISTS (
                           SELECT 1 FROM academico.examen_visible e
                           JOIN academico.materia_estudiante me
                             ON me.id_materia = e.id_materia
                           WHERE e.id_examen = ?
                             AND me.id_estudiante = u.id_usuario
                       ) AS asociado_examen
                FROM seguridad.usuario u
                JOIN seguridad.rol r ON r.id_rol = u.id_rol
                WHERE u.codigo_sis = ? AND u.activo = TRUE
                  AND UPPER(r.nombre_rol) = 'ESTUDIANTE'
                """,
                (rs, fila) -> new EstudianteIdentificado(
                        idExamen,
                        rs.getLong("id_usuario"),
                        rs.getString("carnet_identidad"),
                        rs.getString("codigo_sis"),
                        rs.getString("nombre_estudiante"),
                        rs.getBoolean("asociado_examen"),
                        rs.getString("foto_perfil") != null
                                && !rs.getString("foto_perfil").isBlank()
                ),
                idExamen,
                limpio
        );

        if (encontrados.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "No se encontro un estudiante con ese codigo universitario"
            );
        }

        if (encontrados.size() > 1) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Existen registros duplicados para el codigo universitario"
            );
        }

        return encontrados.get(0);
    }

    @Transactional(readOnly = true)
    public void comprobarAccesoFotoIdentificacion(
            Long idEstudiante,
            String documento) {

        if (idEstudiante == null || idEstudiante <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Identificador de estudiante invalido"
            );
        }

        Long idUsuario = accesoExamenDocente.obtenerResponsableControlIngreso();
        boolean esDocente = accesoExamenDocente.esDocenteAutenticado();

        String documentoLimpio = validarDocumento(documento);

        String sql = """
                SELECT EXISTS (
                    SELECT 1
                    FROM seguridad.usuario u
                    JOIN seguridad.rol r
                        ON r.id_rol = u.id_rol
                    WHERE u.id_usuario = ?
                        AND u.carnet_identidad = ?
                        AND u.activo = TRUE
                        AND UPPER(r.nombre_rol) = 'ESTUDIANTE'
                    """
                + (esDocente ? "" : FILTRO_AUXILIAR)
                + "\n)";

        List<Object> parametros = new ArrayList<>();
        parametros.add(idEstudiante);
        parametros.add(documentoLimpio);
        if (!esDocente) {
            parametros.add(idUsuario);
            parametros.add(idUsuario);
        }

        boolean permitido = Boolean.TRUE.equals(
                jdbc.queryForObject(
                        sql,
                        Boolean.class,
                        parametros.toArray()
                )
        );

        if (!permitido) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Estudiante no encontrado para el documento proporcionado"
            );
        }
    }

    @Transactional(readOnly = true)
    public void comprobarAccesoFoto(
            Long idExamen,
            Long idEstudiante) {

        if (idExamen == null || idExamen <= 0
                || idEstudiante == null || idEstudiante <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Identificadores invalidos"
            );
        }

        accesoExamenDocente.verificarExamenActual(idExamen);

        boolean permitido = Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1
                    FROM academico.examen_visible e
                    JOIN academico.materia_estudiante me
                        ON me.id_materia = e.id_materia
                    JOIN seguridad.usuario u
                        ON u.id_usuario = me.id_estudiante
                    JOIN seguridad.rol r
                        ON r.id_rol = u.id_rol
                    WHERE e.id_examen = ?
                        AND u.id_usuario = ?
                        AND u.activo = TRUE
                        AND UPPER(r.nombre_rol) = 'ESTUDIANTE'
                )
                """,
                Boolean.class,
                idExamen,
                idEstudiante
        ));

        if (!permitido) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Fotografia no disponible para este examen"
            );
        }
    }
}