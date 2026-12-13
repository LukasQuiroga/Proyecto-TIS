package com.lacomarcasoft.controller;

import com.lacomarcasoft.service.AccesoExamenDocenteServicio;
import com.lacomarcasoft.service.PerfilFotoServicio;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/ingresos/examenes/identificar-codigo")
public class IdentificacionCodigoControlador {

    private static final int LONGITUD_MAXIMA = 30;

    private static final Pattern FORMATO =
        Pattern.compile("^[0-9]+$");

    private static final String FILTRO_AUXILIAR = """
        AND (
            EXISTS (
                SELECT 1
                FROM academico.examen_auxiliar ea
                JOIN academico.examen_visible e
                    ON e.id_examen = ea.id_examen
                JOIN academico.materia_estudiante me
                    ON me.id_materia = e.id_materia
                WHERE ea.id_usuario = ?
                  AND me.id_estudiante = u.id_usuario
            )
            OR EXISTS (
                SELECT 1
                FROM academico.examen_visible e2
                JOIN academico.materia_estudiante me2
                    ON me2.id_materia = e2.id_materia
                WHERE e2.id_auxiliar = ?
                  AND me2.id_estudiante = u.id_usuario
            )
        )
        """;

    private final JdbcTemplate jdbc;
    private final AccesoExamenDocenteServicio accesoDocente;
    private final PerfilFotoServicio fotos;

    public record EstudianteIdentificadoCodigo(
            Long idEstudiante,
            String documentoIdentidad,
            String codigoUniversitario,
            String nombreEstudiante,
            String correo,
            boolean tieneFoto
    ) {}

    public IdentificacionCodigoControlador(
            JdbcTemplate jdbc,
            AccesoExamenDocenteServicio accesoDocente,
            PerfilFotoServicio fotos) {

        this.jdbc = jdbc;
        this.accesoDocente = accesoDocente;
        this.fotos = fotos;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public EstudianteIdentificadoCodigo identificar(
            @RequestParam String codigo) {

        Long idUsuario = accesoDocente.obtenerResponsableControlIngreso();
        boolean esDocente = accesoDocente.esDocenteAutenticado();

        String codigoLimpio = validarCodigo(codigo);

        String sql = """
                    SELECT
                        u.id_usuario,
                        u.carnet_identidad,
                        u.codigo_sis,
                        TRIM(CONCAT(u.nombre, ' ', u.apellido))
                            AS nombre_estudiante,
                        u.correo,
                        u.foto_perfil
                    FROM seguridad.usuario u
                    JOIN seguridad.rol r
                        ON r.id_rol = u.id_rol
                    WHERE u.codigo_sis = ?
                      AND u.activo = TRUE
                      AND UPPER(r.nombre_rol) = 'ESTUDIANTE'
                    """
                + (esDocente ? "" : FILTRO_AUXILIAR)
                + " LIMIT 2";

        List<Object> parametros = new ArrayList<>();
        parametros.add(codigoLimpio);
        if (!esDocente) {
            parametros.add(idUsuario);
            parametros.add(idUsuario);
        }

        List<EstudianteIdentificadoCodigo> estudiantes =
                jdbc.query(sql, (rs, fila) -> {

                    String foto =
                            rs.getString("foto_perfil");

                    return new EstudianteIdentificadoCodigo(
                            rs.getLong("id_usuario"),
                            rs.getString("carnet_identidad"),
                            rs.getString("codigo_sis"),
                            rs.getString("nombre_estudiante"),
                            rs.getString("correo"),
                            foto != null && !foto.isBlank()
                    );

                }, parametros.toArray());

        if (estudiantes.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Estudiante no encontrado"
            );
        }

        if (estudiantes.size() > 1) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Codigo universitario duplicado"
            );
        }

        return estudiantes.get(0);
    }

    @GetMapping("/{idEstudiante}/foto")
    @Transactional(readOnly = true)
    public ResponseEntity<Resource> obtenerFoto(
            @PathVariable Long idEstudiante,
            @RequestParam String codigo) {

        Long idUsuario = accesoDocente.obtenerResponsableControlIngreso();
        boolean esDocente = accesoDocente.esDocenteAutenticado();

        String codigoLimpio = validarCodigo(codigo);

        if (idEstudiante == null || idEstudiante <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Identificador de estudiante invalido"
            );
        }

        String sql = """
                SELECT EXISTS (
                    SELECT 1
                    FROM seguridad.usuario u
                    JOIN seguridad.rol r
                        ON r.id_rol = u.id_rol
                    WHERE u.id_usuario = ?
                      AND u.codigo_sis = ?
                      AND u.activo = TRUE
                      AND UPPER(r.nombre_rol) = 'ESTUDIANTE'
                    """
                + (esDocente ? "" : FILTRO_AUXILIAR)
                + "\n)";

        List<Object> parametros = new ArrayList<>();
        parametros.add(idEstudiante);
        parametros.add(codigoLimpio);
        if (!esDocente) {
            parametros.add(idUsuario);
            parametros.add(idUsuario);
        }

        Boolean coincide = jdbc.queryForObject(
                sql,
                Boolean.class,
                parametros.toArray()
        );

        if (!Boolean.TRUE.equals(coincide)) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Estudiante no encontrado"
            );
        }

        PerfilFotoServicio.FotoPerfil foto =
                fotos.consultar(idEstudiante);

        return ResponseEntity.ok()
                .contentType(
                        MediaType.parseMediaType(
                                foto.tipoContenido()
                        )
                )
                .cacheControl(CacheControl.noStore())
                .body(foto.recurso());
    }

    private String validarCodigo(String codigo) {

        String limpio =
                codigo == null ? "" : codigo.strip();

        if (limpio.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Debe ingresar un codigo universitario"
            );
        }

        if (limpio.length() > LONGITUD_MAXIMA
                || !FORMATO.matcher(limpio).matches()) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Formato de codigo universitario invalido"
            );
        }

        return limpio;
    }
}