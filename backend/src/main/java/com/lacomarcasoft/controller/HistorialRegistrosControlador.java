package com.lacomarcasoft.controller;

import java.io.IOException;
import java.util.List;
import java.util.stream.Collectors;
import org.springframework.http.MediaType;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import com.lacomarcasoft.service.AvisosHistorial;
import com.lacomarcasoft.service.HistorialRegistrosServicio;

@RestController
@RequestMapping("/api/ingresos/historial")
public class HistorialRegistrosControlador {
    private final HistorialRegistrosServicio historial;
    private final AvisosHistorial avisos;
    public HistorialRegistrosControlador(HistorialRegistrosServicio historial, AvisosHistorial avisos) {
        this.historial = historial;
        this.avisos = avisos;
    }

    private boolean tiene(Authentication auth, String autoridad) {
        return auth.getAuthorities().stream().anyMatch(a -> autoridad.equals(a.getAuthority()));
    }
    private Long docente(Authentication auth) {
        if (auth == null || !(auth.getDetails() instanceof Long usuario))
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        if (tiene(auth,"ROLE_DOCENTE")) return usuario;
        if (tiene(auth,"GENERAR_REPORTES")) return null;
        throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    }

    @GetMapping("/examenes")
    public List<HistorialRegistrosServicio.Examen> examenes(Authentication auth) {
        return historial.examenes(docente(auth));
    }

    @GetMapping
    public HistorialRegistrosServicio.Pagina listar(Authentication auth,
            @RequestParam(required=false) Long idExamen, @RequestParam(defaultValue="") String q,
            @RequestParam(defaultValue="Todos") String tipo, @RequestParam(defaultValue="false") boolean duplicados,
            @RequestParam(defaultValue="1") int pagina) {
        Long docente = docente(auth);
        return historial.listar(docente, docente != null || tiene(auth,"ROLE_ADMINISTRADOR"),
                idExamen, q, tipo, duplicados, pagina);
    }

    @GetMapping(value="/eventos", produces=MediaType.TEXT_EVENT_STREAM_VALUE)
    public ResponseEntity<SseEmitter> eventos(Authentication auth, @RequestParam(required=false) Long idExamen)
            throws IOException {
        var permitidos = examenes(auth).stream().map(HistorialRegistrosServicio.Examen::id)
                .filter(id -> idExamen == null || id.equals(idExamen)).collect(Collectors.toSet());
        return ResponseEntity.ok().header("X-Accel-Buffering","no").header("Cache-Control","no-store")
                .body(avisos.suscribir(permitidos));
    }
}
