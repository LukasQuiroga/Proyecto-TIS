package com.lacomarcasoft.dto.response;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

public record ExamenRespuesta(

    Long idExamen,
    String codigo,
    String nombreExamen,
    Long idMateria,
    Long idDocente,
    String nombreAsignatura,
    Long idAsignatura,
    String grupo,
    String tipoEvaluacion,
    String gestion,
    String estado,
    String descripcion,
    LocalDate fechaExamen,
    LocalTime horaInicio,
    LocalTime horaFin,
    Integer duracionMinutos,
    String aula,
    List<AuxiliarExamenRespuesta> auxiliares

) {}