
package com.lacomarcasoft.service;

import com.lacomarcasoft.dto.response.HabilitacionRespuesta;
import com.lacomarcasoft.modelo.Examen;
import com.lacomarcasoft.modelo.Materia;
import com.lacomarcasoft.repository.UsuarioRepositorio;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class HabilitacionServicioTest {

    private JdbcTemplate jdbc;
    private AccesoExamenDocenteServicio acceso;
    private HabilitacionServicio servicio;

    @BeforeEach
    void preparar() {
        jdbc = mock(JdbcTemplate.class);
        acceso = mock(AccesoExamenDocenteServicio.class);

        servicio = new HabilitacionServicio(
                jdbc,
                mock(UsuarioRepositorio.class),
                mock(LogActividadServicio.class),
                acceso
        );

        Examen examen = mock(Examen.class);
        Materia materia = mock(Materia.class);

        when(examen.getMateria()).thenReturn(materia);
        when(materia.getIdMateria()).thenReturn(5L);
        when(acceso.autorizado(1L, 2L)).thenReturn(examen);
    }

    private void prepararConsulta(
            long total,
            long habilitados,
            long filtrados
    ) {
        when(jdbc.queryForObject(
                anyString(),
                eq(Long.class),
                any(Object[].class)
        )).thenReturn(total, habilitados, filtrados);

        when(jdbc.query(
                anyString(),
                org.mockito.ArgumentMatchers
                    .<RowMapper<HabilitacionRespuesta>>any(),
                any(Object[].class)
        )).thenReturn(List.of());
    }

    private void verificarSolicitudInvalida(
            int pagina,
            String busqueda,
            String estado
    ) {
        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> servicio.listarPaginado(
                        1L, 2L, pagina, busqueda, estado
                )
        );

        assertEquals(
                HttpStatus.BAD_REQUEST,
                error.getStatusCode()
        );

        verifyNoInteractions(jdbc);
    }

    @Test
    void rechazaPaginaNegativa() {
        verificarSolicitudInvalida(-1, "", "TODOS");
    }

    @Test
    void rechazaBusquedaMayorA70Caracteres() {
        verificarSolicitudInvalida(
                0, "a".repeat(71), "TODOS"
        );
    }

    @Test
    void aceptaBusquedaDe70Caracteres() {
        prepararConsulta(0L, 0L, 0L);

        assertDoesNotThrow(
                () -> servicio.listarPaginado(
                        1L, 2L, 0,
                        "a".repeat(70), "TODOS"
                )
        );
    }

    @Test
    void rechazaCaracteresEspeciales() {
        verificarSolicitudInvalida(
                0, "Juan@123", "TODOS"
        );
    }

    @Test
    void rechazaEstadoInvalido() {
        verificarSolicitudInvalida(
                0, "", "DESCONOCIDO"
        );
    }

    @Test
    void rechazaDocenteSinAutorizacion() {
        when(acceso.autorizado(1L, 2L))
                .thenThrow(new ResponseStatusException(
                        HttpStatus.FORBIDDEN
                ));

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> servicio.listarPaginado(
                        1L, 2L, 0, "", "TODOS"
                )
        );

        assertEquals(
                HttpStatus.FORBIDDEN,
                error.getStatusCode()
        );

        verifyNoInteractions(jdbc);
    }

    @Test
    void calcula22PaginasPara650Estudiantes() {
        prepararConsulta(650L, 620L, 650L);

        var resultado = servicio.listarPaginado(
                1L, 2L, 0, "", "TODOS"
        );

        assertEquals(0, resultado.pagina());
        assertEquals(30, resultado.tamano());
        assertEquals(22, resultado.totalPaginas());
        assertEquals(650L, resultado.totalEstudiantes());
        assertEquals(650L, resultado.totalFiltrados());
        assertEquals(620L, resultado.habilitados());
        assertEquals(30L, resultado.inhabilitados());
    }

    @Test
    void calculaDesplazamientoDeUltimaPagina() {
        prepararConsulta(650L, 620L, 650L);

        var resultado = servicio.listarPaginado(
                1L, 2L, 21, "", "TODOS"
        );

        assertEquals(21, resultado.pagina());

        verify(jdbc).query(
                contains("LIMIT ? OFFSET ?"),
                org.mockito.ArgumentMatchers
                    .<RowMapper<HabilitacionRespuesta>>any(),
                eq(1L), eq(5L),
                eq("TODOS"), eq("TODOS"),
                eq("%%"), eq("%%"),
                eq("%%"), eq("%%"),
                eq(30), eq(630L)
        );
    }

    @Test
    void ajustaPaginaFueraDelRango() {
        prepararConsulta(650L, 620L, 650L);

        var resultado = servicio.listarPaginado(
                1L, 2L, 100, "", "TODOS"
        );

        assertEquals(21, resultado.pagina());
        assertEquals(22, resultado.totalPaginas());
    }

    @Test
    void normalizaBusquedaConTildes() {
        prepararConsulta(100L, 90L, 1L);

        servicio.listarPaginado(
                1L, 2L, 0, "José Núñez", "TODOS"
        );

        verify(jdbc).query(
                anyString(),
                org.mockito.ArgumentMatchers
                    .<RowMapper<HabilitacionRespuesta>>any(),
                eq(1L), eq(5L),
                eq("TODOS"), eq("TODOS"),
                eq("%jose nunez%"),
                eq("%jose nunez%"),
                eq("%jose nunez%"),
                eq("%jose nunez%"),
                eq(30), eq(0L)
        );
    }

    @Test
    void filtraEstudiantesInhabilitados() {
        prepararConsulta(100L, 90L, 10L);

        var resultado = servicio.listarPaginado(
                1L, 2L, 0, "", "INHABILITADO"
        );

        assertEquals(10L, resultado.totalFiltrados());
        assertEquals(100L, resultado.totalEstudiantes());
        assertEquals(90L, resultado.habilitados());
        assertEquals(10L, resultado.inhabilitados());

        verify(jdbc).query(
                anyString(),
                org.mockito.ArgumentMatchers
                    .<RowMapper<HabilitacionRespuesta>>any(),
                eq(1L), eq(5L),
                eq("INHABILITADO"),
                eq("INHABILITADO"),
                eq("%%"), eq("%%"),
                eq("%%"), eq("%%"),
                eq(30), eq(0L)
        );
    }

    @Test
    void devuelveListadoVacioSinCoincidencias() {
        prepararConsulta(100L, 100L, 0L);

        var resultado = servicio.listarPaginado(
                1L, 2L, 0, "", "INHABILITADO"
        );

        assertTrue(resultado.estudiantes().isEmpty());
        assertEquals(0L, resultado.totalFiltrados());
        assertEquals(0, resultado.totalPaginas());
        assertEquals(0, resultado.pagina());
        assertEquals(100L, resultado.totalEstudiantes());
        assertEquals(0L, resultado.inhabilitados());
    }
}
