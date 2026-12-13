package com.lacomarcasoft.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import java.time.OffsetDateTime;

public record RegistrarIngresoSolicitud(
    @NotNull(message = "Debe indicar el estudiante")
    @Positive(message = "El identificador del estudiante debe ser positivo")
    Long idEstudiante,

    OffsetDateTime fechaHoraDispositivo,

    @Pattern(
        regexp = "QR|CODIGO|DOCUMENTO",
        message = "El metodo de registro debe ser QR, CODIGO o DOCUMENTO"
    )
    String metodoRegistro,

    String codigoQr,
    @jakarta.validation.constraints.Size(max = 100) String comprobanteOffline
) {}
