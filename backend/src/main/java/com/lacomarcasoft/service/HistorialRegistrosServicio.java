package com.lacomarcasoft.service;

import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class HistorialRegistrosServicio {
    public record Examen(long id, String codigo, String nombre, boolean sugerido) {}
    public record Registro(long id, String tipo, OffsetDateTime fecha, String estudiante,
                           String codigo, long idExamen, String examen, String detalle, String estado) {}
    public record Pagina(List<Registro> registros, long asistencias, long incidentes,
                         long duplicados, long faltantes, long licencias, long total, int pagina, int paginas) {}

    private final JdbcClient jdbc;
    public HistorialRegistrosServicio(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<Examen> examenes(Long docente) {
        return jdbc.sql("""
            WITH opciones AS (
                SELECT e.id_examen, e.codigo, e.nombre_examen,
                       e.fecha_examen + e.hora_inicio AS inicio,
                       e.fecha_examen + e.hora_fin AS fin,
                       CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz' AS ahora
                FROM academico.examen_visible e JOIN academico.materia m USING (id_materia)
                WHERE CAST(:docente AS bigint) IS NULL OR m.id_docente = :docente
            ), cercano AS (
                SELECT id_examen FROM opciones
                WHERE inicio IS NOT NULL AND fin IS NOT NULL AND fin >= inicio
                ORDER BY CASE WHEN inicio <= ahora AND ahora < fin THEN 0 ELSE 1 END,
                         GREATEST(inicio - ahora, ahora - fin, INTERVAL '0'),
                         CASE WHEN inicio >= ahora THEN 0 ELSE 1 END,
                         inicio DESC, id_examen
                LIMIT 1
            )
            SELECT o.id_examen, o.codigo, o.nombre_examen,
                   EXISTS (SELECT 1 FROM cercano c WHERE c.id_examen = o.id_examen) AS sugerido
            FROM opciones o ORDER BY inicio DESC NULLS LAST, o.id_examen
            """).param("docente", docente).query((r,n) -> new Examen(r.getLong(1),
                    r.getString(2), r.getString(3), r.getBoolean(4))).list();
    }

    private static final String MOVIMIENTOS = """
        WITH movimientos AS (
            SELECT ie.id_ingreso AS id, 'Asistencia' AS tipo, ie.fecha_hora_ingreso AS fecha,
                   ie.id_examen, ie.id_estudiante, ie.metodo_registro AS detalle,
                   ie.estado, NULL::text AS identificador
            FROM academico.ingreso_examen ie
            UNION ALL
            SELECT i.id_intento, 'Incidente', i.fecha_hora, i.id_examen, i.id_estudiante,
                   i.motivo_rechazo, i.estado, i.identificador_intentado
            FROM academico.intento_ingreso_no_autorizado i WHERE :verIncidentes
            UNION ALL
            SELECT s.id_situacion, 'Licencia',
                   (s.fecha_ocurrencia + s.hora_ocurrencia) AT TIME ZONE 'America/La_Paz',
                   s.id_examen, s.id_estudiante, s.tipo_situacion, NULL, NULL
            FROM academico.situacion_excepcional s
            WHERE :esDocente
            UNION ALL
            SELECT me.id_estudiante, 'Faltante',
                   (ex.fecha_examen + ex.hora_inicio) AT TIME ZONE 'America/La_Paz',
                   ex.id_examen, me.id_estudiante, 'Sin asistencia registrada', NULL, NULL
            FROM academico.examen_visible ex
            JOIN academico.materia_estudiante me ON me.id_materia = ex.id_materia
            JOIN seguridad.usuario alumno ON alumno.id_usuario = me.id_estudiante
            JOIN seguridad.rol rol ON rol.id_rol = alumno.id_rol
            WHERE :esDocente AND alumno.activo AND UPPER(rol.nombre_rol) = 'ESTUDIANTE'
              AND ex.fecha_examen + ex.hora_inicio <= CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'
              AND NOT EXISTS (
                  SELECT 1 FROM academico.ingreso_examen ingreso
                  WHERE ingreso.id_examen = ex.id_examen AND ingreso.id_estudiante = me.id_estudiante
              )
              AND NOT EXISTS (
                  SELECT 1 FROM academico.expulsion x
                  WHERE x.id_examen = ex.id_examen AND x.id_estudiante = me.id_estudiante
              )
              AND NOT EXISTS (
                  SELECT 1 FROM academico.situacion_excepcional licencia
                  WHERE licencia.id_examen = ex.id_examen AND licencia.id_estudiante = me.id_estudiante
              )
        ), filtrados AS (
            SELECT v.*, e.nombre_examen,
                   COALESCE(NULLIF(TRIM(CONCAT_WS(' ', u.nombre, u.apellido)), ''), CASE WHEN v.tipo = 'Licencia' THEN 'Todo el examen' ELSE 'No identificado' END) AS estudiante,
                   COALESCE(u.codigo_sis, v.identificador, '') AS codigo
            FROM movimientos v JOIN academico.examen_visible e USING (id_examen)
            JOIN academico.materia m USING (id_materia)
            LEFT JOIN seguridad.usuario u ON u.id_usuario = v.id_estudiante
            WHERE (CAST(:docente AS bigint) IS NULL OR m.id_docente = :docente)
              AND (CAST(:examen AS bigint) IS NULL OR e.id_examen = :examen)
              AND (:q = '' OR strpos(lower(concat_ws(' ', u.nombre, u.apellido, u.codigo_sis, v.identificador)), lower(:q)) > 0)
        )
        """;
    private static final String TIPO = """
        (:tipo = 'Todos' OR tipo = :tipo)
        AND (NOT :duplicados OR (tipo = 'Incidente' AND detalle = 'Ingreso duplicado'))
        """;

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Pagina listar(Long docente, boolean verIncidentes, Long examen, String q,
                         String tipo, boolean duplicados, int pagina) {
        if (!List.of("Todos","Asistencia","Incidente","Faltante","Licencia").contains(tipo) || pagina < 1 ||
                q.length() > 160 || (examen != null && examen <= 0)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Filtros inválidos");
        }
        var parametros = new org.springframework.jdbc.core.namedparam.MapSqlParameterSource()
                .addValue("esDocente", docente != null)
                .addValue("docente", docente).addValue("examen", examen).addValue("q", q.trim())
                .addValue("tipo", tipo).addValue("duplicados", duplicados).addValue("verIncidentes", verIncidentes);
        long[] totales = jdbc.sql(MOVIMIENTOS + """
            SELECT count(*) FILTER (WHERE tipo = 'Asistencia'),
                   count(*) FILTER (WHERE tipo = 'Incidente'),
                   count(*) FILTER (WHERE tipo = 'Incidente' AND detalle = 'Ingreso duplicado'),
                   count(*) FILTER (WHERE tipo = 'Faltante'),
                   count(*) FILTER (WHERE tipo = 'Licencia'),
                   count(*) FILTER (WHERE
            """ + TIPO + ") FROM filtrados").paramSource(parametros)
                .query((r,n) -> new long[]{r.getLong(1),r.getLong(2),r.getLong(3),r.getLong(4),r.getLong(5),r.getLong(6)}).single();
        int paginas = (int)Math.max(1,(totales[5]+9)/10);
        int actual = Math.min(pagina,paginas);
        var filas = jdbc.sql(MOVIMIENTOS + "SELECT * FROM filtrados WHERE " + TIPO +
                " ORDER BY fecha DESC, tipo, id DESC, id_examen DESC LIMIT 10 OFFSET :offset")
                .paramSource(parametros.addValue("offset", (actual-1L)*10))
                .query((r,n) -> new Registro(r.getLong("id"), r.getString("tipo"),
                        r.getObject("fecha",OffsetDateTime.class),r.getString("estudiante"),
                        r.getString("codigo"),r.getLong("id_examen"),r.getString("nombre_examen"),
                        r.getString("detalle"),r.getString("estado"))).list();
        return new Pagina(filas,totales[0],totales[1],totales[2],totales[3],totales[4],totales[5],actual,paginas);
    }
}
