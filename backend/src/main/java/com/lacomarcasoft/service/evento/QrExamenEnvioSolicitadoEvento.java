package com.lacomarcasoft.service.evento;

import java.time.LocalDate;
import java.time.LocalTime;

public record QrExamenEnvioSolicitadoEvento(Long idExamen, Horario anterior) {
    public record Horario(LocalDate fecha, LocalTime inicio, LocalTime fin) {}

    public static QrExamenEnvioSolicitadoEvento paraEdicion(
            Long idExamen, boolean cambio, LocalDate fecha, LocalTime inicio, LocalTime fin) {
        Horario anterior = cambio && fecha != null && inicio != null && fin != null
                ? new Horario(fecha, inicio, fin) : null;
        return new QrExamenEnvioSolicitadoEvento(idExamen, anterior);
    }

    public QrExamenEnvioSolicitadoEvento(Long idExamen) {
        this(idExamen, null);
    }
}
