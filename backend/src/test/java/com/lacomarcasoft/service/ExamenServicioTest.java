
package com.lacomarcasoft.service;

import com.lacomarcasoft.dto.request.ConfigurarExamenSolicitud;
import com.lacomarcasoft.dto.request.RegistrarExamenSolicitud;
import com.lacomarcasoft.dto.response.ExamenRespuesta;
import com.lacomarcasoft.modelo.Asignatura;
import com.lacomarcasoft.modelo.Examen;
import com.lacomarcasoft.modelo.Materia;
import com.lacomarcasoft.modelo.Usuario;
import com.lacomarcasoft.repository.AsignaturaCarreraRepositorio;
import com.lacomarcasoft.repository.CarreraRepositorio;
import com.lacomarcasoft.repository.ExamenRepositorio;
import com.lacomarcasoft.repository.MateriaRepositorio;
import com.lacomarcasoft.repository.UsuarioRepositorio;
import com.lacomarcasoft.service.evento.QrExamenEnvioSolicitadoEvento;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import org.springframework.context.ApplicationEventPublisher;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.ArgumentMatchers.nullable;
import static org.mockito.Mockito.*;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import org.springframework.test.util.ReflectionTestUtils;

class ExamenServicioTest {

    private static final ZoneId ZONA_BOLIVIA =
            ZoneId.of("America/La_Paz");

    private ExamenRepositorio examenRepositorio;
    private MateriaRepositorio materiaRepositorio;
    private UsuarioRepositorio usuarioRepositorio;
    private QrExamenServicio qrExamenServicio;
    private ApplicationEventPublisher eventPublisher;
    private ExamenServicio examenServicio;

    @BeforeEach
    void preparar() {
        examenRepositorio = mock(ExamenRepositorio.class);

        materiaRepositorio = mock(MateriaRepositorio.class);
        usuarioRepositorio = mock(UsuarioRepositorio.class);

        Usuario estudianteAuxiliar = new Usuario();
        estudianteAuxiliar.setIdUsuario(1L);
        estudianteAuxiliar.setActivo(true);
        com.lacomarcasoft.modelo.Rol rolEstudiante = new com.lacomarcasoft.modelo.Rol();
        rolEstudiante.setNombreRol("ESTUDIANTE");
        estudianteAuxiliar.setRol(rolEstudiante);

        when(usuarioRepositorio.findById(anyLong()))
                .thenReturn(Optional.of(estudianteAuxiliar));
        qrExamenServicio = mock(QrExamenServicio.class);
        eventPublisher = mock(ApplicationEventPublisher.class);

        when(qrExamenServicio.generarFaltantesParaExamen(any()))
                .thenReturn(List.of());

        AsignaturaCarreraRepositorio asignaturaCarreraRepositorio =
                mock(AsignaturaCarreraRepositorio.class);
        CarreraRepositorio carreraRepositorio =
                mock(CarreraRepositorio.class);

        examenServicio = new ExamenServicio(
                examenRepositorio,
                materiaRepositorio,
                usuarioRepositorio,
                asignaturaCarreraRepositorio,
                carreraRepositorio,
                qrExamenServicio,
                eventPublisher
        );
        EntityManager entityManager = mock(EntityManager.class);
        Query query = mock(Query.class);

        when(entityManager.createNativeQuery(anyString()))
                .thenReturn(query);

        when(query.setParameter(eq("dia"), anyInt()))
                .thenReturn(query);

        when(query.getSingleResult())
                .thenReturn(1);

        ReflectionTestUtils.setField(
                examenServicio,
                "entityManager",
                entityManager
        );

        when(examenRepositorio.listarHorariosPorFechaYSemestre(
                any(LocalDate.class),
                any(Short.class),
                nullable(Long.class)
        )).thenReturn(List.of());
    }

