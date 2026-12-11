package com.lacomarcasoft.controller;

import com.lacomarcasoft.dto.request.ConfigurarExamenSolicitud;
import com.lacomarcasoft.dto.request.RegistrarExamenSolicitud;
import com.lacomarcasoft.dto.response.ExamenRespuesta;
import com.lacomarcasoft.service.AuditoriaAccionesServicio;
import com.lacomarcasoft.service.ExamenServicio;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import com.lacomarcasoft.dto.response.HorarioDisponibleRespuesta;
import org.springframework.format.annotation.DateTimeFormat;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/examenes")
public class ExamenControlador {

    private final com.lacomarcasoft.service.EliminacionExamenServicio eliminacion;
    private final ExamenServicio examenServicio;
    private final AuditoriaAccionesServicio auditoria;

    public ExamenControlador(
            com.lacomarcasoft.service.EliminacionExamenServicio eliminacion,
            ExamenServicio examenServicio,
            AuditoriaAccionesServicio auditoria
    ) {
        this.eliminacion = eliminacion;
        this.examenServicio = examenServicio;
        this.auditoria = auditoria;
    }

    @PostMapping
    public ResponseEntity<ExamenRespuesta> registrar(
            @Valid @RequestBody RegistrarExamenSolicitud solicitud,
            Authentication authentication,
            HttpServletRequest request
    ) {

        ExamenRespuesta respuesta =
                examenServicio.registrar(
                        solicitud,
                        idDocenteEscritura(authentication)
                );

        auditoria.registrar(
                authentication,
                request,
                "CREAR_EXAMEN",
                "Creación del examen "
                        + (respuesta.codigo() != null
                            ? respuesta.codigo()
                            : "#" + respuesta.idExamen())
        );

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(respuesta);
    }

    @GetMapping
    public ResponseEntity<List<ExamenRespuesta>> listar(
            Authentication authentication,
            @RequestParam(
                    name = "buscar",
                    required = false
            ) String buscar
    ) {

        return ResponseEntity.ok(
                examenServicio.listar(buscar, idDocente(authentication))
        );
    }

    private Long idDocente(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Debe iniciar sesión"
            );
        }

        boolean administrador = authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_ADMINISTRADOR".equals(authority.getAuthority()));
        if (administrador) {
            return null;
        }

        boolean docente = authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_DOCENTE".equals(authority.getAuthority()));
        if (docente && authentication.getDetails() instanceof Long idUsuario) {
            return idUsuario;
        }

        throw new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "No tiene permiso para consultar estos exámenes"
        );
    }

    private Long idDocenteEscritura(Authentication authentication) {

        if (authentication == null || !authentication.isAuthenticated()) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Debe iniciar sesión"
            );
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

    @GetMapping("/materias/{idMateria}/plan-de-estudios")
    public ResponseEntity<Map<String, String>> obtenerPlanEstudiosMateria(
            @PathVariable Long idMateria
    ) {

        return ResponseEntity.ok(
                Map.of(
                        "plan",
                        examenServicio.obtenerPlanEstudiosPorMateria(idMateria)
                )
        );
    }

    @GetMapping("/horarios-disponibles")
        public ResponseEntity<List<HorarioDisponibleRespuesta>> obtenerHorariosDisponibles(
                @RequestParam("fecha")
                @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
                LocalDate fecha,
                @RequestParam("idMateria")
                Long idMateria,
                @RequestParam(value = "idExamen", required = false)
                Long idExamen,
                Authentication authentication
        ) {
                return ResponseEntity.ok(
                        examenServicio.obtenerHorariosDisponibles(
                                fecha,
                                idMateria,
                                idExamen,
                                idDocenteEscritura(authentication)
                        )
                );
        }

    @GetMapping("/{id}")
    public ResponseEntity<ExamenRespuesta> obtenerPorId(
            @PathVariable Long id
    ) {

        return ResponseEntity.ok(
                examenServicio.obtenerPorId(id)
        );
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> eliminar(@PathVariable Long id, Authentication authentication,
                                         HttpServletRequest request) {
        eliminacion.eliminar(id, idDocenteEscritura(authentication));
        auditoria.registrar(authentication, request, "ELIMINAR_EXAMEN", "Eliminación del examen #" + id);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{id}")
    public ResponseEntity<ExamenRespuesta> actualizar(
            @PathVariable Long id,
            @Valid @RequestBody RegistrarExamenSolicitud solicitud,
            Authentication authentication,
            HttpServletRequest request
    ) {

        ExamenRespuesta respuesta =
                examenServicio.actualizar(
                        id,
                        solicitud,
                        idDocenteEscritura(authentication)
                );

        auditoria.registrar(
                authentication,
                request,
                "ACTUALIZAR_EXAMEN",
                "Actualización del examen "
                        + (respuesta.codigo() != null
                            ? respuesta.codigo()
                            : "#" + id)
        );

        return ResponseEntity.ok(respuesta);
    }


@PutMapping("/{id}/configuracion")
public ResponseEntity<ExamenRespuesta> configurar(
        @PathVariable Long id,
        @Valid @RequestBody ConfigurarExamenSolicitud solicitud,
        Authentication authentication,
        HttpServletRequest request
) {

        ExamenRespuesta respuesta =
                examenServicio.configurar(id, solicitud);

        auditoria.registrar(
                authentication,
                request,
                "CONFIGURAR_EXAMEN",
                "Configuración del examen #" + id
        );

        return ResponseEntity.ok(respuesta);
}

}
