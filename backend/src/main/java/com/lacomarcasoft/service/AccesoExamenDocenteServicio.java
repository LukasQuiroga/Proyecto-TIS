package com.lacomarcasoft.service;

import com.lacomarcasoft.modelo.Examen;
import com.lacomarcasoft.modelo.Usuario;
import com.lacomarcasoft.repository.ExamenRepositorio;
import com.lacomarcasoft.repository.UsuarioRepositorio;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.time.ZoneId;

@Service
public class AccesoExamenDocenteServicio {

    private static final ZoneId ZONA_BOLIVIA =
            ZoneId.of("America/La_Paz");

    private static final long MINUTOS_ANTES = 20;

    private final ExamenRepositorio examenes;
    private final UsuarioRepositorio usuarios;

    public AccesoExamenDocenteServicio(
            ExamenRepositorio examenes,
            UsuarioRepositorio usuarios) {
        this.examenes = examenes;
        this.usuarios = usuarios;
    }

    private Authentication autenticacion() {
        Authentication auth = SecurityContextHolder
                .getContext()
                .getAuthentication();

        if (auth == null
                || !auth.isAuthenticated()
                || !(auth.getDetails() instanceof Long)) {
            throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED,
                "Inicie sesion"
            );
        }

        return auth;
    }

    public Long obtenerAutenticado() {
        Authentication auth = autenticacion();
        return (Long) auth.getDetails();
    }

    public boolean esDocenteAutenticado() {
        return autenticacion().getAuthorities().stream()
            .anyMatch(a -> "ROLE_DOCENTE".equals(a.getAuthority()));
    }

    public Long obtenerResponsableControlIngreso() {
        Authentication auth = autenticacion();

        boolean tienePermiso = auth.getAuthorities().stream()
            .anyMatch(a ->
                "CONTROL_INGRESO".equals(a.getAuthority())
                || "CONTROL_INGRESO_AUXILIAR".equals(a.getAuthority())
            );

        if (!tienePermiso) {
            throw new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "No tiene permisos para controlar el ingreso"
            );
        }

        return (Long) auth.getDetails();
    }

    public Long obtenerDocenteAutenticado() {
        Authentication auth = autenticacion();

        boolean esDocente = auth.getAuthorities().stream()
            .anyMatch(a -> "ROLE_DOCENTE".equals(a.getAuthority()));

        boolean tienePermiso = auth.getAuthorities().stream()
            .anyMatch(a -> "CONTROL_INGRESO".equals(a.getAuthority()));

        if (!esDocente || !tienePermiso) {
            throw new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "No tiene permisos para controlar el ingreso"
            );
        }

        return (Long) auth.getDetails();
    }

    public Examen autorizado(Long examenId, Long responsableId) {
        if (responsableId == null) {
            throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED,
                "Inicie sesion"
            );
        }

        if (examenId == null || examenId <= 0) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Identificador de examen invalido"
            );
        }

        Usuario usuario = usuarios.findById(responsableId)
            .orElseThrow(() -> new ResponseStatusException(
                HttpStatus.UNAUTHORIZED,
                "Usuario no encontrado"
            ));

        if (!Boolean.TRUE.equals(usuario.getActivo())
                || usuario.getRol() == null
                || !"DOCENTE".equalsIgnoreCase(
                    usuario.getRol().getNombreRol())) {
            throw new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "Solo los docentes activos pueden acceder a sus examenes"
            );
        }

        Examen examen = examenes.findById(examenId)
            .orElseThrow(() -> new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                "Examen no encontrado"
            ));

        if (examen.getMateria() == null
                || examen.getMateria().getDocente() == null
                || !responsableId.equals(
                    examen.getMateria().getDocente().getIdUsuario())) {
            throw new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "No eres el docente encargado de esta materia y grupo"
            );
        }

        return examen;
    }

    public Examen verificarExamenActual(Long examenId) {
        return verificarAccesoControlIngreso(examenId);
    }

    public Examen verificarAccesoControlIngreso(Long examenId) {
        Long idUsuario = obtenerResponsableControlIngreso();

        if (examenId == null || examenId <= 0) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Identificador de examen invalido"
            );
        }

        Examen examen = examenes.findById(examenId)
            .orElseThrow(() -> new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                "Examen no encontrado"
            ));

        if (esDocentePropietario(examen, idUsuario)) {
            return examen;
        }

        if (examenes.esAuxiliarDeExamen(examenId, idUsuario)) {
            if (ventanaHabilitada(examen)) {
                return examen;
            }

            throw new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "El control de ingreso de este examen solo esta habilitado "
                    + "desde 20 minutos antes del inicio y hasta su finalizacion"
            );
        }

        throw new ResponseStatusException(
            HttpStatus.FORBIDDEN,
            "No eres el docente encargado de esta materia y grupo "
                + "ni personal de ingreso asignado a este examen"
        );
    }

    public void verificarResponsableControlIngreso(
            Long examenId,
            Long responsableId) {

        Long idUsuario = obtenerResponsableControlIngreso();

        if (responsableId == null || !idUsuario.equals(responsableId)) {
            throw new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "El responsable no coincide con el usuario autenticado"
            );
        }

        verificarAccesoControlIngreso(examenId);
    }

    private boolean esDocentePropietario(
            Examen examen,
            Long idUsuario) {

        Authentication auth = autenticacion();

        boolean esDocente = auth.getAuthorities().stream()
            .anyMatch(a -> "ROLE_DOCENTE".equals(a.getAuthority()));

        return esDocente
            && examen.getMateria() != null
            && examen.getMateria().getDocente() != null
            && idUsuario.equals(
                examen.getMateria().getDocente().getIdUsuario()
            );
    }

    private boolean ventanaHabilitada(Examen examen) {
        if (examen.getFechaExamen() == null
                || examen.getHoraInicio() == null
                || examen.getHoraFin() == null) {
            return true;
        }

        LocalDateTime ahora = LocalDateTime.now(ZONA_BOLIVIA);

        LocalDateTime inicio = examen.getFechaExamen()
            .atTime(examen.getHoraInicio())
            .minusMinutes(MINUTOS_ANTES);

        LocalDateTime fin = examen.getFechaExamen()
            .atTime(examen.getHoraFin());

        if (fin.isBefore(inicio)) {
            fin = fin.plusDays(1);
        }

        return !ahora.isBefore(inicio) && !ahora.isAfter(fin);
    }
}
