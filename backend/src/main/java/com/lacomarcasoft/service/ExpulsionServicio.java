
package com.lacomarcasoft.service;

import com.lacomarcasoft.dto.request.RegistrarExpulsionSolicitud;
import com.lacomarcasoft.modelo.Expulsion;
import com.lacomarcasoft.repository.ConsultaExamenEstudianteRepositorio;
import com.lacomarcasoft.repository.ExamenRepositorio;
import com.lacomarcasoft.repository.ExpulsionRepositorio;
import com.lacomarcasoft.repository.UsuarioRepositorio;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import com.lacomarcasoft.dto.response.HistorialExpulsionRespuesta;
import com.lacomarcasoft.modelo.Examen;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

@Service
public class ExpulsionServicio {

    private final ExpulsionRepositorio expulsiones;
    private final ExamenRepositorio examenes;
    private final UsuarioRepositorio usuarios;
    private final ConsultaExamenEstudianteRepositorio inscripciones;

    public ExpulsionServicio(
            ExpulsionRepositorio expulsiones,
            ExamenRepositorio examenes,
            UsuarioRepositorio usuarios,
            ConsultaExamenEstudianteRepositorio inscripciones) {
        this.expulsiones = expulsiones;
        this.examenes = examenes;
        this.usuarios = usuarios;
        this.inscripciones = inscripciones;
    }

    @Transactional
    public Expulsion registrar(
            RegistrarExpulsionSolicitud solicitud,
            Long idResponsable) {

        if (idResponsable == null || idResponsable <= 0) {
            throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED,
                "Debe iniciar sesion"
            );
        }

        if (solicitud == null
                || solicitud.idExamen() == null
                || solicitud.idExamen() <= 0
                || solicitud.idEstudiante() == null
                || solicitud.idEstudiante() <= 0
                || solicitud.fechaHoraExpulsion() == null
                || solicitud.motivo() == null
                || solicitud.motivo().isBlank()
                || solicitud.motivo().length() > 200) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Datos de expulsion invalidos"
            );
        }

        Long idExamen = solicitud.idExamen();
        Long idEstudiante = solicitud.idEstudiante();

        if (!examenes.existsById(idExamen)) {
            throw new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                "Examen no encontrado"
            );
        }

        validarPropiedadDocente(idExamen, idResponsable);

        Examen examen = examenes.getReferenceById(idExamen);

        if (examen.getFechaExamen() == null
                || examen.getHoraInicio() == null
                || examen.getHoraFin() == null) {

            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "El examen no tiene un horario configurado"
            );
        }

        LocalDateTime inicioExamen = LocalDateTime.of(
                examen.getFechaExamen(),
                examen.getHoraInicio()
        );

        LocalDateTime finExamen = LocalDateTime.of(
                examen.getFechaExamen(),
                examen.getHoraFin()
        );

        LocalDateTime fechaHoraExpulsion =
                solicitud.fechaHoraExpulsion()
                        .atZoneSameInstant(
                                ZoneId.of("America/La_Paz")
                        )
                        .toLocalDateTime();

        if (!finExamen.isAfter(inicioExamen)
                || fechaHoraExpulsion.isBefore(inicioExamen)
                || fechaHoraExpulsion.isAfter(finExamen)) {

            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "La fecha y hora de expulsión deben estar dentro del horario del examen"
            );
        }

        if (!usuarios.existsById(idEstudiante)) {
            throw new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                "Estudiante no encontrado"
            );
        }

        if (!usuarios.existsById(idResponsable)) {
            throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED,
                "Responsable no encontrado"
            );
        }

        if (!inscripciones.existeInscripcion(idExamen, idEstudiante)) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "El estudiante no pertenece al examen seleccionado"
            );
        }

        if (expulsiones.existsByExamen_IdExamenAndEstudiante_IdUsuario(
                idExamen, idEstudiante)) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "El estudiante ya tiene una expulsion registrada para este examen"
            );
        }

        Expulsion expulsion = new Expulsion();

        expulsion.setExamen(examen);
        expulsion.setEstudiante(usuarios.getReferenceById(idEstudiante));
        expulsion.setResponsable(usuarios.getReferenceById(idResponsable));
        expulsion.setFechaHoraExpulsion(solicitud.fechaHoraExpulsion());
        expulsion.setMotivo(solicitud.motivo().trim());

        String observaciones = solicitud.observaciones();

        expulsion.setObservaciones(
            observaciones == null || observaciones.isBlank()
                ? null
                : observaciones.trim()
        );

        return expulsiones.save(expulsion);
    }


    @Transactional(readOnly = true)
    public List<HistorialExpulsionRespuesta> listarHistorial(Long idExamen) {

        if (idExamen == null || idExamen <= 0) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Identificador de examen invalido"
            );
        }

        if (!examenes.existsById(idExamen)) {
            throw new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                "Examen no encontrado"
            );
        }

        Authentication authentication =
            SecurityContextHolder.getContext().getAuthentication();
        if (esDocente(authentication)) {
            Long idDocente = obtenerIdAutenticado(authentication);
            validarPropiedadDocente(idExamen, idDocente);
        }

        return expulsiones
            .findByExamen_IdExamenOrderByFechaHoraExpulsionDesc(idExamen)
            .stream()
            .map(expulsion -> {
                var estudiante = expulsion.getEstudiante();

                String nombre = estudiante.getNombre() == null
                    ? ""
                    : estudiante.getNombre();

                String apellido = estudiante.getApellido() == null
                    ? ""
                    : estudiante.getApellido();

                String codigo = estudiante.getCodigoSis() == null
                    ? ""
                    : String.valueOf(estudiante.getCodigoSis());

                return new HistorialExpulsionRespuesta(
                    expulsion.getIdExpulsion(),
                    estudiante.getIdUsuario(),
                    (nombre + " " + apellido).trim(),
                    codigo,
                    expulsion.getResponsable().getIdUsuario(),
                    expulsion.getFechaHoraExpulsion(),
                    expulsion.getFechaHoraRegistro(),
                    expulsion.getMotivo(),
                    expulsion.getObservaciones()
                );
            })
            .toList();
    }

    private void validarPropiedadDocente(Long idExamen, Long idDocente) {
        Authentication authentication =
            SecurityContextHolder.getContext().getAuthentication();
        if (esDocente(authentication)
                && (idDocente == null
                    || !examenes.perteneceADocente(idExamen, idDocente))) {
            throw new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "Solo puede gestionar expulsiones de exámenes de sus materias"
            );
        }
    }

    private boolean esDocente(Authentication authentication) {
        return authentication != null
            && authentication.getAuthorities().stream()
                .anyMatch(authority ->
                    "ROLE_DOCENTE".equals(authority.getAuthority()));
    }

    private Long obtenerIdAutenticado(Authentication authentication) {
        return authentication.getDetails() instanceof Long id ? id : null;
    }
}
