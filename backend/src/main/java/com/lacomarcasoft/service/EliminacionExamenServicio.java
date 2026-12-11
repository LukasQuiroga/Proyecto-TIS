package com.lacomarcasoft.service;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class EliminacionExamenServicio {
    private final JdbcTemplate jdbc;

    public EliminacionExamenServicio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional
    public void eliminar(Long examen, Long docente) {
        if (docente == null || jdbc.queryForList("""
                SELECT e.id_examen FROM academico.examen e
                JOIN academico.materia m USING (id_materia)
                WHERE e.id_examen = ? AND m.id_docente = ?
                FOR UPDATE OF e, m
                """, Long.class, examen, docente).isEmpty()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Solo el docente titular puede eliminar el examen");
        }
        try {
            jdbc.update("DELETE FROM academico.qr_examen_estudiante WHERE id_examen = ?", examen);
            jdbc.update("DELETE FROM academico.habilitacion_estudiante WHERE id_examen = ?", examen);
            jdbc.update("DELETE FROM academico.examen_estudiante WHERE id_examen = ?", examen);
            jdbc.update("DELETE FROM academico.examen WHERE id_examen = ?", examen);
        } catch (DataIntegrityViolationException ex) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "El examen tiene historial asociado que debe conservarse", ex);
        }
    }
}
