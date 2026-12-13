package com.lacomarcasoft.service;

import com.lacomarcasoft.dto.request.ConfigurarExamenSolicitud;
import com.lacomarcasoft.dto.request.RegistrarExamenSolicitud;
import com.lacomarcasoft.dto.response.ExamenRespuesta;
import com.lacomarcasoft.dto.response.HorarioDisponibleRespuesta;
import com.lacomarcasoft.modelo.AsignaturaCarrera;
import com.lacomarcasoft.modelo.Carrera;
import com.lacomarcasoft.modelo.Examen;
import com.lacomarcasoft.modelo.Materia;
import com.lacomarcasoft.modelo.QrExamenEstudiante;
import com.lacomarcasoft.modelo.Usuario;
import com.lacomarcasoft.repository.AsignaturaCarreraRepositorio;
import com.lacomarcasoft.repository.CarreraRepositorio;
import com.lacomarcasoft.repository.ExamenRepositorio;
import com.lacomarcasoft.repository.MateriaRepositorio;
import com.lacomarcasoft.repository.UsuarioRepositorio;
import com.lacomarcasoft.service.evento.QrExamenEnvioSolicitadoEvento;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.util.ArrayList;

@Service
public class ExamenServicio {

    private static final List<String> TIPOS = List.of(
            "PRIMER_PARCIAL",
            "SEGUNDO_PARCIAL",
            "FINAL",
            "PRACTICO",
            "ESTANCIA"
    );

    private static final List<String> ESTADOS = List.of(
            "ACTIVO",
            "PROGRAMADO",
            "EN_PREPARACION",
            "INACTIVO"
    );

    private static final List<String> TIPOS_PARCIAL = List.of(
            "PRIMER_PARCIAL",
            "SEGUNDO_PARCIAL"
    );

    private static final String PLAN_SEMESTRAL = "SEMESTRAL";
    private static final String PLAN_ANUAL = "ANUAL";

    private final ExamenRepositorio examenRepositorio;
    private final MateriaRepositorio materiaRepositorio;
    private final UsuarioRepositorio usuarioRepositorio;
    private final AsignaturaCarreraRepositorio asignaturaCarreraRepositorio;
    private final CarreraRepositorio carreraRepositorio;
    private final QrExamenServicio qrExamenServicio;
    private final ApplicationEventPublisher eventPublisher;
    @PersistenceContext
        private EntityManager entityManager;

    public ExamenServicio(
            ExamenRepositorio examenRepositorio,
            MateriaRepositorio materiaRepositorio,
            UsuarioRepositorio usuarioRepositorio,
            AsignaturaCarreraRepositorio asignaturaCarreraRepositorio,
            CarreraRepositorio carreraRepositorio,
            QrExamenServicio qrExamenServicio,
            ApplicationEventPublisher eventPublisher
    ) {
            this.examenRepositorio = examenRepositorio;
            this.materiaRepositorio = materiaRepositorio;
            this.usuarioRepositorio = usuarioRepositorio;
            this.asignaturaCarreraRepositorio = asignaturaCarreraRepositorio;
            this.carreraRepositorio = carreraRepositorio;
        this.qrExamenServicio = qrExamenServicio;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public ExamenRespuesta registrar(
            RegistrarExamenSolicitud solicitud
    ) {

        return registrar(solicitud, null);
    }

    @Transactional
    public ExamenRespuesta registrar(
            RegistrarExamenSolicitud solicitud,
            Long idDocente
    ) {

        String codigo = validar(solicitud);

        if (examenRepositorio.existeCodigo(codigo)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Ya existe un examen con el código " + codigo
            );
        }

        Materia materia = obtenerMateria(solicitud.idMateria());

        validarPropiedadMateria(materia, idDocente);

        validarCupoParcial(materia, solicitud, null);

        validarHorarioSemestre(
                solicitud.fechaExamen(),
                solicitud.horaInicio(),
                solicitud.horaFin(),
                materia.getAsignatura().getSemestre(),
                null
        );

        Examen examen = new Examen();

        aplicar(examen, solicitud, codigo, materia);

        examen.setAuxiliares(obtenerAuxiliares(solicitud.idsAuxiliares()));

        Examen guardado = examenRepositorio.save(examen);

        qrExamenServicio.generarFaltantesParaExamen(guardado);

        eventPublisher.publishEvent(
                new QrExamenEnvioSolicitadoEvento(
                        guardado.getIdExamen()
                )
        );

        return convertir(guardado);
    }

