package com.lacomarcasoft.controller;

import com.lacomarcasoft.dto.response.EstudianteBusquedaRespuesta;
import com.lacomarcasoft.service.AuxiliarExamenServicio;
import com.lacomarcasoft.service.PerfilFotoServicio;

import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/examenes/estudiantes")
public class AuxiliarExamenControlador {

    private final AuxiliarExamenServicio servicio;

    public AuxiliarExamenControlador(AuxiliarExamenServicio servicio) {
        this.servicio = servicio;
    }

    @GetMapping
    public ResponseEntity<List<EstudianteBusquedaRespuesta>> buscar(
            @RequestParam(name = "buscar", required = false) String buscar
    ) {

        return ResponseEntity.ok(
                servicio.buscarEstudiantes(buscar)
        );
    }

    @GetMapping("/{idUsuario}/foto")
    public ResponseEntity<Resource> foto(
            @PathVariable Long idUsuario
    ) {

        PerfilFotoServicio.FotoPerfil foto;

        try {
            foto = servicio.obtenerFoto(idUsuario);
        } catch (ResponseStatusException ex) {
            if (ex.getStatusCode().value()
                    == HttpStatus.NOT_FOUND.value()) {
                return ResponseEntity.noContent().build();
            }
            throw ex;
        }

        return ResponseEntity.ok()
                .contentType(
                        MediaType.parseMediaType(foto.tipoContenido())
                )
                .cacheControl(CacheControl.noStore())
                .body(foto.recurso());
    }
}
