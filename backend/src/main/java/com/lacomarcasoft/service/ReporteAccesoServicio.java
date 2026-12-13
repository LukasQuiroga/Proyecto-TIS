package com.lacomarcasoft.service;

import com.lacomarcasoft.repository.ExamenRepositorio;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ReporteAccesoServicio {

    private final ExamenRepositorio examenRepositorio;

    public ReporteAccesoServicio(ExamenRepositorio examenRepositorio) {
        this.examenRepositorio = examenRepositorio;
    }

    public Long obtenerIdDocenteSiCorresponde() {
        Authentication authentication =
                SecurityContextHolder.getContext().getAuthentication();

        if (authentication == null
                || !authentication.isAuthenticated()
                || !(authentication.getDetails() instanceof Long idUsuario)) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Usuario no autenticado"
            );
        }

        boolean tienePermiso = authentication.getAuthorities().stream()
                .anyMatch(a -> "GENERAR_REPORTES".equals(a.getAuthority()));

        if (!tienePermiso) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "No tiene permiso para generar reportes"
            );
        }

        boolean esDocente = authentication.getAuthorities().stream()
                .anyMatch(a -> "ROLE_DOCENTE".equals(a.getAuthority()));

        return esDocente ? idUsuario : null;
    }

    public void validarAccesoExamen(Long idExamen) {
        Long idDocente = obtenerIdDocenteSiCorresponde();

        if (idDocente == null && (idExamen == null || !examenRepositorio.existsById(idExamen))) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Examen no encontrado");
        }

        if (idDocente != null
                && (idExamen == null
                || !examenRepositorio.perteneceADocente(idExamen, idDocente))) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "El examen no pertenece al docente autenticado"
            );
        }
    }
}