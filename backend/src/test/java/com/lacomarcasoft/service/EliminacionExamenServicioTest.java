package com.lacomarcasoft.service;

import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

class EliminacionExamenServicioTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final AuditoriaAccionesServicio auditoria = mock(AuditoriaAccionesServicio.class);
    private final ApplicationEventPublisher eventos = mock(ApplicationEventPublisher.class);
    private final HttpServletRequest request = mock(HttpServletRequest.class);
    private final EliminacionExamenServicio servicio = new EliminacionExamenServicio(jdbc, auditoria, eventos);

    @Test
    void sinDocenteNoAccedeALosDatos() {
        assertThrows(ResponseStatusException.class, () -> servicio.eliminar(7L, null, request));
        verifyNoInteractions(jdbc, auditoria, eventos);
    }

    @Test
    void ajenoOYaEliminadoNoSeModifica() {
        assertThrows(ResponseStatusException.class, () -> servicio.eliminar(7L, 3L, request));
        verify(jdbc).queryForList(contains("m.id_docente = ? AND e.eliminado_en IS NULL"), eq(7L), eq(3L));
        verifyNoMoreInteractions(jdbc);
        verifyNoInteractions(auditoria, eventos);
    }

    @Test
    void conservaRelacionesYRegistraAuditoria() {
        when(jdbc.queryForList(anyString(), eq(7L), eq(3L)))
                .thenReturn(List.of(Map.of("nombre_examen", "Parcial", "codigo", "ABC-123")));
        servicio.eliminar(7L, 3L, request);
        verify(jdbc).queryForList(contains("FOR UPDATE"), eq(7L), eq(3L));
        verify(jdbc).update(contains("UPDATE academico.examen SET eliminado_en"), eq(3L), eq(7L));
        verifyNoMoreInteractions(jdbc);
        verify(auditoria).registrarObligatorio(eq(3L), eq(request), eq("ELIMINAR_EXAMEN"), contains("#7 Parcial (ABC-123)"));
        verify(eventos).publishEvent(new AvisosHistorial.Cambio(7L));
    }
}
