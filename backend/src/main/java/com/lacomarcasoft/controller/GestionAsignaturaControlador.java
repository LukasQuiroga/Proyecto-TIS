package com.lacomarcasoft.controller;

import com.lacomarcasoft.service.GestionAsignaturaServicio;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/asignaturas")
public class GestionAsignaturaControlador {
    private final GestionAsignaturaServicio gestion;

    public GestionAsignaturaControlador(GestionAsignaturaServicio gestion) {
        this.gestion = gestion;
    }

    private Long actor(Authentication auth) {
        if (auth == null || !(auth.getDetails() instanceof Long id)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sesión no válida");
        }
        return id;
    }

    @GetMapping("/{id}/edicion")
    public java.util.Map<String, Object> consultar(@PathVariable Long id) {
        return gestion.formulario(id);
    }

    @PutMapping("/{id}")
    public java.util.List<Long> editar(@PathVariable Long id, @Valid @RequestBody GestionAsignaturaServicio.Cambios datos,
                       Authentication auth, HttpServletRequest request) {
        return gestion.editar(id, datos, actor(auth), request);
    }

    @DeleteMapping("/{id}")
    public java.util.List<Long> eliminar(@PathVariable Long id, Authentication auth, HttpServletRequest request) {
        return gestion.eliminar(id, actor(auth), request);
    }
}
