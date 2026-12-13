package com.lacomarcasoft.service;

import com.lacomarcasoft.service.evento.QrExamenEnvioSolicitadoEvento;
import com.lacomarcasoft.service.evento.QrExamenEnvioSolicitadoEvento.Horario;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.web.client.RestTemplate;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class CorreoQrExamenTest {
    private Map<?, ?> preparar(Horario anterior) {
        var cliente = mock(RestTemplate.class);
        var servicio = new CorreoServicio(cliente);
        servicio.enviarQrExamen("prueba@example.org", "Ana", "Final", "ABC-123", "Programación", "2B",
                LocalDate.of(2026, 12, 19), LocalTime.of(14, 15), LocalTime.of(15, 45),
                anterior, new byte[]{1, 2, 3});
        var peticion = ArgumentCaptor.forClass(HttpEntity.class);
        verify(cliente).exchange(anyString(), eq(HttpMethod.POST), peticion.capture(), eq(String.class));
        return (Map<?, ?>) peticion.getValue().getBody();
    }

    @Test
    void identificaCambioYConservaAdjunto() {
        var correo = preparar(new Horario(LocalDate.of(2026, 12, 17), LocalTime.of(8, 15), LocalTime.of(9, 45)));
        assertEquals("Examen reprogramado: Programación - 19/12/2026 14:15", correo.get("subject"));
        String html = (String) correo.get("htmlContent");
        assertTrue(html.contains("17/12/2026 de 08:15 a 09:45"));
        assertTrue(html.contains("19/12/2026 de 14:15 a 15:45"));
        assertTrue(html.contains("Grupo 2B"));
        assertTrue(html.contains("El código QR anterior quedó inhabilitado."));
        assertTrue(html.contains("Usa únicamente el nuevo QR adjunto a este correo."));
        assertEquals(List.of(Map.of("name", "QR.png", "content", "AQID")), correo.get("attachment"));
    }

    @Test
    void envioNormalNoAnunciaCambios() {
        var correo = preparar(null);
        assertTrue(correo.get("subject").toString().startsWith("QR para el examen de"));
        assertFalse(correo.get("htmlContent").toString().contains("Horario anterior"));
        assertFalse(correo.get("htmlContent").toString().contains("inhabilitado"));
        assertNull(QrExamenEnvioSolicitadoEvento.paraEdicion(1L, true, null, null, null).anterior());
        assertNull(QrExamenEnvioSolicitadoEvento.paraEdicion(1L, false,
                LocalDate.of(2026, 12, 19), LocalTime.NOON, LocalTime.of(13, 0)).anterior());
    }
}
