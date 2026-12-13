package com.lacomarcasoft.service;

import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ReporteExpulsadosServicio {
    private static final String ACCION = "GENERAR_REPORTE_EXPULSADOS";
    private final JdbcClient jdbc;
    private final ReporteAccesoServicio acceso;
    private final ReporteSnapshotServicio snapshots;

    public ReporteExpulsadosServicio(JdbcClient jdbc, ReporteAccesoServicio acceso,
                                    ReporteSnapshotServicio snapshots) {
        this.jdbc = jdbc;
        this.acceso = acceso;
        this.snapshots = snapshots;
    }

    public record Fila(String codigo, String estudiante, OffsetDateTime fecha,
                       String motivo, String responsable) {}
    public record Reporte(long idReporte, long idExamen, String nombreExamen, String asignatura,
                          String codigoExamen, OffsetDateTime fechaGeneracion, String nombreGenerador,
                          int totalExpulsados, List<Fila> expulsados) {}
    public record Resumen(long idReporte, String nombreExamen, String asignatura,
                          OffsetDateTime fechaGeneracion, String nombreGenerador, int totalExpulsados) {}

    @Transactional
    public Reporte generar(long examen, long usuario, String ip) {
        acceso.validarAccesoExamen(examen);
        var filas = jdbc.sql("""
            SELECT COALESCE(u.codigo_sis, ''), concat_ws(' ', u.nombre, u.apellido),
                   x.fecha_hora_expulsion, x.motivo, concat_ws(' ', r.nombre, r.apellido)
            FROM academico.expulsion x
            JOIN seguridad.usuario u ON u.id_usuario = x.id_estudiante
            JOIN seguridad.usuario r ON r.id_usuario = x.id_responsable
            WHERE x.id_examen = ?
            ORDER BY x.fecha_hora_expulsion DESC, x.id_expulsion DESC
            """).param(examen).query((rs,i) -> new Fila(rs.getString(1), rs.getString(2),
                rs.getObject(3, OffsetDateTime.class), rs.getString(4), rs.getString(5))).list();

        var reporte = jdbc.sql("""
            WITH registro AS (
                INSERT INTO seguridad.log_actividad (id_usuario,tipo_accion,descripcion,ip_origen,fecha,exitosa)
                VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, TRUE)
                RETURNING id_log, fecha, id_usuario
            )
            SELECT l.id_log, e.nombre_examen, a.nombre_asignatura, e.codigo, l.fecha,
                   concat_ws(' ', u.nombre, u.apellido)
            FROM registro l JOIN seguridad.usuario u USING (id_usuario)
            JOIN academico.examen_visible e ON e.id_examen = ?
            JOIN academico.materia m ON m.id_materia = e.id_materia
            JOIN academico.asignatura a ON a.id_asignatura = m.id_asignatura
            """).params(usuario, ACCION, "idExamen=" + examen + ";expulsados=" + filas.size(), ip, examen)
            .query((rs,i) -> new Reporte(rs.getLong(1), examen, rs.getString(2), rs.getString(3),
                rs.getString(4), rs.getObject(5, OffsetDateTime.class), rs.getString(6), filas.size(), filas))
            .optional().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        snapshots.guardar(reporte.idReporte(), reporte);
        return reporte;
    }

    @Transactional(readOnly = true)
    public List<Resumen> historial(String buscar) {
        Long docente = acceso.obtenerIdDocenteSiCorresponde();
        return jdbc.sql("""
            SELECT l.id_log, s.contenido->>'nombreExamen', s.contenido->>'asignatura', l.fecha,
                   s.contenido->>'nombreGenerador', (s.contenido->>'totalExpulsados')::int
            FROM seguridad.log_actividad l
            JOIN seguridad.reporte_snapshot s ON s.id_reporte = l.id_log
            JOIN academico.examen_visible e ON e.id_examen = (s.contenido->>'idExamen')::bigint
            JOIN academico.materia m ON m.id_materia = e.id_materia
            WHERE l.tipo_accion = :accion
              AND (CAST(:docente AS bigint) IS NULL OR m.id_docente = :docente)
              AND strpos(lower(concat_ws(' ', s.contenido->>'nombreExamen', s.contenido->>'asignatura',
                  s.contenido->>'codigoExamen', s.contenido->>'nombreGenerador')), lower(:buscar)) > 0
            ORDER BY l.fecha DESC, l.id_log DESC
            """).param("accion", ACCION).param("docente", docente).param("buscar", buscar.trim())
            .query((rs,i) -> new Resumen(rs.getLong(1), rs.getString(2), rs.getString(3),
                rs.getObject(4, OffsetDateTime.class), rs.getString(5), rs.getInt(6))).list();
    }

    @Transactional(readOnly = true)
    public Reporte obtener(long id) {
        long examen = jdbc.sql("""
            SELECT e.id_examen FROM seguridad.log_actividad l
            JOIN seguridad.reporte_snapshot s ON s.id_reporte = l.id_log
            JOIN academico.examen_visible e ON e.id_examen = (s.contenido->>'idExamen')::bigint
            WHERE l.id_log = ? AND l.tipo_accion = ?
            """).params(id, ACCION).query(Long.class).optional()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        acceso.validarAccesoExamen(examen);
        return snapshots.recuperar(id, Reporte.class)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }
}
