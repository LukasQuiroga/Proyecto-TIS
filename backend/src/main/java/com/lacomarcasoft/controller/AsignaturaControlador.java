package com.lacomarcasoft.controller;

import com.lacomarcasoft.dto.request.RegistrarAsignaturaSolicitud;
import com.lacomarcasoft.dto.response.AsignaturaRespuesta;
import com.lacomarcasoft.service.AsignaturaServicio;
import com.lacomarcasoft.service.AuditoriaAccionesServicio;
import com.lacomarcasoft.dto.response.GrupoAsignaturaRespuesta;
import com.lacomarcasoft.dto.response.DocentesPorFacultadRespuesta;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/asignaturas")
public class AsignaturaControlador {

    private final AsignaturaServicio asignaturaServicio;
    private final AuditoriaAccionesServicio auditoria;

    public AsignaturaControlador(
            AsignaturaServicio asignaturaServicio,
            AuditoriaAccionesServicio auditoria
    ) {
        this.asignaturaServicio = asignaturaServicio;
        this.auditoria = auditoria;
    }

    @PostMapping
    public ResponseEntity<AsignaturaRespuesta> registrar(
            @Valid @RequestBody RegistrarAsignaturaSolicitud solicitud,
            Authentication authentication,
            HttpServletRequest request
    ) {

        AsignaturaRespuesta respuesta =
                asignaturaServicio.registrar(solicitud);

        auditoria.registrar(
                authentication,
                request,
                "CREAR_ASIGNATURA",
                "Creación de la asignatura "
                        + (respuesta.codigoAsignatura() != null
                            ? respuesta.codigoAsignatura()
                            : respuesta.nombreAsignatura())
        );

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(respuesta);
    }

    @GetMapping
    public ResponseEntity<List<AsignaturaRespuesta>> listar(
            @RequestParam(
                    name = "buscar",
                    required = false
            ) String buscar,
            Authentication authentication
    ) {

        return ResponseEntity.ok(
                asignaturaServicio.listar(
                        buscar,
                        idDocenteParaConsulta(authentication)
                )
        );
    }

    private Long idDocenteParaConsulta(Authentication authentication) {

        if (authentication == null || !authentication.isAuthenticated()) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Debe iniciar sesión"
            );
        }

        boolean administrador = authentication.getAuthorities().stream()
                .anyMatch(authority ->
                        "ROLE_ADMINISTRADOR".equals(authority.getAuthority()));

        if (administrador) {
            return null;
        }

        boolean docente = authentication.getAuthorities().stream()
                .anyMatch(authority ->
                        "ROLE_DOCENTE".equals(authority.getAuthority()));

        if (!docente) {
            return null;
        }

        if (authentication.getDetails() instanceof Long idUsuario) {
            return idUsuario;
        }

        throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED,
                "No se pudo identificar al docente"
        );
    }

    @GetMapping("/docentes")
        public ResponseEntity<DocentesPorFacultadRespuesta> listarDocentes(
                @RequestParam Long idFacultad
        ) {
        return ResponseEntity.ok(
                asignaturaServicio.listarDocentesPorFacultad(idFacultad)
        );
        }

    @GetMapping("/codigo-disponible")
    public ResponseEntity<Map<String, String>> obtenerCodigoDisponible() {

        return ResponseEntity.ok(
                Map.of(
                        "codigo",
                        asignaturaServicio.generarCodigoDisponible()
                )
        );
    }

    @GetMapping("/{id}")
    public ResponseEntity<AsignaturaRespuesta> obtenerPorId(
            @PathVariable Long id
    ) {

        return ResponseEntity.ok(
                asignaturaServicio.obtenerPorId(id)
        );
    }

        @GetMapping("/{id}/grupos")
        public ResponseEntity<List<GrupoAsignaturaRespuesta>> listarGrupos(
                @PathVariable Long id
        ) {
        return ResponseEntity.ok(
                asignaturaServicio.listarGrupos(id)
        );
        }

}