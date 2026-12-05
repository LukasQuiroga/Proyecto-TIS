package com.lacomarcasoft.service;

import com.lacomarcasoft.dto.request.ActualizarUsuarioSolicitud;
import com.lacomarcasoft.modelo.Rol;
import com.lacomarcasoft.modelo.Usuario;
import com.lacomarcasoft.repository.CarreraRepositorio;
import com.lacomarcasoft.repository.MateriaEstudianteRepositorio;
import com.lacomarcasoft.repository.MateriaRepositorio;
import com.lacomarcasoft.repository.RolRepositorio;
import com.lacomarcasoft.repository.UsuarioRepositorio;
import com.lacomarcasoft.dto.request.ImportarUsuarioFilaSolicitud;
import com.lacomarcasoft.dto.request.ImportarUsuariosSolicitud;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.util.Optional;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.verify;

class UsuarioServicioTest {

    private static final Long ID_USUARIO = 10L;
    private static final Long ID_ACTOR = 20L;

    private UsuarioRepositorio usuarioRepositorio;
    private RolRepositorio rolRepositorio;
    private UsuarioServicio usuarioServicio;

    @BeforeEach
    void preparar() {
        usuarioRepositorio = mock(UsuarioRepositorio.class);
        rolRepositorio = mock(RolRepositorio.class);

        usuarioServicio = new UsuarioServicio(
                usuarioRepositorio,
                rolRepositorio,
                mock(MateriaRepositorio.class),
                mock(MateriaEstudianteRepositorio.class),
                mock(CarreraRepositorio.class),
                new BCryptPasswordEncoder()
        );
    }

    @Test
    void noPermiteCambiarRolSiElActorNoEsAdministrador() {

        Rol estudiante = rol(3L, "ESTUDIANTE");
        Rol auxiliar = rol(4L, "AUXILIAR");
        Rol docente = rol(2L, "DOCENTE");

        Usuario usuario = usuario(ID_USUARIO, estudiante);
        Usuario actor = usuario(ID_ACTOR, docente);

        prepararEscenario(usuario, actor, auxiliar);

        ResponseStatusException error = assertThrows(
                ResponseStatusException.class,
                () -> usuarioServicio.modificar(
                        ID_USUARIO,
                        solicitud(auxiliar.getIdRol()),
                        ID_ACTOR
                )
        );

        assertEquals(HttpStatus.FORBIDDEN, error.getStatusCode());
    }

    @Test
    void permiteCambiarRolSiElActorEsAdministrador() {

        Rol estudiante = rol(3L, "ESTUDIANTE");
        Rol auxiliar = rol(4L, "AUXILIAR");
        Rol administrador = rol(1L, "ADMINISTRADOR");

        Usuario usuario = usuario(ID_USUARIO, estudiante);
        Usuario actor = usuario(ID_ACTOR, administrador);

        prepararEscenario(usuario, actor, auxiliar);

        usuarioServicio.modificar(
                ID_USUARIO,
                solicitud(auxiliar.getIdRol()),
                ID_ACTOR
        );

        assertEquals("AUXILIAR", usuario.getRol().getNombreRol());
    }

    @Test
    void permiteMantenerElRolSinSerAdministrador() {

        Rol estudiante = rol(3L, "ESTUDIANTE");
        Rol docente = rol(2L, "DOCENTE");

        Usuario usuario = usuario(ID_USUARIO, estudiante);
        Usuario actor = usuario(ID_ACTOR, docente);

        prepararEscenario(usuario, actor, estudiante);

        usuarioServicio.modificar(
                ID_USUARIO,
                solicitud(estudiante.getIdRol()),
                ID_ACTOR
        );

        assertTrue(usuario.getRol().getIdRol().equals(estudiante.getIdRol()));
    }

        @Test
        void importaUsuarioSinDocumentoDeIdentidad() {

        Rol docente = rol(2L, "DOCENTE");

        when(rolRepositorio.findAll())
                .thenReturn(List.of(docente));

        ImportarUsuarioFilaSolicitud fila =
                new ImportarUsuarioFilaSolicitud(
                        1,
                        "Ana",
                        "Perez",
                        "ana.prueba@example.com",
                        "Docente",
                        "Activo",
                        "",
                        ""
                );

        ImportarUsuariosSolicitud solicitud =
                mock(ImportarUsuariosSolicitud.class);

        when(solicitud.usuarios())
                .thenReturn(List.of(fila));

        var respuesta =
                usuarioServicio.importarMasivo(solicitud);

        assertEquals(1, respuesta.total());
        assertEquals("Registrado", respuesta.filas().get(0).estado());

        ArgumentCaptor<Usuario> captor =
                ArgumentCaptor.forClass(Usuario.class);

        verify(usuarioRepositorio).save(captor.capture());

        Usuario usuarioGuardado = captor.getValue();

        assertNull(usuarioGuardado.getCarnetIdentidad());

        assertTrue(
                usuarioGuardado.getContrasena().startsWith("$2")
        );

        }

    private void prepararEscenario(
            Usuario usuario,
            Usuario actor,
            Rol nuevoRol
    ) {

        when(usuarioRepositorio.findById(ID_USUARIO))
                .thenReturn(Optional.of(usuario));

        when(usuarioRepositorio.findById(ID_ACTOR))
                .thenReturn(Optional.of(actor));

        when(usuarioRepositorio.findByCorreo(anyString()))
                .thenReturn(Optional.of(usuario));

        when(usuarioRepositorio.findByCarnetIdentidad(anyString()))
                .thenReturn(Optional.of(usuario));

        when(rolRepositorio.findById(nuevoRol.getIdRol()))
                .thenReturn(Optional.of(nuevoRol));

        when(usuarioRepositorio.save(any(Usuario.class)))
                .thenAnswer(invocacion -> invocacion.getArgument(0));
    }

    private ActualizarUsuarioSolicitud solicitud(Long idRol) {

        return new ActualizarUsuarioSolicitud(
                "Ana",
                "Perez",
                "1234567",
                "ana@correo.com",
                null,
                null,
                true,
                idRol,
                null
        );
    }

    private Rol rol(Long id, String nombre) {

        Rol rol = new Rol();
        rol.setIdRol(id);
        rol.setNombreRol(nombre);

        return rol;
    }

    private Usuario usuario(Long id, Rol rol) {

        Usuario usuario = new Usuario();
        usuario.setIdUsuario(id);
        usuario.setRol(rol);

        return usuario;
    }
}
