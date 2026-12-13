package com.lacomarcasoft.service;

import com.lacomarcasoft.dto.response.AsignaturaRespuesta;
import com.lacomarcasoft.dto.response.GrupoAsignaturaRespuesta;
import com.lacomarcasoft.service.GestionAsignaturaServicio.Cambios;
import com.lacomarcasoft.service.GestionAsignaturaServicio.Edicion;
import com.lacomarcasoft.service.GestionAsignaturaServicio.GrupoNuevo;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class GestionAsignaturaServicioTest {
    private final AsignaturaRespuesta materia = new AsignaturaRespuesta(1L, "INF-100", "Programación",
            (short) 1, true, null, List.of("Sistemas"));
    private final Edicion curso = new Edicion(materia,
            List.of(new GrupoAsignaturaRespuesta(4L, "1A", 3L, "Ana")), 1L, true, true);
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final AsignaturaServicio catalogo = mock(AsignaturaServicio.class);
    private final AuditoriaAccionesServicio auditoria = mock(AuditoriaAccionesServicio.class);
    private final ApplicationEventPublisher eventos = mock(ApplicationEventPublisher.class);
    private final GestionAsignaturaServicio servicio =
            new GestionAsignaturaServicio(jdbc, catalogo, null, null, auditoria, eventos);

    private Cambios cambios(String nombre, boolean activo, long grupo, GrupoNuevo... nuevos) {
        return new Cambios("INF-100", nombre, (short) 1, activo, null, materia.carreras(), Map.of(grupo, 9L), List.of(nuevos));
    }

    @Test
    void carrerasSonDeSoloLecturaInclusoSinHistorial() {
        var sinHistorial = new Edicion(materia, curso.grupos(), 1L, false, false);
        for (var datos : List.of(curso, sinHistorial)) {
            var sinCarreras = new Cambios("INF-100", "Programación", (short) 1, true, null,
                    null, Map.of(4L, 9L), List.of(new GrupoNuevo("2A", 3L)));
            assertDoesNotThrow(() -> GestionAsignaturaServicio.validarCambios(datos, sinCarreras));
            for (var lista : List.of(List.<String>of(), List.of("Civil"), List.of("Sistemas", "Civil"))) {
                var cambio = new Cambios("INF-100", "Programación", (short) 1, true, null,
                        lista, Map.of(4L, 9L), List.of());
                assertThrows(ResponseStatusException.class,
                        () -> GestionAsignaturaServicio.validarCambios(datos, cambio));
            }
        }
    }

    @Test
    void permiteVariosGruposInclusoConHistorial() {
        var segundo = new GrupoNuevo(" 1b ", 3L);
        assertEquals("1B", segundo.grupo());
        assertDoesNotThrow(() -> GestionAsignaturaServicio.validarCambios(curso,
                cambios("Programación", true, 4L, segundo, new GrupoNuevo("2A", 7L))));
    }

    @Test
    void evitaDuplicarGruposExistentesONuevos() {
        assertThrows(ResponseStatusException.class, () -> GestionAsignaturaServicio.validarCambios(
                curso, cambios("Programación", true, 4L, new GrupoNuevo("1a", 7L))));
        assertThrows(ResponseStatusException.class, () -> GestionAsignaturaServicio.validarCambios(
                curso, cambios("Programación", true, 4L, new GrupoNuevo("2A", 3L), new GrupoNuevo("2a", 7L))));
    }

    @Test
    void rechazaGrupoInvalidoOSinDocente() {
        for (var nuevo : List.of(new GrupoNuevo("A B", 3L), new GrupoNuevo("", 3L), new GrupoNuevo("2A", null))) {
            assertThrows(ResponseStatusException.class, () -> GestionAsignaturaServicio.validarCambios(
                    curso, cambios("Programación", true, 4L, nuevo)));
        }
    }

    @Test
    void permiteCambioDeDocenteConExamenEnCurso() {
        assertDoesNotThrow(() -> GestionAsignaturaServicio.validarCambios(curso, cambios("Programación", true, 4L)));
    }

    @Test
    void protegeHistorialYRechazaGruposAjenos() {
        assertThrows(ResponseStatusException.class,
                () -> GestionAsignaturaServicio.validarCambios(curso, cambios("Cálculo", true, 4L)));
        assertThrows(ResponseStatusException.class,
                () -> GestionAsignaturaServicio.validarCambios(curso, cambios("Programación", false, 4L)));
        assertThrows(ResponseStatusException.class,
                () -> GestionAsignaturaServicio.validarCambios(curso, cambios("Programación", true, 7L)));
    }

    @Test
    void eliminaSinBorrarRelacionesYAvisaAlHistorial() {
        var request = mock(HttpServletRequest.class);
        when(jdbc.queryForList(anyString(), eq(Long.class), eq(1L)))
                .thenReturn(List.of(1L), List.of(4L), List.of(7L));
        when(catalogo.obtenerPorId(1L)).thenReturn(materia);
        assertEquals(List.of(7L), servicio.eliminar(1L, 2L, request));
        verify(jdbc, times(3)).queryForList(anyString(), eq(Long.class), eq(1L));
        verify(jdbc).update(contains("UPDATE academico.asignatura SET eliminado_en"), eq(2L), eq(1L));
        verifyNoMoreInteractions(jdbc);
        verify(auditoria).registrarObligatorio(eq(2L), eq(request), eq("ELIMINAR_ASIGNATURA"), contains("INF-100"));
        verify(eventos).publishEvent(new AvisosHistorial.Cambio(7L));
    }

    @Test
    void noRepiteEliminacion() {
        assertThrows(ResponseStatusException.class, () -> servicio.eliminar(1L, 2L, null));
        verifyNoInteractions(auditoria, eventos);
    }
}
