package com.lacomarcasoft.service;

final class HorarioAsistencia {
    private HorarioAsistencia() {}

    // Consulta compartida por el selector, el lector QR y el registro de asistencia.
    static final String EXAMENES_EN_CURSO = """
        (SELECT horario.*
         FROM (
             SELECT e.*, (e.fecha_examen + e.hora_inicio) AT TIME ZONE 'America/La_Paz' AS inicio,
                    (e.fecha_examen + e.hora_fin) AT TIME ZONE 'America/La_Paz' AS fin
             FROM academico.examen_visible e
             WHERE e.estado IN ('ACTIVO', 'PROGRAMADO')
         ) horario
         WHERE horario.inicio <= statement_timestamp() AND statement_timestamp() < horario.fin)
        """;
}
