package com.lacomarcasoft.service;

import org.springframework.context.ApplicationEventPublisher;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class EliminacionExamenServicio {
    private final JdbcTemplate jdbc;

    private final AuditoriaAccionesServicio auditoria;
    private final ApplicationEventPublisher eventos;

    public EliminacionExamenServicio(JdbcTemplate jdbc, AuditoriaAccionesServicio auditoria,
                                     ApplicationEventPublisher eventos) {
        this.jdbc = jdbc;
        this.auditoria = auditoria;
        this.eventos = eventos;
    }

    @Transactional
    public void eliminar(Long examen, Long docente, HttpServletRequest request) {
        if (docente == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Solo el docente titular puede eliminar el examen");
        }
        var datos = jdbc.queryForList("""
                SELECT e.nombre_examen, e.codigo FROM academico.examen e
                JOIN academico.materia m USING (id_materia)
                WHERE e.id_examen = ? AND m.id_docente = ? AND e.eliminado_en IS NULL
                AND e.id_materia IN (SELECT id_materia FROM academico.materia_visible)
                FOR UPDATE OF e, m
                """, examen, docente);
        if (datos.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Examen no encontrado para el docente titular");
        }
        jdbc.update("""
                UPDATE academico.examen SET eliminado_en = statement_timestamp(), eliminado_por = ?
                WHERE id_examen = ?
                """, docente, examen);
        var fila = datos.get(0);
        auditoria.registrarObligatorio(docente, request, "ELIMINAR_EXAMEN",
                "Eliminación lógica del examen #" + examen + " " + fila.get("nombre_examen")
                + (fila.get("codigo") == null ? "" : " (" + fila.get("codigo") + ")"));
        eventos.publishEvent(new AvisosHistorial.Cambio(examen));
    }
}
