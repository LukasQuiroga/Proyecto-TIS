
package com.lacomarcasoft.service;

import com.lacomarcasoft.modelo.Examen;
import com.lacomarcasoft.modelo.Usuario;
import com.lacomarcasoft.repository.ConsultaExamenEstudianteRepositorio;
import com.lacomarcasoft.repository.ExamenRepositorio;
import com.lacomarcasoft.repository.UsuarioRepositorio;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.lacomarcasoft.modelo.Rol;
import org.junit.jupiter.api.AfterEach;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import java.util.Optional;

class SituacionExcepcionalCatalogoServicioTest {

    private ExamenRepositorio examenRepositorio;
    private UsuarioRepositorio usuarioRepositorio;
    private ConsultaExamenEstudianteRepositorio consultaRepositorio;
    private SituacionExcepcionalCatalogoServicio servicio;

    @BeforeEach
    void preparar() {
        examenRepositorio = mock(ExamenRepositorio.class);
        usuarioRepositorio = mock(UsuarioRepositorio.class);
        consultaRepositorio = mock(
                ConsultaExamenEstudianteRepositorio.class
        );

        servicio = new SituacionExcepcionalCatalogoServicio(
                examenRepositorio,
                usuarioRepositorio,
                consultaRepositorio
        );

        Usuario docente = mock(Usuario.class);
        Rol rol = mock(Rol.class);

        when(docente.getIdUsuario()).thenReturn(5L);
        when(docente.getActivo()).thenReturn(true);
        when(docente.getRol()).thenReturn(rol);
        when(rol.getNombreRol()).thenReturn("DOCENTE");

        when(usuarioRepositorio.findById(5L))
                .thenReturn(Optional.of(docente));

        var autenticacion = new UsernamePasswordAuthenticationToken(
                "docente@test.com",
                null,
                List.of(new SimpleGrantedAuthority("ROLE_DOCENTE"))
        );

        autenticacion.setDetails(5L);

        SecurityContextHolder.getContext()
                .setAuthentication(autenticacion);

        when(examenRepositorio.perteneceADocente(8L, 5L))
                .thenReturn(true);
    }

    @AfterEach
        void limpiar() {
        SecurityContextHolder.clearContext();
        }

    @Test
    void listarExamenesOrdenadosPorNombre() {
        Examen examenUno = new Examen();
        examenUno.setIdExamen(8L);
        examenUno.setNombreExamen("Segundo parcial");

        Examen examenDos = new Examen();
        examenDos.setIdExamen(9L);
        examenDos.setNombreExamen("Primer parcial");

        when(examenRepositorio.listarPorDocente(5L))
                .thenReturn(List.of(examenUno, examenDos));

        var resultado = servicio.listarExamenes();

        assertEquals(2, resultado.size());
        assertEquals(9L, resultado.get(0).idExamen());
        assertEquals("Primer parcial", resultado.get(0).nombreExamen());
        assertEquals(8L, resultado.get(1).idExamen());
    }

        @Test
        void listarExamenesIncluyeFechaYHorario() {
        Examen examen = new Examen();
        examen.setIdExamen(8L);
        examen.setNombreExamen("Práctico Taller de grado 1");
        examen.setFechaExamen(LocalDate.of(2026, 12, 11));
        examen.setHoraInicio(LocalTime.of(9, 45));
        examen.setHoraFin(LocalTime.of(11, 15));

        when(examenRepositorio.listarPorDocente(5L))
                .thenReturn(List.of(examen));

        var resultado = servicio.listarExamenes();

        assertEquals(1, resultado.size());
        assertEquals(8L, resultado.get(0).idExamen());
        assertEquals(
                "Práctico Taller de grado 1",
                resultado.get(0).nombreExamen()
        );
        assertEquals(
                LocalDate.of(2026, 12, 11),
                resultado.get(0).fechaExamen()
        );
        assertEquals(
                LocalTime.of(9, 45),
                resultado.get(0).horaInicio()
        );
        assertEquals(
                LocalTime.of(11, 15),
                resultado.get(0).horaFin()
        );
        }

    @Test
    void listarSoloEstudiantesInscritosEnExamen() {
        Usuario estudianteUno = mock(Usuario.class);
        when(estudianteUno.getIdUsuario()).thenReturn(12L);
        when(estudianteUno.getNombre()).thenReturn("Zoe");
        when(estudianteUno.getApellido()).thenReturn("Lopez");

        Usuario estudianteDos = mock(Usuario.class);
        when(estudianteDos.getIdUsuario()).thenReturn(13L);
        when(estudianteDos.getNombre()).thenReturn("Ana");
        when(estudianteDos.getApellido()).thenReturn("Perez");

        Usuario noInscrito = mock(Usuario.class);
        when(noInscrito.getIdUsuario()).thenReturn(14L);

        when(examenRepositorio.existsById(8L))
                .thenReturn(true);

        when(usuarioRepositorio.findAll())
                .thenReturn(List.of(
                        estudianteUno,
                        noInscrito,
                        estudianteDos
                ));

        when(consultaRepositorio.existeInscripcion(8L, 12L))
                .thenReturn(true);

        when(consultaRepositorio.existeInscripcion(8L, 13L))
                .thenReturn(true);

        var resultado = servicio.listarEstudiantes(8L);

        assertEquals(2, resultado.size());
        assertEquals(13L, resultado.get(0).idEstudiante());
        assertEquals("Ana Perez", resultado.get(0).nombreEstudiante());
        assertEquals(12L, resultado.get(1).idEstudiante());
        assertEquals("Zoe Lopez", resultado.get(1).nombreEstudiante());

        verify(consultaRepositorio).existeInscripcion(8L, 14L);
    }

    @Test
    void rechazaIdentificadorDeExamenInvalido() {
        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> servicio.listarEstudiantes(0L)
        );

        assertEquals(
                HttpStatus.BAD_REQUEST,
                error.getStatusCode()
        );

        verify(usuarioRepositorio).findById(5L);
        verifyNoInteractions(
                examenRepositorio,
                consultaRepositorio
        );
    }

    @Test
    void devuelve404CuandoElExamenNoExiste() {
        when(examenRepositorio.existsById(99L))
                .thenReturn(false);

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> servicio.listarEstudiantes(99L)
        );

        assertEquals(
                HttpStatus.NOT_FOUND,
                error.getStatusCode()
        );

        verify(usuarioRepositorio).findById(5L);
        verifyNoInteractions(consultaRepositorio);
    }

    @Test
        void rechazaConsultaDeEstudiantesDeExamenAjeno() {
        when(examenRepositorio.existsById(9L))
                .thenReturn(true);

        when(examenRepositorio.perteneceADocente(9L, 5L))
                .thenReturn(false);

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> servicio.listarEstudiantes(9L)
        );

        assertEquals(HttpStatus.FORBIDDEN, error.getStatusCode());

        verify(usuarioRepositorio, never()).findAll();
        verifyNoInteractions(consultaRepositorio);
        }
}