    private com.lacomarcasoft.dto.response.AuxiliarExamenRespuesta convertirAuxiliar(
            Usuario usuario
    ) {
        String nombreCompleto = (
                usuario.getNombre() + " " + usuario.getApellido()
        ).trim();
        String fotoPerfil = usuario.getFotoPerfil();
        return new com.lacomarcasoft.dto.response.AuxiliarExamenRespuesta(
                usuario.getIdUsuario(),
                nombreCompleto,
                usuario.getCodigoSis(),
                fotoPerfil != null && !fotoPerfil.isBlank()
        );
    }

    private Set<Usuario> obtenerAuxiliares(List<Long> ids) {

        java.util.Set<Usuario> resultado =
                new java.util.LinkedHashSet<>();

        if (ids == null || ids.isEmpty()) {
            return resultado;
        }

        for (Long id : ids) {
            if (id == null) {
                continue;
            }
            Usuario usuario = usuarioRepositorio
                    .findById(id)
                    .orElseThrow(() ->
                            new ResponseStatusException(
                                    HttpStatus.BAD_REQUEST,
                                    "El estudiante seleccionado no existe"
                            )
                    );

            if (!Boolean.TRUE.equals(usuario.getActivo())) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "El estudiante seleccionado no está activo"
                );
            }

            if (usuario.getRol() == null
                    || !"ESTUDIANTE".equalsIgnoreCase(
                            usuario.getRol().getNombreRol())) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Solo se pueden asignar estudiantes como auxiliares"
                );
            }

            resultado.add(usuario);
        }

        return resultado;
    }

    @Transactional
    public ExamenRespuesta actualizar(
            Long id,
            RegistrarExamenSolicitud solicitud
    ) {

        return actualizar(id, solicitud, null);
    }

    @Transactional
    public ExamenRespuesta actualizar(
            Long id,
            RegistrarExamenSolicitud solicitud,
            Long idDocente
    ) {

        Examen examen = examenRepositorio
                .obtenerDetalle(id)
                .orElseThrow(() ->
                        new ResponseStatusException(
                                HttpStatus.NOT_FOUND,
                                "Examen no encontrado"
                        )
                );

        String codigo = validar(solicitud);

        if (examen.getMateria() == null ||
                !solicitud.idMateria().equals(
                        examen.getMateria().getIdMateria()
                )) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "No se puede cambiar la asignatura de un examen existente"
            );
        }

        if (examenRepositorio.existeCodigoExcepto(codigo, id)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Ya existe un examen con el código " + codigo
            );
        }

        Materia materia = obtenerMateria(solicitud.idMateria());

        validarPropiedadMateria(materia, idDocente);

        validarCupoParcial(materia, solicitud, id);

        LocalDate fechaAnterior = examen.getFechaExamen();
        LocalTime inicioAnterior = examen.getHoraInicio();
        LocalTime finAnterior = examen.getHoraFin();

        boolean horarioModificado =
                !Objects.equals(fechaAnterior, solicitud.fechaExamen())
                        || !Objects.equals(inicioAnterior, solicitud.horaInicio())
                        || !Objects.equals(finAnterior, solicitud.horaFin());

        if (horarioModificado) {
                validarHorarioSemestre(
                        solicitud.fechaExamen(),
                        solicitud.horaInicio(),
                        solicitud.horaFin(),
                        materia.getAsignatura().getSemestre(),
                        id
                );
        }

        aplicar(examen, solicitud, codigo, materia);

        if (examen.getAuxiliares() == null) {
            examen.setAuxiliares(new java.util.LinkedHashSet<>());
        }
        examen.getAuxiliares().clear();
        examen.getAuxiliares().addAll(
                obtenerAuxiliares(solicitud.idsAuxiliares())
        );

        Examen guardado = examenRepositorio.save(examen);

        List<QrExamenEstudiante> nuevos =
                qrExamenServicio.generarFaltantesParaExamen(guardado);

        boolean programacionCambiada =
                !Objects.equals(fechaAnterior, guardado.getFechaExamen())
                        || !Objects.equals(
                                inicioAnterior,
                                guardado.getHoraInicio()
                        )
                        || !Objects.equals(
                                finAnterior,
                                guardado.getHoraFin()
                        );

        if (programacionCambiada) {
            qrExamenServicio.marcarPendientesParaReenvio(id);
        }

        if (programacionCambiada || !nuevos.isEmpty()) {
            eventPublisher.publishEvent(
                    new QrExamenEnvioSolicitadoEvento(id)
            );
        }

        return convertir(guardado);
}



