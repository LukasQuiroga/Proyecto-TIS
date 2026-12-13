package com.lacomarcasoft.service;

import com.lacomarcasoft.modelo.Examen;
import com.lacomarcasoft.modelo.Usuario;
import com.lacomarcasoft.repository.ConsultaExamenEstudianteRepositorio;
import com.lacomarcasoft.repository.ExamenRepositorio;
import com.lacomarcasoft.repository.UsuarioRepositorio;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.Comparator;
import java.util.List;
import java.time.LocalDate;
import java.time.LocalTime;

@Service
public class SituacionExcepcionalCatalogoServicio {

    private final ExamenRepositorio examenRepositorio;
    private final UsuarioRepositorio usuarioRepositorio;
    private final ConsultaExamenEstudianteRepositorio consultaExamenEstudianteRepositorio;

    public record ExamenOpcion(
            Long idExamen,
            String nombreExamen,
            LocalDate fechaExamen,
            LocalTime horaInicio,
            LocalTime horaFin
    ) {
    }

    public record EstudianteOpcion(
            Long idEstudiante,
            String nombreEstudiante,
            String codigoSis,
            String carnetIdentidad
    ) {
    }

    public SituacionExcepcionalCatalogoServicio(
            ExamenRepositorio examenRepositorio,
            UsuarioRepositorio usuarioRepositorio,
            ConsultaExamenEstudianteRepositorio consultaExamenEstudianteRepositorio
    ) {
        this.examenRepositorio = examenRepositorio;
        this.usuarioRepositorio = usuarioRepositorio;
        this.consultaExamenEstudianteRepositorio =
                consultaExamenEstudianteRepositorio;
    }

    @Transactional(readOnly = true)
        public List<ExamenOpcion> listarExamenes() {
        Long idDocente = obtenerIdDocenteAutenticado();

        return examenRepositorio.listarPorDocente(idDocente)
                .stream()
                .map(examen -> new ExamenOpcion(
                        examen.getIdExamen(),
                        examen.getNombreExamen(),
                        examen.getFechaExamen(),
                        examen.getHoraInicio(),
                        examen.getHoraFin()
                ))
                .sorted(Comparator.comparing(
                        ExamenOpcion::nombreExamen,
                        String.CASE_INSENSITIVE_ORDER
                ))
                .toList();
        }

    @Transactional(readOnly = true)
    public List<EstudianteOpcion> listarEstudiantes(Long idExamen) {
        Long idDocente = obtenerIdDocenteAutenticado();
        if (idExamen == null || idExamen <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Identificador de examen invalido"
            );
        }

        if (!examenRepositorio.existsById(idExamen)) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Examen no encontrado"
            );
        }

        if (!examenRepositorio.perteneceADocente(idExamen, idDocente)) {
                throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "El examen no pertenece al docente autenticado"
                );
        }

        return usuarioRepositorio.findAll()
                .stream()
                .filter(usuario ->
                        consultaExamenEstudianteRepositorio.existeInscripcion(
                                idExamen,
                                usuario.getIdUsuario()
                        )
                )
                .map(usuario -> new EstudianteOpcion(
                        usuario.getIdUsuario(),
                        usuario.getNombre() + " " + usuario.getApellido(),
                        usuario.getCodigoSis(),
                        usuario.getCarnetIdentidad()
                ))
                .sorted(Comparator.comparing(
                        EstudianteOpcion::nombreEstudiante,
                        String.CASE_INSENSITIVE_ORDER
                ))
                .toList();
    }

    private Long obtenerIdDocenteAutenticado() {
        Authentication autenticacion = SecurityContextHolder
                .getContext()
                .getAuthentication();

        if (autenticacion == null
                || !autenticacion.isAuthenticated()
                || !(autenticacion.getDetails() instanceof Long idDocente)) {
                throw new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED,
                        "Debe iniciar sesion"
                );
        }

        Usuario docente = usuarioRepositorio.findById(idDocente)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED,
                        "Usuario autenticado no encontrado"
                ));

        if (!Boolean.TRUE.equals(docente.getActivo())
                || docente.getRol() == null
                || !"DOCENTE".equalsIgnoreCase(
                        docente.getRol().getNombreRol())) {
                throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "No tiene permisos para consultar el catalogo"
                );
        }

        return idDocente;
        }
}