    @Test
    void debeConfigurarExamenCorrectamente() {

        LocalDate fecha = LocalDate.now(ZONA_BOLIVIA)
                .plusDays(1);

        Examen examen = new Examen();
        examen.setIdExamen(10L);
        examen.setMateria(materiaConSemestre(1L, (short) 1));

        when(examenRepositorio.obtenerDetalle(10L))
                .thenReturn(Optional.of(examen));

        when(examenRepositorio.save(examen))
                .thenReturn(examen);

        ConfigurarExamenSolicitud solicitud =
                new ConfigurarExamenSolicitud(
                        fecha,
                        LocalTime.of(6, 45),
                        90
                );

        ExamenRespuesta respuesta =
                examenServicio.configurar(10L, solicitud);

        assertEquals(10L, respuesta.idExamen());
        assertEquals(fecha, respuesta.fechaExamen());
        assertEquals(
                LocalTime.of(6, 45),
                respuesta.horaInicio()
        );

        assertEquals(
                LocalTime.of(8, 15),
                respuesta.horaFin()
        );

        assertEquals(
                90,
                respuesta.duracionMinutos()
        );

        verify(examenRepositorio).save(examen);
}

    @Test
    void debeRechazarFechaPasada() {

        ConfigurarExamenSolicitud solicitud =
                new ConfigurarExamenSolicitud(
                        LocalDate.now(ZONA_BOLIVIA)
                                .minusDays(1),
                        LocalTime.of(8, 0),
                        120
                );

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> examenServicio.configurar(1L, solicitud)
        );

        assertEquals(
                HttpStatus.BAD_REQUEST,
                error.getStatusCode()
        );