@Transactional
public ExamenRespuesta configurar(
        Long id,
        ConfigurarExamenSolicitud solicitud
) {

        if (solicitud == null ||
                solicitud.fechaExamen() == null ||
                solicitud.horaInicio() == null ||
                solicitud.duracionMinutos() == null) {
        throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "La fecha, hora y duración son obligatorias"
        );
        }

        if (solicitud.duracionMinutos() <= 0 ||
                solicitud.duracionMinutos() >= 1440) {
        throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "La duración debe ser mayor a cero y menor a 1440 minutos"
        );
        }

        LocalTime horaFin = solicitud.horaInicio()
                .plusMinutes(solicitud.duracionMinutos());

        validarProgramacion(
                solicitud.fechaExamen(),
                solicitud.horaInicio(),
                horaFin
        );

        Examen examen = examenRepositorio
                .obtenerDetalle(id)
                .orElseThrow(() ->
                        new ResponseStatusException(
                                HttpStatus.NOT_FOUND,
                                "Examen no encontrado"
                        )
                );

        LocalDate fechaAnterior = examen.getFechaExamen();
        LocalTime inicioAnterior = examen.getHoraInicio();
        LocalTime finAnterior = examen.getHoraFin();

        boolean horarioModificado =
                !Objects.equals(fechaAnterior, solicitud.fechaExamen())
                        || !Objects.equals(inicioAnterior, solicitud.horaInicio())
                        || !Objects.equals(finAnterior, horaFin);

        if (horarioModificado) {
                validarHorarioSemestre(
                        solicitud.fechaExamen(),
                        solicitud.horaInicio(),
                        horaFin,
                        examen.getMateria().getAsignatura().getSemestre(),
                        id
                );
        }

        examen.setFechaExamen(solicitud.fechaExamen());
        examen.setHoraInicio(solicitud.horaInicio());
        examen.setHoraFin(horaFin);

        Examen guardado = examenRepositorio.save(examen);

        List<QrExamenEstudiante> nuevos =
                qrExamenServicio.generarFaltantesParaExamen(guardado);

        boolean programacionCambiada =
                !Objects.equals(fechaAnterior, guardado.getFechaExamen())
                        || !Objects.equals(
                                inicioAnterior,
                                guardado.getHoraInicio()
                        )
                        || !Objects.equals(
                                finAnterior,
                                guardado.getHoraFin()
                        );

        if (programacionCambiada) {
            qrExamenServicio.marcarPendientesParaReenvio(id);
        }

        if (programacionCambiada || !nuevos.isEmpty()) {
            eventPublisher.publishEvent(
                    new QrExamenEnvioSolicitadoEvento(id)
            );
        }

        return convertir(guardado);
}

    @Transactional(readOnly = true)
    public List<ExamenRespuesta> listar(String buscar) {

        return listar(buscar, null);
    }

    @Transactional(readOnly = true)
    public List<ExamenRespuesta> listar(String buscar, Long idDocente) {

        List<Examen> examenes;

        if (idDocente != null) {
            examenes = buscar == null || buscar.isBlank()
                    ? examenRepositorio.listarPorDocente(idDocente)
                    : examenRepositorio.buscarPorDocente(idDocente, buscar.trim());
        } else if (buscar == null || buscar.isBlank()) {
            examenes = examenRepositorio.listarTodos();
        } else {
            examenes = examenRepositorio.buscar(buscar.trim());
        }

        return examenes.stream()
                .map(this::convertir)
                .toList();
    }

    @Transactional(readOnly = true)
    public ExamenRespuesta obtenerPorId(Long id) {

        Examen examen = examenRepositorio
                .obtenerDetalle(id)
                .orElseThrow(() ->
                        new ResponseStatusException(
                                HttpStatus.NOT_FOUND,
                                "Examen no encontrado"
                        )
                );

        return convertir(examen);
    }

    private String validar(RegistrarExamenSolicitud solicitud) {

        if (solicitud == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Los datos del examen son obligatorios"
            );
        }

        String codigo = limpiar(solicitud.codigoExamen());
        String nombre = limpiar(solicitud.nombreExamen());
        String gestion = limpiar(solicitud.gestion());
        String tipo = limpiar(solicitud.tipoEvaluacion())
                .toUpperCase(Locale.ROOT);
        String estado = limpiar(solicitud.estado())
                .toUpperCase(Locale.ROOT);

        if (codigo.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "El código es obligatorio"
            );
        }

        if (codigo.length() > 30 ||
                !codigo.matches("[A-Za-z0-9_-]+")) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "El código contiene caracteres no permitidos o supera 30 caracteres"
            );
        }

        if (nombre.length() < 3 || nombre.length() > 120) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "El nombre debe tener entre 3 y 120 caracteres"
            );
        }

        if (solicitud.idMateria() == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "La asignatura es obligatoria"
            );
        }

        if (!TIPOS.contains(tipo)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "El tipo de examen no es válido"
            );
        }

        if (gestion.isBlank() || gestion.length() > 20) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "La gestión es obligatoria y no puede superar 20 caracteres"
            );
        }

        if (!gestion.matches("\\d{1,2}/\\d{4}")) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "La gestión debe tener el formato periodo/año"
            );
        }

        String[] partesGestion = gestion.split("/");
        int p = Integer.parseInt(partesGestion[0]);
        int anioGestion = Integer.parseInt(partesGestion[1]);

        int anioActual = LocalDate.now(
                ZoneId.of("America/La_Paz")
        ).getYear();

        if (anioGestion != anioActual) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "La gestión debe pertenecer al año actual: " + anioActual
            );
        }

        if (p < 1 || p > 4) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "La gestión debe tener periodo entre 1 y 4"
            );
        }

        if (!ESTADOS.contains(estado)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "El estado del examen no es válido"
            );
        }

        String descripcion = limpiar(solicitud.descripcion());

        if (descripcion.length() > 500) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "La descripción no puede superar 500 caracteres"
            );
        }

        validarProgramacion(
                solicitud.fechaExamen(),
                solicitud.horaInicio(),
                solicitud.horaFin()
        );

        return codigo;
    }
    
    @Transactional(readOnly = true)
        public List<HorarioDisponibleRespuesta> obtenerHorariosDisponibles(
                LocalDate fecha,
                Long idMateria,
                Long idExamen,
                Long idDocente
        ) {
        if (fecha == null) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Debe seleccionar una fecha"
                );
        }

        if (idMateria == null) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Debe seleccionar una asignatura"
                );
        }

        Materia materia = obtenerMateria(idMateria);
        validarPropiedadMateria(materia, idDocente);

        if (idExamen != null) {
                Examen examenActual = examenRepositorio.obtenerDetalle(idExamen)
                        .orElseThrow(() -> new ResponseStatusException(
                                HttpStatus.NOT_FOUND,
                                "Examen no encontrado"
                        ));

                if (!idMateria.equals(examenActual.getMateria().getIdMateria())) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "El examen no pertenece a la asignatura seleccionada"
                );
                }
        }

        LocalDateTime ahora = LocalDateTime.now(
                ZoneId.of("America/La_Paz")
        );

        if (fecha.isBefore(ahora.toLocalDate())) {
                return List.of();
        }

        Short semestre = materia.getAsignatura().getSemestre();

        List<Examen> examenesExistentes =
                examenRepositorio.listarHorariosPorFechaYSemestre(
                        fecha,
                        semestre,
                        idExamen
                );

        return obtenerIniciosHorarios().stream()
                .filter(inicio ->
                        !fecha.isEqual(ahora.toLocalDate())
                                || inicio.isAfter(ahora.toLocalTime())
                )
                .filter(inicio -> {
                        LocalTime fin = inicio.plusMinutes(90);

                        return examenesExistentes.stream().noneMatch(examen ->
                                examen.getHoraInicio().isBefore(fin)
                                        && examen.getHoraFin().isAfter(inicio)
                        );
                })
                .map(inicio -> new HorarioDisponibleRespuesta(
                        inicio,
                        inicio.plusMinutes(90)
                ))
                .toList();
        }

    private List<LocalTime> obtenerIniciosHorarios() {
        List<LocalTime> horarios = new ArrayList<>();
        LocalTime inicio = LocalTime.of(6, 45);

        for (int i = 0; i < 10; i++) {
                horarios.add(inicio.plusMinutes(i * 90L));
        }

        return horarios;
        }

        private void bloquearFecha(LocalDate fecha) {
        entityManager.createNativeQuery(
                "SELECT pg_advisory_xact_lock(724310, :dia)"
        )
        .setParameter("dia", Math.toIntExact(fecha.toEpochDay()))
        .getSingleResult();
        }

        private void validarHorarioSemestre(
                LocalDate fecha,
                LocalTime inicio,
                LocalTime fin,
                Short semestre,
                Long idExamen
        ) {
                if (!obtenerIniciosHorarios().contains(inicio)
                        || !inicio.plusMinutes(90).equals(fin)) {
                        throw new ResponseStatusException(
                                HttpStatus.BAD_REQUEST,
                                "Debe seleccionar un bloque horario válido de 90 minutos"
                        );
                }

                bloquearFecha(fecha);

                List<Examen> existentes =
                        examenRepositorio.listarHorariosPorFechaYSemestre(
                                fecha,
                                semestre,
                                idExamen
                        );

                boolean ocupado = existentes.stream().anyMatch(examen ->
                        examen.getHoraInicio().isBefore(fin)
                                && examen.getHoraFin().isAfter(inicio)
                );

                if (ocupado) {
                        throw new ResponseStatusException(
                                HttpStatus.CONFLICT,
                                "El horario seleccionado ya está ocupado por otra materia del mismo semestre"
                        );
                }
        }

    private void validarProgramacion(
            LocalDate fechaExamen,
            LocalTime horaInicio,
            LocalTime horaFin
    ) {

        if (fechaExamen == null ||
                horaInicio == null ||
                horaFin == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "La fecha y hora del examen son obligatorias"
            );
        }

        LocalDateTime ahora = LocalDateTime.now(
                ZoneId.of("America/La_Paz")
        );

        if (fechaExamen.isBefore(ahora.toLocalDate())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "La fecha del examen no puede ser anterior a la fecha actual"
            );
        }

        if (fechaExamen.isEqual(ahora.toLocalDate()) &&
                !horaInicio.isAfter(ahora.toLocalTime())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "La hora de inicio debe ser posterior a la hora actual"
            );
        }

        if (!horaFin.isAfter(horaInicio)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "El examen debe finalizar el mismo día"
            );
        }
    }

    private void aplicar(
            Examen examen,
            RegistrarExamenSolicitud solicitud,
            String codigo,
            Materia materia
    ) {

        String descripcion = limpiar(solicitud.descripcion());

        examen.setCodigo(codigo);

        examen.setMateria(materia);

        examen.setNombreExamen(limpiar(solicitud.nombreExamen()));

        examen.setTipoEvaluacion(
                limpiar(solicitud.tipoEvaluacion()).toUpperCase(Locale.ROOT)
        );

        examen.setGestion(limpiar(solicitud.gestion()));

        examen.setEstado(
                limpiar(solicitud.estado()).toUpperCase(Locale.ROOT)
        );

        examen.setDescripcion(descripcion.isBlank() ? null : descripcion);

        examen.setFechaExamen(solicitud.fechaExamen());
        examen.setHoraInicio(solicitud.horaInicio());
        examen.setHoraFin(solicitud.horaFin());
    }


