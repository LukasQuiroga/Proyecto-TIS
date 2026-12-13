package com.lacomarcasoft.service;

import com.lacomarcasoft.dto.response.MensajeRespuesta;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.List;

@Service
public class IntentoIngresoNoAutorizadoServicio {
    private final JdbcTemplate jdbc;
    private final org.springframework.context.ApplicationEventPublisher eventos;
    private final AccesoExamenDocenteServicio acceso;

    public IntentoIngresoNoAutorizadoServicio(JdbcTemplate jdbc, AccesoExamenDocenteServicio acceso,
            org.springframework.context.ApplicationEventPublisher eventos) {
        this.jdbc = jdbc;
        this.eventos = eventos;
        this.acceso = acceso;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void registrar(Long examen, Long estudiante, Long responsable, String identificador,
                          String metodo, String motivo, String fotoReferencia) {
        jdbc.update("""
            INSERT INTO academico.intento_ingreso_no_autorizado
                (id_examen, id_estudiante, id_responsable, identificador_intentado,
                 metodo_identificacion, motivo_rechazo, foto_recurso)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """, examen, estudiante, responsable, identificador, metodo,
            motivo == null ? "Ingreso no autorizado" : motivo.substring(0, Math.min(255, motivo.length())),
            fotoReferencia);
        eventos.publishEvent(new AvisosHistorial.Cambio(examen, true));
    }

    public record Intento(
        Long idIntento,
        Long idExamen,
        Long idEstudiante,
        String identificadorIntentado,
        String nombreEstudiante,
        String nombreExamen,
        String metodoIdentificacion,
        String motivoRechazo,
        String tituloMotivo,
        String descripcionMotivo,
        String responsable,
        OffsetDateTime fechaHora,
        String estado,
        String veredicto,
        OffsetDateTime fechaHoraResolucion,
        String fotoReferencia,
        String codigoUniversitario,
        String carnetIdentidad
    ) {}

    @Transactional(readOnly = true)
    public Intento detalle(Long idIntento) {
        if (idIntento == null || idIntento <= 0) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Identificador invalido"
            );
        }

        List<Intento> resultados = jdbc.query("""
            SELECT i.id_intento, i.id_examen, i.id_estudiante, i.identificador_intentado,
                   TRIM(CONCAT(COALESCE(u.nombre, ''), ' ', COALESCE(u.apellido, ''))) AS estudiante,
                   e.nombre_examen, i.metodo_identificacion, i.motivo_rechazo,
                   COALESCE(h.titulo_motivo_personalizado, mi.titulo) AS titulo_motivo,
                   COALESCE(h.motivo_personalizado, mi.motivo) AS descripcion_motivo,
                   TRIM(CONCAT(COALESCE(r.nombre, ''), ' ', COALESCE(r.apellido, ''))) AS responsable,
                   i.fecha_hora,
                   COALESCE(i.estado, 'PENDIENTE') AS estado,
                   i.veredicto,
                   i.fecha_hora_resolucion,
                   i.foto_recurso,
                   u.carnet_identidad AS carnet_identidad,
                   u.codigo_sis AS codigo_sis
            FROM academico.intento_ingreso_no_autorizado i
            JOIN academico.examen_visible e ON e.id_examen = i.id_examen
            JOIN academico.materia m ON m.id_materia = e.id_materia
            LEFT JOIN seguridad.usuario u ON u.id_usuario = i.id_estudiante
            LEFT JOIN academico.habilitacion_estudiante h
                ON h.id_examen = i.id_examen AND h.id_estudiante = i.id_estudiante
            LEFT JOIN academico.motivo_inhabilitacion mi ON mi.id_motivo = h.id_motivo
            JOIN seguridad.usuario r ON r.id_usuario = i.id_responsable
            WHERE i.id_intento = ?
            """,
            (rs, n) -> new Intento(
                rs.getLong("id_intento"), rs.getLong("id_examen"), rs.getObject("id_estudiante", Long.class),
                rs.getString("identificador_intentado"), rs.getString("estudiante"), rs.getString("nombre_examen"),
                rs.getString("metodo_identificacion"), rs.getString("motivo_rechazo"),
                rs.getString("titulo_motivo"), rs.getString("descripcion_motivo"),
                rs.getString("responsable"), rs.getObject("fecha_hora", OffsetDateTime.class),
                rs.getString("estado"), rs.getString("veredicto"), rs.getObject("fecha_hora_resolucion", OffsetDateTime.class),
                rs.getString("foto_recurso"),
                rs.getString("codigo_sis"), rs.getString("carnet_identidad")
            ),
            idIntento
        );

