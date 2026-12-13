package com.lacomarcasoft.service;

import java.io.IOException;
import java.util.Set;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@Service
public class AvisosHistorial {
    public record Cambio(long examen, boolean incidenteNuevo) {
        public Cambio(long examen) {
            this(examen, false);
        }
    }
    private record Suscripcion(Set<Long> examenes, SseEmitter canal, Set<String> pendientes) {}
    private final List<Suscripcion> suscripciones = new CopyOnWriteArrayList<>();

    public SseEmitter suscribir(Set<Long> examenes) throws IOException {
        var canal = new SseEmitter(60_000L);
        var suscripcion = new Suscripcion(Set.copyOf(examenes), canal, ConcurrentHashMap.newKeySet());
        suscripciones.add(suscripcion);
        canal.onCompletion(() -> suscripciones.remove(suscripcion));
        canal.onTimeout(() -> { suscripciones.remove(suscripcion); canal.complete(); });
        canal.onError(error -> suscripciones.remove(suscripcion));
        try {
            canal.send(SseEmitter.event().data("conectado"));
        } catch (IOException | IllegalStateException ex) {
            suscripciones.remove(suscripcion);
            throw ex;
        }
        return canal;
    }

    @TransactionalEventListener
    public void confirmar(Cambio cambio) {
        for (var s : suscripciones) {
            if (s.examenes().contains(cambio.examen())) {
                s.pendientes().add(cambio.incidenteNuevo() ? "incidente:" + cambio.examen() : "cambio");
            }
        }
    }

    @Scheduled(fixedDelay = 500)
    public void enviarCambios() {
        for (var s : suscripciones) {
            if (s.pendientes().isEmpty()) continue;
            try {
                for (String aviso : s.pendientes()) {
                    if (s.pendientes().remove(aviso)) s.canal().send(SseEmitter.event().data(aviso));
                }
            } catch (IOException | IllegalStateException ex) {
                suscripciones.remove(s);
                s.canal().completeWithError(ex);
            }
        }
    }
}
