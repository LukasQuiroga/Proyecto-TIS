package com.lacomarcasoft.dto.response;

public record AuxiliarExamenRespuesta(

    Long idUsuario,
    String nombreCompleto,
    String codigoSis,
    boolean tieneFoto

) {}