private ExamenRespuesta convertir(Examen examen) {

        Materia materia = examen.getMateria();

        Long idMateria = materia == null
                ? null : materia.getIdMateria();

        String nombreAsignatura =
                (materia != null && materia.getAsignatura() != null)
                        ? materia.getAsignatura().getNombreAsignatura()
                        : null;

        Long idAsignatura =
                (materia != null && materia.getAsignatura() != null)
                        ? materia.getAsignatura().getIdAsignatura()
                        : null;

        String grupo = materia == null ? null : materia.getGrupo();

        Integer duracionMinutos = null;

        if (examen.getHoraInicio() != null &&
                examen.getHoraFin() != null) {

        duracionMinutos = Math.toIntExact(
                Duration.between(
                        examen.getHoraInicio(),
                        examen.getHoraFin()
                ).toMinutes()
        );
        }

        return new ExamenRespuesta(
                examen.getIdExamen(),
                examen.getCodigo(),
                examen.getNombreExamen(),
                idMateria,
                examen.getMateria() == null || examen.getMateria().getDocente() == null
                    ? null : examen.getMateria().getDocente().getIdUsuario(),
                nombreAsignatura,
                idAsignatura,
                grupo,
                examen.getTipoEvaluacion(),
                examen.getGestion(),
                examen.getEstado(),
                examen.getDescripcion(),
                examen.getFechaExamen(),
                examen.getHoraInicio(),
                examen.getHoraFin(),
                duracionMinutos,
                examen.getAula(),
                examen.getAuxiliares().stream()
                        .map(this::convertirAuxiliar)
                        .toList()
        );
}

    @Transactional(readOnly = true)
    public String obtenerPlanEstudiosPorMateria(Long idMateria) {

        return obtenerPlanEstudios(obtenerMateria(idMateria));
    }

    private Materia obtenerMateria(Long idMateria) {

        return materiaRepositorio
                .findById(idMateria)
                .orElseThrow(() ->
                        new ResponseStatusException(
                                HttpStatus.BAD_REQUEST,
                                "La asignatura seleccionada no existe"
                        )
                );
    }

    private void validarPropiedadMateria(
            Materia materia,
            Long idDocente
    ) {

        if (idDocente == null) {
            return;
        }

        if (materia.getDocente() == null
                || !idDocente.equals(
                        materia.getDocente().getIdUsuario())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "No puede gestionar exámenes de una asignatura "
                            + "que no le pertenece"
            );
        }
    }

    private void validarCupoParcial(
            Materia materia,
            RegistrarExamenSolicitud solicitud,
            Long idExamen
    ) {

        String tipo = limpiar(solicitud.tipoEvaluacion())
                .toUpperCase(Locale.ROOT);

        if (!TIPOS_PARCIAL.contains(tipo)) {
            return;
        }

        String gestion = limpiar(solicitud.gestion());
        String nombreTipo = nombreTipo(tipo);
        String plan = obtenerPlanEstudios(materia);
        int p = Integer.parseInt(gestion.split("/")[0]);

        if (PLAN_ANUAL.equals(plan)) {
            if (p < 1 || p > 3) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Para plan anual la gestión debe ser 1, 2 o 3"
                );
            }
            String anio = gestion.substring(gestion.indexOf('/') + 1);

            if (examenRepositorio.existeParcialEnAnio(
                    materia.getIdMateria(),
                    tipo,
                    anio,
                    idExamen
            )) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Ya existe un examen de tipo " + nombreTipo
                                + " para esta asignatura en la gestión anual "
                                + anio
                );
            }
            return;
        } else {
            if (p < 1 || p > 4) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Para plan semestral la gestión debe ser 1, 2, 3 o 4"
                );
            }
            if (examenRepositorio.existeParcialEnGestion(
                    materia.getIdMateria(),
                    tipo,
                    gestion,
                    idExamen
            )) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Ya existe un examen de tipo " + nombreTipo
                                + " para esta asignatura en el periodo "
                                + gestion
                );
            }
        }
    }

    private String obtenerPlanEstudios(Materia materia) {

        List<String> nombresCarreras = asignaturaCarreraRepositorio
                .findByIdAsignatura(
                        materia.getAsignatura().getIdAsignatura()
                )
                .stream()
                .map(AsignaturaCarrera::getCarrera)
                .toList();

        if (nombresCarreras.isEmpty()) {
            return PLAN_SEMESTRAL;
        }

        for (Carrera carrera
                : carreraRepositorio.findByNombreIn(nombresCarreras)) {
            if (PLAN_ANUAL.equals(
                    carrera.getFacultad().getPlanDeEstudios()
            )) {
                return PLAN_ANUAL;
            }
        }

        return PLAN_SEMESTRAL;
    }

    private String nombreTipo(String tipo) {
        return switch (tipo) {
            case "PRIMER_PARCIAL" -> "Primer parcial";
            case "SEGUNDO_PARCIAL" -> "Segundo parcial";
            default -> tipo;
        };
    }

    private String limpiar(String valor) {
        return valor == null ? "" : valor.trim();
    }
}
