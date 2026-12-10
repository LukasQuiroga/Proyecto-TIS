package com.lacomarcasoft.service;

import com.lacomarcasoft.dto.request.ActualizarIngresoSolicitud;
import com.lacomarcasoft.dto.response.EstadoIngresoRespuesta;
import com.lacomarcasoft.dto.response.IngresoRegistradoDetalleRespuesta;
import com.lacomarcasoft.dto.response.IngresoRegistradoRespuesta;
import com.lacomarcasoft.repository.ExamenRepositorio;
import com.lacomarcasoft.repository.UsuarioRepositorio;
import com.lacomarcasoft.dto.response.ValidacionHabilitacionRespuesta;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;


import java.sql.Date;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;

@Service
public class IngresoExamenServicio {

    private enum VentanaIngreso {
        ACTIVO,
        PROGRAMADO,
        HISTORICO
    }

    private final JdbcTemplate jdbc;
    private final org.springframework.context.ApplicationEventPublisher eventos;
    private final ExamenRepositorio examenes;
    private final UsuarioRepositorio usuarios;
    private final ValidacionHabilitacionIngresoServicio validacionHabilitacion;
    private final AccesoExamenDocenteServicio accesoExamenDocente;
    private final ComprobacionCorrespondenciaServicio correspondencia;
    private final IntentoIngresoNoAutorizadoServicio intentos;
    private final IntentoFotoServicio intentoFoto;

    public IngresoExamenServicio(
            JdbcTemplate jdbc,
            ExamenRepositorio examenes,
            UsuarioRepositorio usuarios,
            ValidacionHabilitacionIngresoServicio validacionHabilitacion,
            AccesoExamenDocenteServicio accesoExamenDocente,
            IntentoIngresoNoAutorizadoServicio intentos,
            ComprobacionCorrespondenciaServicio correspondencia,
            IntentoFotoServicio intentoFoto,
            org.springframework.context.ApplicationEventPublisher eventos) {
        this.jdbc = jdbc;
        this.eventos = eventos;
        this.examenes = examenes;
        this.usuarios = usuarios;
        this.validacionHabilitacion = validacionHabilitacion;
        this.accesoExamenDocente = accesoExamenDocente;
        this.intentos = intentos;
        this.correspondencia = correspondencia;
        this.intentoFoto = intentoFoto;
    }

    @Transactional(readOnly = true)
    public EstadoIngresoRespuesta consultar(
            Long idExamen,
            Long idEstudiante) {

        validarIds(idExamen, idEstudiante);
        accesoExamenDocente.verificarExamenActual(idExamen);
        validarExistencia(idExamen, idEstudiante);

        return buscar(idExamen, idEstudiante);
    }

    @Transactional
    public void registrarIntentoDuplicado(
            Long idExamen,
            Long idEstudiante,
            Long idResponsable,
            MultipartFile foto) {

        validarIds(idExamen, idEstudiante);

        if (idResponsable == null || idResponsable <= 0) {
            throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED,
                "Debe iniciar sesion"
            );
        }

        accesoExamenDocente.verificarResponsableControlIngreso(idExamen, idResponsable);
        validarExistencia(idExamen, idEstudiante);

