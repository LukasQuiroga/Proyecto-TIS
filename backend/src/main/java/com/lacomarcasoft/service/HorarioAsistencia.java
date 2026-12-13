package com.lacomarcasoft.service;

import com.lacomarcasoft.modelo.Examen;
import java.time.LocalDateTime;
import java.time.ZoneId;

import java.time.OffsetDateTime;
import java.time.Instant;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.context.annotation.RequestScope;
import org.springframework.web.server.ResponseStatusException;

@Component
@RequestScope
public class HorarioAsistencia {
    private final java.time.Clock reloj;
    private final SecretKeySpec clave;
    private Long examenValidado;
    private OffsetDateTime captura;

    @org.springframework.beans.factory.annotation.Autowired
    public HorarioAsistencia(@Value("${jwt.secret}") String secreto) {
        this(secreto, java.time.Clock.systemUTC());
    }

    HorarioAsistencia(String secreto, java.time.Clock reloj) {
        this.reloj = reloj;
        clave = new SecretKeySpec(secreto.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
    }

    private String firmar(Long responsable, Long examen, Instant inicio, Instant fin, long emitido) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(clave);
            String datos = "asistencia-v1|" + responsable + "|" + examen + "|" + inicio + "|" + fin + "|" + emitido;
            return emitido + "." + Base64.getUrlEncoder().withoutPadding()
                    .encodeToString(mac.doFinal(datos.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.GeneralSecurityException e) {
            throw new IllegalStateException("No se pudo preparar la asistencia sin conexión", e);
        }
    }

    public String emitir(Long responsable, Long examen, OffsetDateTime inicio, OffsetDateTime fin) {
        return firmar(responsable, examen, inicio.toInstant(), fin.toInstant(), reloj.instant().toEpochMilli());
    }

    // La firma acredita que el responsable descargó este horario. La hora de captura
    // sigue siendo declarada por el dispositivo y se distingue en la auditoría.
    public void validar(Long responsable, Examen examen, OffsetDateTime fecha, String comprobante) {
        try {
            long emitido = Long.parseLong(comprobante.substring(0, comprobante.indexOf('.')));
            var inicio = examen.inicioProgramado().minusMinutes(MINUTOS_ANTES).atZone(ZONA).toInstant();
            var fin = examen.finProgramado().atZone(ZONA).toInstant();
            var esperado = firmar(responsable, examen.getIdExamen(), inicio, fin, emitido);
            if (fecha != null && !fecha.toInstant().isBefore(Instant.ofEpochMilli(emitido))
                    && !fecha.toInstant().isAfter(reloj.instant())
                    && enHorario(examen, fecha.atZoneSameInstant(ZONA).toLocalDateTime())
                    && MessageDigest.isEqual(esperado.getBytes(StandardCharsets.UTF_8),
                            comprobante.getBytes(StandardCharsets.UTF_8))) {
                examenValidado = examen.getIdExamen();
                captura = fecha;
                return;
            }
        } catch (NumberFormatException | IndexOutOfBoundsException e) {
            // Comprobante mal formado.
        }
        throw new ResponseStatusException(HttpStatus.CONFLICT, "El horario o el comprobante de asistencia sin conexión no es válido");
    }

    public OffsetDateTime capturaPara(Long examen) {
        return examen != null && examen.equals(examenValidado) ? captura : null;
    }

    static final ZoneId ZONA = ZoneId.of("America/La_Paz");
    static final int MINUTOS_ANTES = 20;

    static boolean enHorario(Examen examen, LocalDateTime ahora) {
        var inicio = examen.inicioProgramado();
        var fin = examen.finProgramado();
        return inicio != null && fin != null
                && !ahora.isBefore(inicio.minusMinutes(MINUTOS_ANTES))
                && ahora.isBefore(fin);
    }

    // El selector y el registro usan la apertura de asistencia como inicio.
    static final String HORARIOS = """
         (
             SELECT e.*, (e.fecha_examen + e.hora_inicio - make_interval(mins => %d)) AT TIME ZONE 'America/La_Paz' AS inicio,
                    (e.fecha_examen + e.hora_fin) AT TIME ZONE 'America/La_Paz' AS fin
             FROM academico.examen_visible e
             WHERE e.estado IN ('ACTIVO', 'PROGRAMADO')
         )
        """.formatted(MINUTOS_ANTES);

    static final String EXAMENES_EN_CURSO = "(SELECT horario.* FROM " + HORARIOS
            + " horario WHERE horario.inicio <= statement_timestamp() AND statement_timestamp() < horario.fin)";
}
