package com.lacomarcasoft.dto.request;

import java.util.List;

public record ActualizarUsuarioSolicitud(
    String nombre,
    String apellido,
    String carnetIdentidad,
    String correo,
    List<Long> idsCarreras,
    String codigoSis,
    Boolean activo,
    Long idRol,
    List<Long> idsMaterias
){}