        if (!usuarios.existsById(idResponsable)) {
            throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED,
                "Responsable no encontrado"
            );
        }

        EstadoIngresoRespuesta ingresoExistente = buscar(idExamen, idEstudiante);
        if (!ingresoExistente.ingresoRegistrado()) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "No existe un ingreso previo que pueda considerarse duplicado"
            );
        }

        String identificador = usuarios.findById(idEstudiante)
            .map(usuario -> usuario.getCodigoSis())
            .filter(codigo -> codigo != null && !codigo.isBlank())
            .orElse(String.valueOf(idEstudiante));

        String fotoReferencia = intentoFoto.guardarEvidencia(
            idExamen,
            idEstudiante,
            foto
        );

        intentos.registrar(
            idExamen,
            idEstudiante,
            idResponsable,
            identificador,
            "SISTEMA",
            "Ingreso duplicado",
            fotoReferencia
        );
    }

    @Transactional
    public EstadoIngresoRespuesta registrar(
            Long idExamen,
            Long idEstudiante,
            Long idResponsable) {
        return registrar(idExamen, idEstudiante, idResponsable, null);
    }

    @Transactional
    public EstadoIngresoRespuesta registrar(
            Long idExamen,
            Long idEstudiante,
            Long idResponsable,
            OffsetDateTime fechaHoraDispositivo) {
        return registrar(idExamen, idEstudiante, idResponsable, fechaHoraDispositivo, null);
    }

    @Transactional
    public EstadoIngresoRespuesta registrar(
            Long idExamen,
            Long idEstudiante,
            Long idResponsable,
            OffsetDateTime fechaHoraDispositivo,
            String metodoRegistro) {

        validarIds(idExamen, idEstudiante);

        if (metodoRegistro != null
                && !List.of("QR", "CODIGO", "DOCUMENTO").contains(metodoRegistro)) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Metodo de registro invalido"
            );
        }

        if (idResponsable == null || idResponsable <= 0) {
            throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED,
                "Debe iniciar sesion"
            );
        }
        accesoExamenDocente.verificarResponsableControlIngreso(idExamen, idResponsable);

        validarExistencia(idExamen, idEstudiante);
        VentanaIngreso ventanaIngreso =
            validarExamenVigente(idExamen, fechaHoraDispositivo);

        if (!usuarios.existsById(idResponsable)) {
            throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED,
                "Responsable no encontrado"
            );
        }

        var resultadoCorrespondencia =
            correspondencia.comprobar(idExamen, idEstudiante);

        if (!resultadoCorrespondencia.puedeContinuar()) {
            throw new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "El estudiante no corresponde al examen seleccionado"
            );
        }

        ValidacionHabilitacionRespuesta habilitacion =
            validacionHabilitacion.validar(idExamen, idEstudiante);

        if (!habilitacion.puedeContinuar()) {
            intentos.registrar(idExamen, idEstudiante, idResponsable,
                String.valueOf(idEstudiante), "SISTEMA", habilitacion.mensaje(), null);
            throw new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                habilitacion.mensaje()
            );
        }

        int insertados;
        if (fechaHoraDispositivo != null
                && ventanaIngreso == VentanaIngreso.HISTORICO) {
            insertados = jdbc.update("""
                INSERT INTO academico.ingreso_examen
                    (id_examen, id_estudiante, id_responsable, fecha_hora_ingreso, metodo_registro)
                SELECT ?, ?, ?, ?, ?
                FROM academico.examen e
                WHERE e.id_examen = ?
                AND e.estado IN ('ACTIVO', 'PROGRAMADO')
                AND e.fecha_examen IS NOT NULL
                AND e.hora_inicio IS NOT NULL
                AND e.hora_fin IS NOT NULL
                AND (e.fecha_examen + e.hora_inicio) <=
                    (CAST(? AS TIMESTAMPTZ) AT TIME ZONE 'America/La_Paz')
                AND (e.fecha_examen + e.hora_fin) >=
                    (CAST(? AS TIMESTAMPTZ) AT TIME ZONE 'America/La_Paz')
                ON CONFLICT ON CONSTRAINT uq_ingreso_examen_estudiante
                DO NOTHING
                """, idExamen, idEstudiante, idResponsable,
                    fechaHoraDispositivo, metodoRegistro, idExamen,
                    fechaHoraDispositivo, fechaHoraDispositivo);
        } else if (ventanaIngreso == VentanaIngreso.PROGRAMADO) {
            insertados = jdbc.update("""
                INSERT INTO academico.ingreso_examen
                    (id_examen, id_estudiante, id_responsable, fecha_hora_ingreso, metodo_registro)
                SELECT ?, ?, ?, ?, ?
                FROM academico.examen e
                WHERE e.id_examen = ?
                AND e.estado = 'PROGRAMADO'
                AND e.fecha_examen IS NOT NULL
                AND e.hora_inicio IS NOT NULL
                AND e.hora_fin IS NOT NULL
                AND (e.fecha_examen + e.hora_inicio) <=
                    (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
                AND (e.fecha_examen + e.hora_fin) >=
                    (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
                ON CONFLICT ON CONSTRAINT uq_ingreso_examen_estudiante
                DO NOTHING
                """, idExamen, idEstudiante, idResponsable,
                    fechaHoraDispositivo == null ? OffsetDateTime.now() : fechaHoraDispositivo,
                    metodoRegistro, idExamen);
        } else if (fechaHoraDispositivo != null) {
            insertados = jdbc.update("""
                INSERT INTO academico.ingreso_examen
                    (id_examen, id_estudiante, id_responsable, fecha_hora_ingreso, metodo_registro)
                SELECT ?, ?, ?, ?, ?
                FROM academico.examen e
                WHERE e.id_examen = ?
                AND e.estado = 'ACTIVO'
                AND (e.fecha_examen + e.hora_fin) >
                    (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
                ON CONFLICT ON CONSTRAINT uq_ingreso_examen_estudiante
                DO NOTHING
                """, idExamen, idEstudiante, idResponsable,
                    fechaHoraDispositivo, metodoRegistro, idExamen);
        } else {
            insertados = jdbc.update("""
                INSERT INTO academico.ingreso_examen
                    (id_examen, id_estudiante, id_responsable, metodo_registro)
                SELECT ?, ?, ?, ?
                FROM academico.examen e
                WHERE e.id_examen = ?
                AND e.estado = 'ACTIVO'
                AND (e.fecha_examen + e.hora_fin) >
                    (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
                ON CONFLICT ON CONSTRAINT uq_ingreso_examen_estudiante
                DO NOTHING
                """, idExamen, idEstudiante, idResponsable,
                    metodoRegistro, idExamen);
        }

        if (insertados == 0) {
            validarExamenVigente(idExamen, fechaHoraDispositivo);
            intentos.registrar(idExamen, idEstudiante, idResponsable,
                String.valueOf(idEstudiante), "SISTEMA", "Ingreso duplicado", null);
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Este estudiante ya tiene un ingreso registrado para este examen."
            );
        }

        eventos.publishEvent(new AvisosHistorial.Cambio(idExamen));
        return buscar(idExamen, idEstudiante);
    }

    private void validarExamenVigente(Long idExamen) {
        Boolean vigente = jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1
                    FROM academico.examen
                    WHERE id_examen = ?
                    AND estado = 'ACTIVO'
                    AND fecha_examen IS NOT NULL
                    AND hora_fin IS NOT NULL
                    AND (fecha_examen + hora_fin) >
                        (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
                )
                """, Boolean.class, idExamen);

        if (!Boolean.TRUE.equals(vigente)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "El examen no está activo o su horario ya finalizó"
            );
        }
    }

    private VentanaIngreso validarExamenVigente(
            Long idExamen,
            OffsetDateTime fechaHoraDispositivo) {
        if (fechaHoraDispositivo == null) {
            try {
                validarExamenVigente(idExamen);
                return VentanaIngreso.ACTIVO;
            } catch (ResponseStatusException error) {
                if (error.getStatusCode().value() != HttpStatus.CONFLICT.value()) {
                    throw error;
                }
                if (estaProgramadoEnCurso(idExamen)) {
                    return VentanaIngreso.PROGRAMADO;
                }
                throw error;
            }
        }

        if (fechaHoraDispositivo.isAfter(OffsetDateTime.now().plusMinutes(5))) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "La fecha del ingreso no puede estar en el futuro"
            );
        }

        try {
            validarExamenVigente(idExamen);
            return VentanaIngreso.ACTIVO;
        } catch (ResponseStatusException error) {
            if (error.getStatusCode().value() != HttpStatus.CONFLICT.value()) {
                throw error;
            }
        }

        if (estaProgramadoEnCurso(idExamen)) {
            return VentanaIngreso.PROGRAMADO;
        }

        Boolean dentroDelHorario = jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1
                    FROM academico.examen
                    WHERE id_examen = ?
                    AND estado IN ('ACTIVO', 'PROGRAMADO')
                    AND fecha_examen IS NOT NULL
                    AND hora_inicio IS NOT NULL
                    AND hora_fin IS NOT NULL
                    AND (fecha_examen + hora_inicio) <=
                        (CAST(? AS TIMESTAMPTZ) AT TIME ZONE 'America/La_Paz')
                    AND (fecha_examen + hora_fin) >=
                        (CAST(? AS TIMESTAMPTZ) AT TIME ZONE 'America/La_Paz')
                )
                """, Boolean.class, idExamen,
                fechaHoraDispositivo, fechaHoraDispositivo);

        if (!Boolean.TRUE.equals(dentroDelHorario)) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "El examen todavía no está habilitado para registrar ingresos"
            );
        }
        return VentanaIngreso.HISTORICO;
    }

    private boolean estaProgramadoEnCurso(Long idExamen) {
        Boolean programadoEnCurso = jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1
                    FROM academico.examen
                    WHERE id_examen = ?
                    AND estado = 'PROGRAMADO'
                    AND fecha_examen IS NOT NULL
                    AND hora_inicio IS NOT NULL
                    AND hora_fin IS NOT NULL
                    AND (fecha_examen + hora_inicio) <=
                        (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
                    AND (fecha_examen + hora_fin) >=
                        (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
                )
                """, Boolean.class, idExamen);
        return Boolean.TRUE.equals(programadoEnCurso);
    }

    private void validarIds(
            Long idExamen,
            Long idEstudiante) {

        if (idExamen == null || idExamen <= 0
                || idEstudiante == null || idEstudiante <= 0) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Identificadores invalidos"
            );
        }
    }

    private void validarExistencia(
            Long idExamen,
            Long idEstudiante) {

        if (!examenes.existsById(idExamen)) {
            throw new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                "Examen no encontrado"
            );
        }

        if (!usuarios.existsById(idEstudiante)) {
            throw new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                "Estudiante no encontrado"
            );
        }
    }

    private EstadoIngresoRespuesta buscar(
            Long idExamen,
            Long idEstudiante) {

        List<EstadoIngresoRespuesta> registros = jdbc.query("""
            SELECT id_ingreso, fecha_hora_ingreso, id_responsable
            FROM academico.ingreso_examen
            WHERE id_examen = ? AND id_estudiante = ?
            """,
            (rs, i) -> new EstadoIngresoRespuesta(
                idExamen,
                idEstudiante,
                true,
                rs.getLong("id_ingreso"),
                rs.getObject(
                    "fecha_hora_ingreso",
                    OffsetDateTime.class
                ),
                rs.getLong("id_responsable"),
                "Ingreso registrado"
            ),
            idExamen,
            idEstudiante
        );

        return registros.isEmpty()
            ? new EstadoIngresoRespuesta(
                idExamen,
                idEstudiante,
                false,
                null,
                null,
                null,
                "El estudiante no tiene un ingreso registrado para este examen."
            )
            : registros.get(0);
    }

    @Transactional(readOnly = true)
    public List<IngresoRegistradoRespuesta> listarRegistrados(String q, Long idExamen, String fecha) {
        return listarRegistrados(q, idExamen, fecha, null);
    }

    @Transactional(readOnly = true)
    public List<IngresoRegistradoRespuesta> listarRegistrados(
            String q, Long idExamen, String fecha, String metodoRegistro) {
        StringBuilder sql = new StringBuilder("""
            SELECT 
                ie.id_ingreso,
                u.codigo_sis,
                TRIM(CONCAT(COALESCE(u.nombre, ''), ' ', COALESCE(u.apellido, ''))) AS nombre_estudiante,
                e.nombre_examen,
                COALESCE(e.aula, '') AS ambiente,
                ie.fecha_hora_ingreso,
                ie.fecha_hora_salida,
                COALESCE(ie.estado, 'REGISTRADO') AS estado,
                ie.motivo_suspension,
                ie.motivo_reincorporacion,
                ie.metodo_registro
            FROM academico.ingreso_examen ie
            JOIN academico.examen e ON e.id_examen = ie.id_examen
            JOIN academico.materia m ON m.id_materia = e.id_materia
            JOIN seguridad.usuario u ON u.id_usuario = ie.id_estudiante
            WHERE 1=1
            """);

        List<Object> params = new ArrayList<>();

        agregarFiltroDocente(sql, params);

        if (idExamen != null && idExamen <= 0) {
            throw new ResponseStatusException(
               HttpStatus.BAD_REQUEST,
               "El identificador del examen debe ser mayor a cero."
            );
        }

        if (q != null && !q.trim().isEmpty()) {
            String filtro = "%" + q.trim().toLowerCase() + "%";
            sql.append(" AND (LOWER(COALESCE(u.codigo_sis,'')) LIKE ? OR LOWER(TRIM(CONCAT(COALESCE(u.nombre,''), ' ', COALESCE(u.apellido,'')))) LIKE ?)");
            params.add(filtro);
            params.add(filtro);
        }

        if (idExamen != null) {
             sql.append(" AND e.id_examen = ?");
             params.add(idExamen);
        }

       if (fecha != null && !fecha.trim().isEmpty()) {
         try {
            LocalDate fechaLocal = LocalDate.parse(fecha.trim());

            sql.append(" AND (ie.fecha_hora_ingreso AT TIME ZONE 'America/La_Paz')::date = ?");
            params.add(Date.valueOf(fechaLocal));

          } catch (java.time.format.DateTimeParseException ex) {
            throw new ResponseStatusException(
             HttpStatus.BAD_REQUEST,
             "Fecha invalida. Use el formato AAAA-MM-DD."
            );
          }
        }

    if (metodoRegistro != null && !metodoRegistro.isBlank()) {
        String metodo = metodoRegistro.trim().toUpperCase(java.util.Locale.ROOT);

        if (!List.of("QR", "CODIGO", "DOCUMENTO").contains(metodo)) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Metodo de registro invalido"
            );
        }

        sql.append(" AND ie.metodo_registro = ?");
        params.add(metodo);
    }

        sql.append(" ORDER BY ie.fecha_hora_ingreso DESC");

        return jdbc.query(sql.toString(),
            (rs, i) -> new IngresoRegistradoRespuesta(
                rs.getLong("id_ingreso"),
                rs.getString("codigo_sis"),
                rs.getString("nombre_estudiante"),
                rs.getString("nombre_examen"),
                rs.getString("ambiente"),
                rs.getObject("fecha_hora_ingreso", OffsetDateTime.class),
                rs.getObject("fecha_hora_salida", OffsetDateTime.class),
                rs.getString("estado"),
                rs.getString("motivo_suspension"),
                rs.getString("motivo_reincorporacion"),
                rs.getString("metodo_registro")
                ),
            params.toArray()
        );
    }

    @Transactional(readOnly = true)
    public IngresoRegistradoDetalleRespuesta obtenerRegistrado(Long idIngreso) {
        if (idIngreso == null || idIngreso <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Identificador invalido");
        }

        StringBuilder sql = new StringBuilder("""
            SELECT 
                ie.id_ingreso,
                ie.id_examen,
                ie.id_estudiante,
                u.carnet_identidad,
                u.codigo_sis,
                TRIM(CONCAT(COALESCE(u.nombre, ''), ' ', COALESCE(u.apellido, ''))) AS nombre_estudiante,
                e.nombre_examen,
                COALESCE(e.aula, '') AS ambiente,
                ie.fecha_hora_ingreso,
                ie.fecha_hora_salida,
                COALESCE(ie.estado, 'REGISTRADO') AS estado,
                ie.motivo_suspension,
                ie.motivo_reincorporacion
            FROM academico.ingreso_examen ie
            JOIN academico.examen e ON e.id_examen = ie.id_examen
            JOIN academico.materia m ON m.id_materia = e.id_materia
            JOIN seguridad.usuario u ON u.id_usuario = ie.id_estudiante
            WHERE ie.id_ingreso = ?
            """);
        List<Object> parametros = new ArrayList<>();
        parametros.add(idIngreso);
        agregarFiltroDocente(sql, parametros);

        List<IngresoRegistradoDetalleRespuesta> registros = jdbc.query(sql.toString(),
            (rs, i) -> new IngresoRegistradoDetalleRespuesta(
                rs.getLong("id_ingreso"),
                rs.getLong("id_examen"),
                rs.getLong("id_estudiante"),
                rs.getString("codigo_sis"),
                rs.getString("carnet_identidad"),
                rs.getString("nombre_estudiante"),
                rs.getString("nombre_examen"),
                rs.getString("ambiente"),
                rs.getObject("fecha_hora_ingreso", OffsetDateTime.class),
                rs.getObject("fecha_hora_salida", OffsetDateTime.class),
                rs.getString("estado"),
                rs.getString("motivo_suspension"),
                rs.getString("motivo_reincorporacion")
            ),
            parametros.toArray()
        );

        if (registros.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Ingreso no encontrado");
        }

        return registros.get(0);
    }

    private void agregarFiltroDocente(StringBuilder sql, List<Object> parametros) {
        if (accesoExamenDocente.esDocenteAutenticado()) {
            sql.append(" AND m.id_docente = ?");
            parametros.add(accesoExamenDocente.obtenerAutenticado());
        }
    }

    @Transactional
    public IngresoRegistradoDetalleRespuesta actualizarRegistrado(Long idIngreso, ActualizarIngresoSolicitud solicitud) {
        if (idIngreso == null || idIngreso <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Identificador invalido");
        }

        String estado = solicitud.estado() == null ? "" : solicitud.estado().trim().toUpperCase();
        String motivo = solicitud.motivo() == null ? null : solicitud.motivo().trim();

        if (motivo != null && motivo.length() > 200) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El motivo no debe exceder 200 caracteres");
        }

        if ("SUSPENDIDO".equals(estado)) {
            if (motivo == null || motivo.isEmpty()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Debe ingresar el motivo de suspension");
            }
            jdbc.update("""
                UPDATE academico.ingreso_examen
                SET estado = 'SUSPENDIDO',
                    motivo_suspension = ?,
                    motivo_reincorporacion = NULL,
                    fecha_hora_salida = ?
                WHERE id_ingreso = ?
                """, motivo, OffsetDateTime.now(), idIngreso);
        } else if ("REINCORPORADO".equals(estado)) {
            if (motivo == null || motivo.isEmpty()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Debe ingresar el motivo de reincorporacion");
            }

            OffsetDateTime fechaHoraSalida = obtenerHoraFinalizacionExamen(idIngreso);

            jdbc.update("""
                UPDATE academico.ingreso_examen
                SET estado = 'REINCORPORADO',
                    motivo_reincorporacion = ?,
                    fecha_hora_salida = ?
                WHERE id_ingreso = ?
                """, motivo, fechaHoraSalida, idIngreso);
        } else if ("REGISTRADO".equals(estado)) {
            jdbc.update("""
                UPDATE academico.ingreso_examen
                SET estado = 'REGISTRADO',
                    motivo_suspension = NULL,
                    motivo_reincorporacion = NULL,
                    fecha_hora_salida = NULL
                WHERE id_ingreso = ?
                """, idIngreso);
        } else {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Estado invalido");
        }

        var detalle = obtenerRegistrado(idIngreso);
        eventos.publishEvent(new AvisosHistorial.Cambio(detalle.idExamen()));
        return detalle;
    }

    private OffsetDateTime obtenerHoraFinalizacionExamen(Long idIngreso) {
        List<OffsetDateTime> resultados = jdbc.query("""
            SELECT 
                (e.fecha_examen + e.hora_fin) AT TIME ZONE 'America/La_Paz' AS fecha_hora_final
            FROM academico.ingreso_examen ie
            JOIN academico.examen e ON e.id_examen = ie.id_examen
            WHERE ie.id_ingreso = ?
            """,
            (rs, i) -> {
                Object obj = rs.getObject("fecha_hora_final");
                if (obj instanceof OffsetDateTime odt) {
                    return odt;
                }
                if (obj instanceof java.time.ZonedDateTime zdt) {
                    return zdt.toOffsetDateTime();
                }
                return null;
            },
            idIngreso
        );

        if (resultados.isEmpty() || resultados.get(0) == null) {
            return OffsetDateTime.now();
        }

        return resultados.get(0);
    }
}