        verifyNoInteractions(examenRepositorio);
    }

    @Test
    void debeRechazarHoraPasadaDelDiaActual() {

        ConfigurarExamenSolicitud solicitud =
                new ConfigurarExamenSolicitud(
                        LocalDate.now(ZONA_BOLIVIA),
                        LocalTime.MIDNIGHT,
                        120
                );

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> examenServicio.configurar(1L, solicitud)
        );

        assertEquals(
                HttpStatus.BAD_REQUEST,
                error.getStatusCode()
        );

        verifyNoInteractions(examenRepositorio);
    }

    @Test
    void debeRechazarDuracionInvalida() {

        LocalDate fecha = LocalDate.now(ZONA_BOLIVIA)
                .plusDays(1);

        ConfigurarExamenSolicitud duracionCero =
                new ConfigurarExamenSolicitud(
                        fecha,
                        LocalTime.of(8, 0),
                        0
                );

        ConfigurarExamenSolicitud duracionExcesiva =
                new ConfigurarExamenSolicitud(
                        fecha,
                        LocalTime.of(8, 0),
                        1440
                );

        ResponseStatusException errorCero = assertThrows(
                ResponseStatusException.class,
                () -> examenServicio.configurar(
                        1L, duracionCero
                )
        );

        ResponseStatusException errorExcesivo = assertThrows(
                ResponseStatusException.class,
                () -> examenServicio.configurar(
                        1L, duracionExcesiva
                )
        );

        assertEquals(
                HttpStatus.BAD_REQUEST,
                errorCero.getStatusCode()
        );

        assertEquals(
                HttpStatus.BAD_REQUEST,
                errorExcesivo.getStatusCode()
        );

        verifyNoInteractions(examenRepositorio);
    }

    @Test
    void debeRechazarCamposObligatoriosVacios() {

        LocalDate fecha = LocalDate.now(ZONA_BOLIVIA)
                .plusDays(1);

        ConfigurarExamenSolicitud sinFecha =
                new ConfigurarExamenSolicitud(
                        null,
                        LocalTime.of(8, 0),
                        120
                );

        ConfigurarExamenSolicitud sinHora =
                new ConfigurarExamenSolicitud(
                        fecha,
                        null,
                        120
                );

        ConfigurarExamenSolicitud sinDuracion =
                new ConfigurarExamenSolicitud(
                        fecha,
                        LocalTime.of(8, 0),
                        null
                );

        for (ConfigurarExamenSolicitud solicitud :
                new ConfigurarExamenSolicitud[]{
                        sinFecha, sinHora, sinDuracion
                }) {

            ResponseStatusException error = assertThrows(
                    ResponseStatusException.class,
                    () -> examenServicio.configurar(
                            1L, solicitud
                    )
            );

            assertEquals(
                    HttpStatus.BAD_REQUEST,
                    error.getStatusCode()
            );
        }

        verifyNoInteractions(examenRepositorio);
    }

    @Test
    void debeRechazarExamenInexistente() {

        LocalDate fecha = LocalDate.now(ZONA_BOLIVIA)
                .plusDays(1);

        when(examenRepositorio.obtenerDetalle(999L))
                .thenReturn(Optional.empty());

        ConfigurarExamenSolicitud solicitud =
                new ConfigurarExamenSolicitud(
                        fecha,
                        LocalTime.of(8, 0),
                        120
                );

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> examenServicio.configurar(
                        999L, solicitud
                )
        );

        assertEquals(
                HttpStatus.NOT_FOUND,
                error.getStatusCode()
        );

        verify(examenRepositorio, never())
                .save(any(Examen.class));
    }

    @Test
    void debeRechazarExamenQueTerminaAlDiaSiguiente() {

        LocalDate fecha = LocalDate.now(ZONA_BOLIVIA)
                .plusDays(1);

        ConfigurarExamenSolicitud solicitud =
                new ConfigurarExamenSolicitud(
                        fecha,
                        LocalTime.of(23, 30),
                        60
                );

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> examenServicio.configurar(
                        1L, solicitud
                )
        );

        assertEquals(
                HttpStatus.BAD_REQUEST,
                error.getStatusCode()
        );

        verifyNoInteractions(examenRepositorio);
}

    @Test
    void debeActualizarConfiguracionExistente() {

        LocalDate fecha = LocalDate.now(ZONA_BOLIVIA)
                .plusDays(2);

        Examen examen = new Examen();
        examen.setIdExamen(5L);
        examen.setMateria(materiaConSemestre(1L, (short) 1));
        examen.setFechaExamen(fecha.minusDays(1));
        examen.setHoraInicio(LocalTime.of(9, 0));
        examen.setHoraFin(LocalTime.of(11, 0));

        when(examenRepositorio.obtenerDetalle(5L))
                .thenReturn(Optional.of(examen));

        when(examenRepositorio.save(examen))
                .thenReturn(examen);

        ConfigurarExamenSolicitud solicitud =
                new ConfigurarExamenSolicitud(
                        fecha,
                        LocalTime.of(14, 15),
                        90
                );

        ExamenRespuesta respuesta =
                examenServicio.configurar(5L, solicitud);

        assertEquals(fecha, respuesta.fechaExamen());

        assertEquals(
                LocalTime.of(14, 15),
                respuesta.horaInicio()
        );

        assertEquals(
                LocalTime.of(15, 45),
                respuesta.horaFin()
        );

        assertEquals(
                90,
                respuesta.duracionMinutos()
        );

        verify(examenRepositorio).save(examen);
    }

@Test
void debeRechazarDuracionDeUnMinuto() {
    LocalDate fecha = LocalDate.now(ZONA_BOLIVIA)
            .plusDays(1);

    Examen examen = new Examen();
    examen.setIdExamen(20L);
    examen.setMateria(materiaConSemestre(1L, (short) 1));

    when(examenRepositorio.obtenerDetalle(20L))
            .thenReturn(Optional.of(examen));

    ConfigurarExamenSolicitud solicitud =
            new ConfigurarExamenSolicitud(
                    fecha,
                    LocalTime.of(6, 45),
                    1
            );

    ResponseStatusException error = assertThrows(
            ResponseStatusException.class,
            () -> examenServicio.configurar(20L, solicitud)
    );

    assertEquals(
            HttpStatus.BAD_REQUEST,
            error.getStatusCode()
    );

    assertEquals(
            "Debe seleccionar un bloque horario válido de 90 minutos",
            error.getReason()
    );

    verify(examenRepositorio, never())
            .save(any(Examen.class));
}

