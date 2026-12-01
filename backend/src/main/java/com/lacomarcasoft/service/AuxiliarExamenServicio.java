package com.lacomarcasoft.service;

import com.lacomarcasoft.dto.response.EstudianteBusquedaRespuesta;
import com.lacomarcasoft.modelo.Usuario;
import com.lacomarcasoft.repository.UsuarioRepositorio;

import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class AuxiliarExamenServicio {

    private static final int LIMITE_RESULTADOS = 20;

    private final UsuarioRepositorio usuarioRepositorio;
    private final PerfilFotoServicio perfilFotoServicio;

    public AuxiliarExamenServicio(
            UsuarioRepositorio usuarioRepositorio,
            PerfilFotoServicio perfilFotoServicio
    ) {
        this.usuarioRepositorio = usuarioRepositorio;
        this.perfilFotoServicio = perfilFotoServicio;
    }

    @Transactional(readOnly = true)
    public List<EstudianteBusquedaRespuesta> buscarEstudiantes(
            String termino
    ) {

        String limpio = termino == null ? "" : termino.trim();

        if (limpio.isBlank()) {
            return List.of();
        }

        return usuarioRepositorio
                .buscarEstudiantes(
                        limpio,
                        PageRequest.of(0, LIMITE_RESULTADOS)
                )
                .stream()
                .map(this::convertir)
                .toList();
    }

    public PerfilFotoServicio.FotoPerfil obtenerFoto(Long idUsuario) {
        return perfilFotoServicio.consultar(idUsuario);
    }

    private EstudianteBusquedaRespuesta convertir(Usuario usuario) {

        String nombreCompleto = (
                usuario.getNombre() + " " + usuario.getApellido()
        ).trim();

        String fotoPerfil = usuario.getFotoPerfil();

        return new EstudianteBusquedaRespuesta(
                usuario.getIdUsuario(),
                nombreCompleto,
                usuario.getCodigoSis(),
                fotoPerfil != null && !fotoPerfil.isBlank()
        );
    }
}
