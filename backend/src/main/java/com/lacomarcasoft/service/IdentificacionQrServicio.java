package com.lacomarcasoft.service;

import com.lacomarcasoft.modelo.QrExamenEstudiante;
import com.lacomarcasoft.modelo.Usuario;
import com.lacomarcasoft.modelo.Examen;
import java.time.LocalDateTime;
import com.lacomarcasoft.repository.QrExamenEstudianteRepositorio;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Objects;

@Service
public class IdentificacionQrServicio {

    private static final int VERSION_QR = 1;
    private static final int LONGITUD_MAXIMA_TOKEN = 8192;

    private final QrExamenEstudianteRepositorio qrRepositorio;
    private final QrExamenServicio qrExamenServicio;
    private final AccesoExamenDocenteServicio accesoExamenDocente;
    private final JdbcTemplate jdbc;

    public record CodigoQrOffline(
            Long idExamen,
            Long idEstudiante,
            String nombreEstudiante,
            String codigoQr,
            boolean asociadoAlExamen
    ) {}

    public IdentificacionQrServicio(
            QrExamenEstudianteRepositorio qrRepositorio,
            QrExamenServicio qrExamenServicio,
            AccesoExamenDocenteServicio accesoExamenDocente,
            JdbcTemplate jdbc) {
        this.qrRepositorio = qrRepositorio;
        this.qrExamenServicio = qrExamenServicio;
        this.accesoExamenDocente = accesoExamenDocente;
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public ConsultaIngresoServicio.EstudianteIdentificado identificar(
            Long idExamen,
            String token) {

        if (idExamen == null || idExamen <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Identificador de examen invalido"
            );
        }

        return resolver(idExamen, token).estudiante();
    }

    public record LecturaQr(String nombreExamen, java.time.OffsetDateTime fin, ConsultaIngresoServicio.EstudianteIdentificado estudiante) {}

    @Transactional(readOnly = true)
    public LecturaQr identificarPorToken(String token) {
        return resolver(null, token);
    }

    private LecturaQr resolver(Long idExamen, String token) {
        String tokenLimpio = token == null ? "" : token.strip();

        if (tokenLimpio.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Debe proporcionar un codigo QR"
            );
        }

        if (tokenLimpio.length() > LONGITUD_MAXIMA_TOKEN) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "El codigo QR supera la longitud permitida"
            );
        }

        if (idExamen != null) accesoExamenDocente.verificarExamenActual(idExamen);

        String hash = qrExamenServicio.calcularHash(tokenLimpio);

        QrExamenEstudiante qr = qrRepositorio.findByTokenHash(hash)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Codigo QR no registrado"
                ));

        if (idExamen == null) {
            if (qr.getExamen() == null || qr.getExamen().getIdExamen() == null) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "El QR no tiene examen asociado");
            }
            idExamen = qr.getExamen().getIdExamen();
            accesoExamenDocente.verificarExamenActual(idExamen);
        }
        if (!Boolean.FALSE.equals(qr.getRevocado())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "El codigo QR esta revocado"
            );
        }

        if (qr.getExamen() == null
                || qr.getMateria() == null
                || qr.getEstudiante() == null
                || !idExamen.equals(qr.getExamen().getIdExamen())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "El codigo QR no corresponde al examen seleccionado"
            );
        }

        if (!tokenLimpio.equals(qr.getTokenCifrado())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "El codigo QR no coincide con el registro almacenado"
            );
        }

        QrExamenServicio.ContenidoQrExamen contenido;

        try {
            contenido = qrExamenServicio.leerContenido(tokenLimpio);
        } catch (IllegalStateException e) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "El codigo QR no tiene un contenido valido",
                    e
            );
        }

        Usuario estudiante = qr.getEstudiante();

        if (contenido == null
                || contenido.version() != VERSION_QR
                || !Objects.equals(contenido.idExamen(), idExamen)
                || !Objects.equals(
                        contenido.idEstudiante(),
                        estudiante.getIdUsuario())
                || !Objects.equals(
                        contenido.idMateria(),
                        qr.getMateria().getIdMateria())
                || contenido.nonce() == null
                || contenido.nonce().isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "El contenido del codigo QR es invalido"
            );
        }

        if (!Boolean.TRUE.equals(estudiante.getActivo())
                || estudiante.getRol() == null
                || !"ESTUDIANTE".equalsIgnoreCase(
                        estudiante.getRol().getNombreRol())) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Estudiante no disponible"
            );
        }

        Examen examen = qr.getExamen();
        var fin = examen.finProgramado();
        var zona = HorarioAsistencia.ZONA;
        var captura = accesoExamenDocente.capturaPara(idExamen);
        var ahora = captura == null ? LocalDateTime.now(zona) : captura.atZoneSameInstant(zona).toLocalDateTime();
        if (!("ACTIVO".equals(examen.getEstado()) || "PROGRAMADO".equals(examen.getEstado()))
                || !HorarioAsistencia.enHorario(examen, ahora)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "El examen está inactivo o fuera de horario");
        }

        boolean asociadoAlExamen = Boolean.TRUE.equals(
                jdbc.queryForObject("""
                    SELECT EXISTS (
                        SELECT 1
                        FROM academico.examen_visible e
                        JOIN academico.materia_estudiante me
                            ON me.id_materia = e.id_materia
                        WHERE e.id_examen = ?
                          AND me.id_estudiante = ?
                    )
                    """,
                    Boolean.class,
                    idExamen,
                    estudiante.getIdUsuario()
                )
        );

        String nombreCompleto = (
                estudiante.getNombre() + " " + estudiante.getApellido()
        ).trim();

        String fotoPerfil = estudiante.getFotoPerfil();

        return new LecturaQr(qr.getExamen().getNombreExamen(), fin.atZone(zona).toOffsetDateTime(), new ConsultaIngresoServicio.EstudianteIdentificado(
                idExamen,
                estudiante.getIdUsuario(),
                estudiante.getCarnetIdentidad(),
                estudiante.getCodigoSis(),
                nombreCompleto,
                asociadoAlExamen,
                fotoPerfil != null && !fotoPerfil.isBlank()
        ));
    }

    @Transactional(readOnly = true)
    public List<CodigoQrOffline> listarCodigosOffline(Long idExamen) {
        accesoExamenDocente.verificarExamenActual(idExamen);

        return qrRepositorio.listarConDetallePorExamen(idExamen).stream()
                .filter(qr -> Boolean.FALSE.equals(qr.getRevocado()))
                .filter(qr -> qr.getEstudiante() != null
                        && Boolean.TRUE.equals(qr.getEstudiante().getActivo()))
                .filter(qr -> qr.getTokenCifrado() != null
                        && !qr.getTokenCifrado().isBlank())
                .map(qr -> new CodigoQrOffline(
                        idExamen,
                        qr.getEstudiante().getIdUsuario(),
                        (qr.getEstudiante().getNombre() + " "
                                + qr.getEstudiante().getApellido()).trim(),
                        qr.getTokenCifrado(),
                        Boolean.TRUE.equals(jdbc.queryForObject("""
                            SELECT EXISTS (
                                SELECT 1
                                FROM academico.examen_visible e
                                JOIN academico.materia_estudiante me
                                    ON me.id_materia = e.id_materia
                                WHERE e.id_examen = ?
                                  AND me.id_estudiante = ?
                            )
                            """,
                            Boolean.class,
                            idExamen,
                            qr.getEstudiante().getIdUsuario()
                        ))
                ))
                .toList();
    }
}
