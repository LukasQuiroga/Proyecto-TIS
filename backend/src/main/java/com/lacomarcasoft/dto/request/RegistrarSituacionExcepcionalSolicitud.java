
package com.lacomarcasoft.dto.request;

public record RegistrarSituacionExcepcionalSolicitud(
        Long idExamen,
        Long idEstudiante,
        String tipoSituacion,
        String descripcion
) {
}
