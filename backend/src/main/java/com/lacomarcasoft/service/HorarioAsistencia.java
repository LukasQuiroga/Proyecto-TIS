package com.lacomarcasoft.service;

import com.lacomarcasoft.modelo.Examen;
import java.time.LocalDateTime;
import java.time.ZoneId;

final class HorarioAsistencia {
    private HorarioAsistencia() {}

    static final ZoneId ZONA = ZoneId.of("America/La_Paz");
    static final int MINUTOS_ANTES = 20;

    static boolean enHorario(Examen examen, LocalDateTime ahora) {
        var inicio = examen.inicioProgramado();
        var fin = examen.finProgramado();
        return inicio != null && fin != null
                && !ahora.isBefore(inicio.minusMinutes(MINUTOS_ANTES))
                && ahora.isBefore(fin);
    }

    // El selector y el registro usan la apertura de asistencia como inicio.
    static final String EXAMENES_EN_CURSO = """
        (SELECT horario.*
         FROM (
             SELECT e.*, (e.fecha_examen + e.hora_inicio - make_interval(mins => %d)) AT TIME ZONE 'America/La_Paz' AS inicio,
                    (e.fecha_examen + e.hora_fin) AT TIME ZONE 'America/La_Paz' AS fin
             FROM academico.examen_visible e
             WHERE e.estado IN ('ACTIVO', 'PROGRAMADO')
         ) horario
         WHERE horario.inicio <= statement_timestamp() AND statement_timestamp() < horario.fin)
        """.formatted(MINUTOS_ANTES);
}
