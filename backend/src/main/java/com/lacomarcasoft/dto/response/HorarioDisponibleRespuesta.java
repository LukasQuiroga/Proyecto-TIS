package com.lacomarcasoft.dto.response;

import java.time.LocalTime;

public record HorarioDisponibleRespuesta(
        LocalTime horaInicio,
        LocalTime horaFin
) {}