package com.lacomarcasoft.service;

import com.lacomarcasoft.dto.response.EstudianteBusquedaRespuesta;
import com.lacomarcasoft.modelo.Usuario;
import com.lacomarcasoft.repository.UsuarioRepositorio;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class AuxiliarExamenServicioTest {

    private UsuarioRepositorio usuarioRepositorio;
    private PerfilFotoServicio perfilFotoServicio;
    private AuxiliarExamenServicio servicio;

    @BeforeEach
    void preparar() {
        usuarioRepositorio = mock(UsuarioRepositorio.class);
        perfilFotoServicio = mock(PerfilFotoServicio.class);
        servicio = new AuxiliarExamenServicio(
                usuarioRepositorio,
                perfilFotoServicio
        );
    }

    @Test
    void debeDevolverListaVaciaSiElTerminoEstaVacio() {

        assertTrue(servicio.buscarEstudiantes(null).isEmpty());
        assertTrue(servicio.buscarEstudiantes("   ").isEmpty());

        verifyNoInteractions(usuarioRepositorio);
    }

    @Test
    void debeMapearLosEstudiantesEncontrados() {

        Usuario estudiante = new Usuario();
        estudiante.setIdUsuario(7L);
        estudiante.setNombre("Ana");
        estudiante.setApellido("Perez");
        estudiante.setCodigoSis("20240001");
        estudiante.setFotoPerfil(null);

        when(usuarioRepositorio.buscarEstudiantes(
                eq("ana"),
                any(PageRequest.class)
        )).thenReturn(List.of(estudiante));

        List<EstudianteBusquedaRespuesta> resultado =
                servicio.buscarEstudiantes("  ana  ");

        assertEquals(1, resultado.size());

        EstudianteBusquedaRespuesta respuesta = resultado.get(0);

        assertEquals(7L, respuesta.idUsuario());
        assertEquals("Ana Perez", respuesta.nombreCompleto());
        assertEquals("20240001", respuesta.codigoSis());
        assertFalse(respuesta.tieneFoto());
    }

    @Test
    void debeIndicarCuandoElEstudianteTieneFoto() {

        Usuario estudiante = new Usuario();
        estudiante.setIdUsuario(8L);
        estudiante.setNombre("Luis");
        estudiante.setApellido("Gomez");
        estudiante.setCodigoSis("20240002");
        estudiante.setFotoPerfil("usuarios/8/foto.jpg");

        when(usuarioRepositorio.buscarEstudiantes(
                eq("luis"),
                any(PageRequest.class)
        )).thenReturn(List.of(estudiante));

        List<EstudianteBusquedaRespuesta> resultado =
                servicio.buscarEstudiantes("luis");

        assertTrue(resultado.get(0).tieneFoto());
    }

    @Test
    void debeDelegarLaConsultaDeFoto() {

        PerfilFotoServicio.FotoPerfil foto =
                new PerfilFotoServicio.FotoPerfil(null, "image/jpeg");

        when(perfilFotoServicio.consultar(7L)).thenReturn(foto);

        assertSame(foto, servicio.obtenerFoto(7L));
    }
}
