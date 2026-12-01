package com.lacomarcasoft.service;

import com.lacomarcasoft.dto.response.AsignaturaRespuesta;
import com.lacomarcasoft.modelo.Asignatura;
import com.lacomarcasoft.modelo.Materia;
import com.lacomarcasoft.repository.AsignaturaCarreraRepositorio;
import com.lacomarcasoft.repository.AsignaturaRepositorio;
import com.lacomarcasoft.repository.CarreraRepositorio;
import com.lacomarcasoft.repository.FacultadRepositorio;
import com.lacomarcasoft.repository.MateriaRepositorio;
import com.lacomarcasoft.repository.UsuarioRepositorio;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class AsignaturaServicioTest {

    private AsignaturaRepositorio asignaturaRepositorio;
    private AsignaturaCarreraRepositorio asignaturaCarreraRepositorio;
    private MateriaRepositorio materiaRepositorio;
    private AsignaturaServicio asignaturaServicio;

    @BeforeEach
    void preparar() {
        asignaturaRepositorio = mock(AsignaturaRepositorio.class);
        asignaturaCarreraRepositorio =
                mock(AsignaturaCarreraRepositorio.class);
        materiaRepositorio = mock(MateriaRepositorio.class);

        asignaturaServicio = new AsignaturaServicio(
                asignaturaRepositorio,
                asignaturaCarreraRepositorio,
                materiaRepositorio,
                mock(UsuarioRepositorio.class),
                mock(CarreraRepositorio.class),
                mock(FacultadRepositorio.class)
        );

        when(asignaturaCarreraRepositorio.findByIdAsignatura(any()))
                .thenReturn(List.of());
    }

    @Test
    void debeListarSoloAsignaturasDelDocenteSinDuplicados() {

        Asignatura calculo = asignatura(1L, "CALC-101", "Calculo I");
        Asignatura fisica = asignatura(2L, "FIS-101", "Fisica I");

        when(materiaRepositorio.listarPorDocente(5L)).thenReturn(List.of(
                materia(10L, calculo, "A"),
                materia(11L, calculo, "B"),
                materia(12L, fisica, "A")
        ));

        List<AsignaturaRespuesta> resultado =
                asignaturaServicio.listar(null, 5L);

        assertEquals(2, resultado.size());
        assertTrue(resultado.stream()
                .anyMatch(asignatura -> asignatura.idAsignatura().equals(1L)));
        assertTrue(resultado.stream()
                .anyMatch(asignatura -> asignatura.idAsignatura().equals(2L)));

        verify(asignaturaRepositorio, never())
                .findAllByOrderByNombreAsignaturaAsc();
    }

    @Test
    void debeListarTodoElCatalogoParaAdministrador() {

        Asignatura calculo = asignatura(1L, "CALC-101", "Calculo I");

        when(asignaturaRepositorio.findAllByOrderByNombreAsignaturaAsc())
                .thenReturn(List.of(calculo));

        List<AsignaturaRespuesta> resultado =
                asignaturaServicio.listar(null, null);

        assertEquals(1, resultado.size());
        verifyNoInteractions(materiaRepositorio);
    }

    @Test
    void debeFiltrarAsignaturasDelDocentePorTexto() {

        Asignatura calculo = asignatura(1L, "CALC-101", "Calculo I");
        Asignatura fisica = asignatura(2L, "FIS-101", "Fisica I");

        when(materiaRepositorio.listarPorDocente(5L)).thenReturn(List.of(
                materia(10L, calculo, "A"),
                materia(11L, fisica, "A")
        ));

        List<AsignaturaRespuesta> resultado =
                asignaturaServicio.listar("fisica", 5L);

        assertEquals(1, resultado.size());
        assertEquals(2L, resultado.get(0).idAsignatura());
    }

    @Test
    void debeGenerarCodigoDisponibleConFormatoEsperado() {

        when(asignaturaRepositorio.existeCodigo(any())).thenReturn(false);

        String codigo = asignaturaServicio.generarCodigoDisponible();

        assertTrue(codigo.matches("^[A-Z]{3}-\\d{3}$"));
        verify(asignaturaRepositorio).existeCodigo(codigo);
    }

    @Test
    void debeReintentarCuandoElCodigoYaExiste() {

        when(asignaturaRepositorio.existeCodigo(any()))
                .thenReturn(true, false);

        String codigo = asignaturaServicio.generarCodigoDisponible();

        assertTrue(codigo.matches("^[A-Z]{3}-\\d{3}$"));
    }

    @Test
    void debeFallarCuandoNoHayCodigoDisponible() {

        when(asignaturaRepositorio.existeCodigo(any())).thenReturn(true);

        ResponseStatusException error = org.junit.jupiter.api.Assertions
                .assertThrows(
                        ResponseStatusException.class,
                        () -> asignaturaServicio.generarCodigoDisponible()
                );

        assertEquals(HttpStatus.INTERNAL_SERVER_ERROR, error.getStatusCode());
    }

    private Asignatura asignatura(Long id, String codigo, String nombre) {
        Asignatura asignatura = new Asignatura();
        asignatura.setIdAsignatura(id);
        asignatura.setCodigoAsignatura(codigo);
        asignatura.setNombreAsignatura(nombre);
        asignatura.setSemestre((short) 1);
        asignatura.setActivo(true);
        return asignatura;
    }

    private Materia materia(Long id, Asignatura asignatura, String grupo) {

        Materia materia = new Materia();
        materia.setIdMateria(id);
        materia.setAsignatura(asignatura);
        materia.setGrupo(grupo);
        return materia;
    }
}
