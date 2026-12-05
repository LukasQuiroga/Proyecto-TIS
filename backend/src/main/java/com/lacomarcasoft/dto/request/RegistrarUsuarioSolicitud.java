package com.lacomarcasoft.dto.request;

import jakarta.validation.constraints.NotBlank;

import java.util.List;

public record RegistrarUsuarioSolicitud(

        @NotBlank(message = "El nombre es obligatorio")
        String nombre,

        @NotBlank(message = "El apellido es obligatorio")
        String apellido,

        String carnetIdentidad,

        String correo,

        String contrasena,

        Long idRol,

        Boolean activo,

        String codigoSis,

        List<Long> idsCarreras

) {
}