@Test
void debeRechazarDuracionFueraDeLosBloquesPermitidos() {
    LocalDate fecha = LocalDate.now(ZONA_BOLIVIA)
            .plusDays(1);

    Examen examen = new Examen();
    examen.setIdExamen(21L);
    examen.setMateria(materiaConSemestre(1L, (short) 1));

    when(examenRepositorio.obtenerDetalle(21L))
            .thenReturn(Optional.of(examen));

    ConfigurarExamenSolicitud solicitud =
            new ConfigurarExamenSolicitud(
                    fecha,
                    LocalTime.MIDNIGHT,
                    1439
            );

    ResponseStatusException error = assertThrows(
            ResponseStatusException.class,
            () -> examenServicio.configurar(21L, solicitud)
    );

    assertEquals(
            HttpStatus.BAD_REQUEST,
            error.getStatusCode()
    );

    assertEquals(
            "Debe seleccionar un bloque horario válido de 90 minutos",
            error.getReason()
    );

    verify(examenRepositorio, never())
            .save(any(Examen.class));
}

@Test
void debeRechazarExamenQueTerminaExactamenteEnMedianoche() {

        LocalDate fecha = LocalDate.now(ZONA_BOLIVIA)
                .plusDays(1);

        ConfigurarExamenSolicitud solicitud =
                new ConfigurarExamenSolicitud(
                        fecha,
                        LocalTime.of(23, 0),
                        60
                );

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> examenServicio.configurar(
                        22L, solicitud
                )
        );

        assertEquals(
                HttpStatus.BAD_REQUEST,
                error.getStatusCode()
        );

        verifyNoInteractions(examenRepositorio);
}


    @Test
    void debeRechazarGestionDeOtroAnioAlRegistrar() {

        int anioActual = LocalDate.now(ZONA_BOLIVIA).getYear();

        for (int anio : new int[]{anioActual - 1, anioActual + 1}) {

            RegistrarExamenSolicitud solicitud =
                    new RegistrarExamenSolicitud(
                            "ABC-123",
                            "Primer parcial de prueba",
                            1L,
                            "PRIMER_PARCIAL",
                            "1/" + anio,
                            "ACTIVO",
                            null,
                            null,
                            null,
                            null
                    );

            ResponseStatusException error = assertThrows(
                    ResponseStatusException.class,
                    () -> examenServicio.registrar(solicitud)
            );

            assertEquals(
                    HttpStatus.BAD_REQUEST,
                    error.getStatusCode()
            );

            assertTrue(error.getReason().contains("año actual"));
        }

        verifyNoInteractions(examenRepositorio);
    }

    @Test
    void debeRechazarGestionDeOtroAnioAlEditar() {

        int anioActual = LocalDate.now(ZONA_BOLIVIA).getYear();

        Examen examen = new Examen();
        examen.setIdExamen(10L);

        when(examenRepositorio.obtenerDetalle(10L))
                .thenReturn(Optional.of(examen));

        for (int anio : new int[]{anioActual - 1, anioActual + 1}) {

            RegistrarExamenSolicitud solicitud =
                    new RegistrarExamenSolicitud(
                            "ABC-123",
                            "Primer parcial de prueba",
                            1L,
                            "PRIMER_PARCIAL",
                            "1/" + anio,
                            "ACTIVO",
                            null,
                            null,
                            null,
                            null
                    );

            ResponseStatusException error = assertThrows(
                    ResponseStatusException.class,
                    () -> examenServicio.actualizar(10L, solicitud)
            );

            assertEquals(
                    HttpStatus.BAD_REQUEST,
                    error.getStatusCode()
            );

            assertTrue(error.getReason().contains("año actual"));
        }

        verify(examenRepositorio, never())
                .save(any(Examen.class));
    }

    @Test
    void debeRechazarCambioDeAsignaturaAlEditar() {

        int anioActual = LocalDate.now(ZONA_BOLIVIA).getYear();
        LocalDate fecha = LocalDate.now(ZONA_BOLIVIA)
                .plusDays(3);

        Materia materiaOriginal = new Materia();
        materiaOriginal.setIdMateria(7L);

        Examen examen = new Examen();
        examen.setIdExamen(30L);
        examen.setMateria(materiaOriginal);

        when(examenRepositorio.obtenerDetalle(30L))
                .thenReturn(Optional.of(examen));

        RegistrarExamenSolicitud solicitud =
                new RegistrarExamenSolicitud(
                        "FIN-030",
                        "Examen final actualizado",
                        8L,
                        "FINAL",
                        "1/" + anioActual,
                        "ACTIVO",
                        null,
                        fecha,
                        LocalTime.of(8, 0),
                        LocalTime.of(10, 0),
                        List.of(1L)
                );

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> examenServicio.actualizar(30L, solicitud)
        );

        assertEquals(
                HttpStatus.BAD_REQUEST,
                error.getStatusCode()
        );

        assertEquals(
                "No se puede cambiar la asignatura de un examen existente",
                error.getReason()
        );

        assertSame(materiaOriginal, examen.getMateria());

        verify(examenRepositorio, never())
                .save(any(Examen.class));

        verifyNoInteractions(materiaRepositorio);
    }

    @Test
    void debePersistirProgramacionYGenerarQrAlRegistrar() {

        int anioActual = LocalDate.now(ZONA_BOLIVIA).getYear();
        LocalDate fecha = LocalDate.now(ZONA_BOLIVIA)
                .plusDays(5);

        Materia materia = materiaConSemestre(7L, (short) 1);

        when(materiaRepositorio.findById(7L))
                .thenReturn(Optional.of(materia));

        when(examenRepositorio.existeCodigo("FIN-040"))
                .thenReturn(false);

        when(examenRepositorio.save(any(Examen.class)))
                .thenAnswer(invocacion -> {
                    Examen examen = invocacion.getArgument(0);
                    examen.setIdExamen(40L);
                    return examen;
                });

        RegistrarExamenSolicitud solicitud =
                new RegistrarExamenSolicitud(
                        "FIN-040",
                        "Examen final programado",
                        7L,
                        "FINAL",
                        "1/" + anioActual,
                        "ACTIVO",
                        null,
                        fecha,
                        LocalTime.of(6, 45),
                        LocalTime.of(8, 15),
                        List.of(1L)
                );

        ExamenRespuesta respuesta =
                examenServicio.registrar(solicitud);

        assertEquals(fecha, respuesta.fechaExamen());
        assertEquals(LocalTime.of(6, 45), respuesta.horaInicio());
        assertEquals(LocalTime.of(8, 15), respuesta.horaFin());

        verify(qrExamenServicio)
                .generarFaltantesParaExamen(any(Examen.class));

        verify(eventPublisher).publishEvent(
                any(QrExamenEnvioSolicitadoEvento.class)
        );
    }

    @Test
    void debePermitirEditarSinCambiarAsignatura() {

        int anioActual = LocalDate.now(ZONA_BOLIVIA).getYear();
        LocalDate fecha = LocalDate.now(ZONA_BOLIVIA)
                .plusDays(4);

        Materia materiaOriginal = materiaConSemestre(7L, (short) 1);

        Examen examen = new Examen();
        examen.setIdExamen(31L);
        examen.setFechaExamen(fecha.minusDays(1));
        examen.setHoraInicio(LocalTime.of(6, 45));
        examen.setHoraFin(LocalTime.of(8, 15));
        examen.setMateria(materiaOriginal);

        when(examenRepositorio.obtenerDetalle(31L))
                .thenReturn(Optional.of(examen));

        when(materiaRepositorio.findById(7L))
                .thenReturn(Optional.of(materiaOriginal));

        when(examenRepositorio.save(examen))
                .thenReturn(examen);

        RegistrarExamenSolicitud solicitud =
                new RegistrarExamenSolicitud(
                        "FIN-031",
                        "Examen final actualizado",
                        7L,
                        "FINAL",
                        "1/" + anioActual,
                        "ACTIVO",
                        "Descripci��n actualizada",
                        fecha,
                        LocalTime.of(8, 15),
                        LocalTime.of(9, 45),
                        List.of(1L)
                );

        ExamenRespuesta respuesta =
                examenServicio.actualizar(31L, solicitud);

        assertEquals(7L, respuesta.idMateria());

        assertEquals(
                "Examen final actualizado",
                respuesta.nombreExamen()
        );

        assertSame(materiaOriginal, examen.getMateria());

        verify(qrExamenServicio).renovarParaExamen(examen);
        verify(eventPublisher).publishEvent(new QrExamenEnvioSolicitadoEvento(31L,
                new QrExamenEnvioSolicitadoEvento.Horario(fecha.minusDays(1),
                        LocalTime.of(6, 45), LocalTime.of(8, 15))));
        verify(examenRepositorio).save(examen);
    }

    @Test
    void debeRechazarRegistroDeMateriaDeOtroDocente() {

        int anioActual = LocalDate.now(ZONA_BOLIVIA).getYear();
        LocalDate fecha = LocalDate.now(ZONA_BOLIVIA).plusDays(2);

        Materia materia = new Materia();
        materia.setIdMateria(7L);
        materia.setDocente(docente(99L));

        when(materiaRepositorio.findById(7L))
                .thenReturn(Optional.of(materia));

        RegistrarExamenSolicitud solicitud =
                new RegistrarExamenSolicitud(
                        "FIN-050",
                        "Examen final de prueba",
                        7L,
                        "FINAL",
                        "1/" + anioActual,
                        "ACTIVO",
                        null,
                        fecha,
                        LocalTime.of(8, 0),
                        LocalTime.of(10, 0),
                        List.of(1L)
                );

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> examenServicio.registrar(solicitud, 5L)
        );

        assertEquals(HttpStatus.FORBIDDEN, error.getStatusCode());

        verify(examenRepositorio, never())
                .save(any(Examen.class));
    }

    @Test
    void debePermitirRegistroDeMateriaDelMismoDocente() {

        int anioActual = LocalDate.now(ZONA_BOLIVIA).getYear();
        LocalDate fecha = LocalDate.now(ZONA_BOLIVIA).plusDays(2);

        Materia materia = materiaConSemestre(7L, (short) 1);
        materia.setDocente(docente(5L));

        when(materiaRepositorio.findById(7L))
                .thenReturn(Optional.of(materia));

        when(examenRepositorio.existeCodigo("FIN-051"))
                .thenReturn(false);

        when(examenRepositorio.save(any(Examen.class)))
                .thenAnswer(invocacion -> {
                    Examen examen = invocacion.getArgument(0);
                    examen.setIdExamen(51L);
                    return examen;
                });

        RegistrarExamenSolicitud solicitud =
                new RegistrarExamenSolicitud(
                        "FIN-051",
                        "Examen final de prueba",
                        7L,
                        "FINAL",
                        "1/" + anioActual,
                        "ACTIVO",
                        null,
                        fecha,
                        LocalTime.of(8, 15),
                        LocalTime.of(9, 45),
                        List.of(1L)
                );

        ExamenRespuesta respuesta =
                examenServicio.registrar(solicitud, 5L);

        assertEquals(51L, respuesta.idExamen());

        verify(examenRepositorio).save(any(Examen.class));
    }

    @Test
    void debeRechazarEdicionDeMateriaDeOtroDocente() {

        int anioActual = LocalDate.now(ZONA_BOLIVIA).getYear();
        LocalDate fecha = LocalDate.now(ZONA_BOLIVIA).plusDays(3);

        Materia materia = new Materia();
        materia.setIdMateria(7L);
        materia.setDocente(docente(99L));

        Examen examen = new Examen();
        examen.setIdExamen(30L);
        examen.setMateria(materia);

        when(examenRepositorio.obtenerDetalle(30L))
                .thenReturn(Optional.of(examen));

        when(materiaRepositorio.findById(7L))
                .thenReturn(Optional.of(materia));

        RegistrarExamenSolicitud solicitud =
                new RegistrarExamenSolicitud(
                        "FIN-052",
                        "Examen final actualizado",
                        7L,
                        "FINAL",
                        "1/" + anioActual,
                        "ACTIVO",
                        null,
                        fecha,
                        LocalTime.of(8, 0),
                        LocalTime.of(10, 0),
                        List.of(1L)
                );

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> examenServicio.actualizar(30L, solicitud, 5L)
        );

        assertEquals(HttpStatus.FORBIDDEN, error.getStatusCode());

        verify(examenRepositorio, never())
                .save(any(Examen.class));
    }

    @Test
        void debeRechazarHorarioOcupadoPorOtroExamen() {
        LocalDate fecha = LocalDate.now(ZONA_BOLIVIA)
                .plusDays(2);

        Materia materia = materiaConSemestre(7L, (short) 1);

        when(materiaRepositorio.findById(7L))
                .thenReturn(Optional.of(materia));

        Examen existente = new Examen();
        existente.setIdExamen(99L);
        existente.setFechaExamen(fecha);
        existente.setHoraInicio(LocalTime.of(6, 45));
        existente.setHoraFin(LocalTime.of(8, 15));

        when(examenRepositorio.listarHorariosPorFechaYSemestre(
                eq(fecha),
                eq((short) 1),
                isNull()
        )).thenReturn(List.of(existente));

        RegistrarExamenSolicitud solicitud =
                new RegistrarExamenSolicitud(
                        "FIN-099",
                        "Examen con horario ocupado",
                        7L,
                        "FINAL",
                        "1/" + fecha.getYear(),
                        "ACTIVO",
                        null,
                        fecha,
                        LocalTime.of(6, 45),
                        LocalTime.of(8, 15),
                        List.of(1L)
                );

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> examenServicio.registrar(solicitud)
        );

        assertEquals(
                HttpStatus.CONFLICT,
                error.getStatusCode()
        );

        verify(examenRepositorio, never())
                .save(any(Examen.class));
        }

        @Test
        void debePermitirHorarioOcupadoPorOtroSemestre() {
        LocalDate fecha = LocalDate.now(ZONA_BOLIVIA).plusDays(2);

        Materia materia = materiaConSemestre(7L, (short) 2);

        when(materiaRepositorio.findById(7L))
                .thenReturn(Optional.of(materia));

        Examen existente = new Examen();
        existente.setIdExamen(99L);
        existente.setMateria(materiaConSemestre(8L, (short) 1));
        existente.setFechaExamen(fecha);
        existente.setHoraInicio(LocalTime.of(6, 45));
        existente.setHoraFin(LocalTime.of(8, 15));

        when(examenRepositorio.listarHorariosPorFechaYSemestre(
                eq(fecha),
                eq((short) 2),
                isNull()
        )).thenReturn(List.of());

        when(examenRepositorio.save(any(Examen.class)))
                .thenAnswer(invocacion -> {
                        Examen examen = invocacion.getArgument(0);
                        examen.setIdExamen(100L);
                        return examen;
                });

        RegistrarExamenSolicitud solicitud = new RegistrarExamenSolicitud(
                "FIN-100",
                "Examen de segundo semestre",
                7L,
                "FINAL",
                "1/" + fecha.getYear(),
                "ACTIVO",
                null,
                fecha,
                LocalTime.of(6, 45),
                LocalTime.of(8, 15),
                List.of(1L)
        );

        ExamenRespuesta respuesta = examenServicio.registrar(solicitud);

        assertEquals(100L, respuesta.idExamen());

        verify(examenRepositorio).listarHorariosPorFechaYSemestre(
                fecha,
                (short) 2,
                null
        );

        verify(examenRepositorio).save(any(Examen.class));
        }


        private Materia materiaConSemestre(Long idMateria, short semestre) {
                Asignatura asignatura = new Asignatura();
                asignatura.setIdAsignatura(1L);
                asignatura.setNombreAsignatura("Materia de prueba");
                asignatura.setSemestre(semestre);

                Materia materia = new Materia();
                materia.setIdMateria(idMateria);
                materia.setAsignatura(asignatura);

                return materia;
        }

    private Usuario docente(Long idUsuario) {

        Usuario usuario = new Usuario();
        usuario.setIdUsuario(idUsuario);
        return usuario;
    }
}