        if (resultados.isEmpty()) {
            throw new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                "Incidencia no encontrada"
            );
        }

        Intento intento = resultados.get(0);

        acceso.verificarExamenActual(intento.idExamen());

        return intento;
    }

    @Transactional
    public MensajeRespuesta resolver(Long idIntento, String veredicto) {
        if (idIntento == null || idIntento <= 0) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Identificador invalido"
            );
        }

        String veredictoLimpio = veredicto == null ? "" : veredicto.trim();

        if (veredictoLimpio.isEmpty()) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "El veredicto es obligatorio"
            );
        }

        if (veredictoLimpio.length() > 200) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "El veredicto no puede superar 200 caracteres"
            );
        }

        if (!veredictoLimpio.matches("[\\p{L}\\p{N} ]+")) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "El veredicto solo admite letras, numeros y espacios"
            );
        }

        List<Intento> resultados = jdbc.query("""
            SELECT i.id_intento, i.id_examen, i.id_estudiante, i.identificador_intentado,
                   TRIM(CONCAT(COALESCE(u.nombre, ''), ' ', COALESCE(u.apellido, ''))) AS estudiante,
                   e.nombre_examen, i.metodo_identificacion, i.motivo_rechazo,
                   COALESCE(h.titulo_motivo_personalizado, mi.titulo) AS titulo_motivo,
                   COALESCE(h.motivo_personalizado, mi.motivo) AS descripcion_motivo,
                   TRIM(CONCAT(COALESCE(r.nombre, ''), ' ', COALESCE(r.apellido, ''))) AS responsable,
                   i.fecha_hora,
                   COALESCE(i.estado, 'PENDIENTE') AS estado,
                   i.veredicto,
                   i.fecha_hora_resolucion,
                   i.foto_recurso,
                   u.carnet_identidad AS carnet_identidad,
                   u.codigo_sis AS codigo_sis
            FROM academico.intento_ingreso_no_autorizado i
            JOIN academico.examen_visible e ON e.id_examen = i.id_examen
            JOIN academico.materia m ON m.id_materia = e.id_materia
            LEFT JOIN seguridad.usuario u ON u.id_usuario = i.id_estudiante
            LEFT JOIN academico.habilitacion_estudiante h
                ON h.id_examen = i.id_examen AND h.id_estudiante = i.id_estudiante
            LEFT JOIN academico.motivo_inhabilitacion mi ON mi.id_motivo = h.id_motivo
            JOIN seguridad.usuario r ON r.id_usuario = i.id_responsable
            WHERE i.id_intento = ?
            """,
            (rs, n) -> new Intento(
                rs.getLong("id_intento"), rs.getLong("id_examen"), rs.getObject("id_estudiante", Long.class),
                rs.getString("identificador_intentado"), rs.getString("estudiante"), rs.getString("nombre_examen"),
                rs.getString("metodo_identificacion"), rs.getString("motivo_rechazo"),
                rs.getString("titulo_motivo"), rs.getString("descripcion_motivo"),
                rs.getString("responsable"), rs.getObject("fecha_hora", OffsetDateTime.class),
                rs.getString("estado"), rs.getString("veredicto"), rs.getObject("fecha_hora_resolucion", OffsetDateTime.class),
                rs.getString("foto_recurso"),
                rs.getString("codigo_sis"), rs.getString("carnet_identidad")
            ),
            idIntento
        );

        if (resultados.isEmpty()) {
            throw new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                "Incidencia no encontrada"
            );
        }

        Intento intento = resultados.get(0);

        if ("RESUELTA".equalsIgnoreCase(intento.estado())) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "La incidencia ya fue resuelta"
            );
        }

        acceso.verificarExamenActual(intento.idExamen());

        Long idDocente = acceso.obtenerDocenteAutenticado();

        int actualizados = jdbc.update("""
            UPDATE academico.intento_ingreso_no_autorizado
            SET estado = 'RESUELTA',
                veredicto = ?,
                fecha_hora_resolucion = now(),
                id_docente_resolucion = ?
            WHERE id_intento = ? AND estado = 'PENDIENTE'
            """, veredictoLimpio, idDocente, idIntento);

        if (actualizados == 0) throw new ResponseStatusException(HttpStatus.CONFLICT, "La incidencia ya fue resuelta");
        eventos.publishEvent(new AvisosHistorial.Cambio(intento.idExamen()));
        return new MensajeRespuesta("Incidencia resuelta correctamente");
    }
}
