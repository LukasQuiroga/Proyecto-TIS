package com.lacomarcasoft.dto.response;

public record EstudianteBusquedaRespuesta(

    Long idUsuario,
    String nombreCompleto,
    String codigoSis,
    boolean tieneFoto

) {}
