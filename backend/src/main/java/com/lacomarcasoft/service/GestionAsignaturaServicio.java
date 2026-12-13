package com.lacomarcasoft.service;

import com.lacomarcasoft.dto.response.AsignaturaRespuesta;
import com.lacomarcasoft.dto.response.GrupoAsignaturaRespuesta;
import com.lacomarcasoft.modelo.Materia;
import com.lacomarcasoft.repository.AsignaturaRepositorio;
import com.lacomarcasoft.repository.MateriaRepositorio;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class GestionAsignaturaServicio {
    public record Edicion(AsignaturaRespuesta asignatura, List<GrupoAsignaturaRespuesta> grupos,
                          Long idFacultad, boolean conHistorial, boolean examenPendiente) {}

    public record GrupoNuevo(String grupo, Long idDocente) {
        public GrupoNuevo {
            grupo = grupo == null ? "" : grupo.trim().toUpperCase(Locale.ROOT);
        }
    }

    public record Cambios(@NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{1,30}") String codigo,
                          @NotBlank @Size(min = 3, max = 120) String nombre,
                          @NotNull @Min(1) @Max(10) Short semestre, @NotNull Boolean activo,
                          String descripcion, List<@NotBlank String> carreras,
                          @NotNull Map<@Positive Long, @NotNull @Positive Long> docentes,
                          List<GrupoNuevo> gruposNuevos) {
        public Cambios {
            if (gruposNuevos == null) gruposNuevos = List.of();
        }
    }

    private final JdbcTemplate jdbc;
    private final AsignaturaServicio catalogo;
    private final AsignaturaRepositorio asignaturas;
    private final MateriaRepositorio materias;
    private final AuditoriaAccionesServicio auditoria;
    private final ApplicationEventPublisher eventos;

    public GestionAsignaturaServicio(JdbcTemplate jdbc, AsignaturaServicio catalogo,
            AsignaturaRepositorio asignaturas, MateriaRepositorio materias,
            AuditoriaAccionesServicio auditoria,
            ApplicationEventPublisher eventos) {
        this.jdbc = jdbc;
        this.catalogo = catalogo;
        this.asignaturas = asignaturas;
        this.materias = materias;
        this.auditoria = auditoria;
        this.eventos = eventos;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> formulario(Long id) {
        var datos = consultar(id);
        if (datos.idFacultad() == null) {
            return Map.of("datos", datos, "docentes", catalogo.listarDocentesActivos());
        }
        var opciones = catalogo.listarDocentesPorFacultad(datos.idFacultad());
        var docentes = new ArrayList<>(opciones.docentesFacultad());
        docentes.addAll(opciones.docentesSinFacultad());
        return Map.of("datos", datos, "docentes", docentes);
    }

    private Edicion consultar(Long id) {
        var a = catalogo.obtenerPorId(id);
        var grupos = catalogo.listarGrupos(id);
        Long facultad = catalogo.facultadDe(a.carreras());
        return jdbc.queryForObject("""
            SELECT EXISTS (
                SELECT 1 FROM academico.materia m WHERE m.id_asignatura = ?
                AND (EXISTS (SELECT 1 FROM academico.examen e WHERE e.id_materia = m.id_materia)
                  OR EXISTS (SELECT 1 FROM academico.materia_estudiante me WHERE me.id_materia = m.id_materia))
            ), EXISTS (
                SELECT 1 FROM academico.examen_visible e JOIN academico.materia m USING (id_materia)
                WHERE m.id_asignatura = ? AND e.estado IN ('ACTIVO','PROGRAMADO')
                  AND e.fecha_examen + e.hora_fin > statement_timestamp() AT TIME ZONE 'America/La_Paz'
            )
            """, (rs, n) -> new Edicion(a, grupos, facultad, rs.getBoolean(1), rs.getBoolean(2)), id, id);
    }

    private void bloquear(Long id) {
        if (jdbc.queryForList("""
                SELECT id_asignatura FROM academico.asignatura
                WHERE id_asignatura = ? AND eliminado_en IS NULL FOR UPDATE
                """, Long.class, id).isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Asignatura no encontrada");
        }
        jdbc.queryForList("""
                SELECT id_materia FROM academico.materia WHERE id_asignatura = ?
                ORDER BY id_materia FOR UPDATE
                """, Long.class, id);
    }

    static void validarCambios(Edicion datos, Cambios cambio) {
        var a = datos.asignatura();
        if (cambio.nombre().trim().length() < 3) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El nombre debe tener al menos tres caracteres");
        }
        // Los clientes anteriores envían también las carreras originales.
        if (cambio.carreras() != null && (cambio.carreras().size() != a.carreras().size()
                || !cambio.carreras().containsAll(a.carreras()))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Las carreras no se pueden modificar al editar una asignatura.");
        }
        if (datos.conHistorial() && (!a.codigoAsignatura().equals(cambio.codigo())
                || !a.nombreAsignatura().equals(cambio.nombre().trim())
                || !a.semestre().equals(cambio.semestre()))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Hay inscripciones o exámenes. Conserve el código, nombre y semestre actuales.");
        }
        if (datos.examenPendiente() && !a.activo().equals(cambio.activo())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Hay exámenes en curso o programados");
        }
        if (cambio.docentes().size() != datos.grupos().size()
                || datos.grupos().stream().anyMatch(g -> !cambio.docentes().containsKey(g.idMateria()))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Revise los grupos de esta asignatura");
        }
        Set<String> nombres = new HashSet<>();
        datos.grupos().forEach(g -> nombres.add(g.grupo().trim().toUpperCase(Locale.ROOT)));
        for (var nuevo : cambio.gruposNuevos()) {
            if (nuevo == null || !nuevo.grupo().matches("[A-Z0-9]{1,20}")) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "El grupo debe tener entre 1 y 20 letras o números, sin espacios");
            }
            if (!nombres.add(nuevo.grupo())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "El grupo " + nuevo.grupo() + " ya existe en esta asignatura");
            }
            if (nuevo.idDocente() == null || nuevo.idDocente() <= 0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Seleccione un docente para el grupo " + nuevo.grupo());
            }
        }
    }

    @Transactional
    public List<Long> editar(Long id, Cambios cambio, Long actor, HttpServletRequest request) {
        bloquear(id);
        var datos = consultar(id);
        validarCambios(datos, cambio);
        var anterior = datos.asignatura();
        var a = asignaturas.findById(id).orElseThrow();
        if (Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM academico.asignatura WHERE id_asignatura <> ?
                    AND (upper(trim(codigo_asignatura)) = upper(?) OR lower(trim(nombre_asignatura)) = lower(?)))
                """, Boolean.class, id, cambio.codigo(), cambio.nombre().trim()))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ya existe una asignatura con ese código o nombre");
        }
        StringBuilder detalle = new StringBuilder("Asignatura #").append(id).append(" ").append(anterior.codigoAsignatura());
        for (var grupo : materias.listarPorAsignatura(id)) {
            Long nuevo = cambio.docentes().get(grupo.getIdMateria());
            Long previo = grupo.getDocente().getIdUsuario();
            if (!previo.equals(nuevo)) {
                grupo.setDocente(catalogo.validarDocente(nuevo, datos.idFacultad()));
                detalle.append(", grupo ").append(grupo.getGrupo()).append(" docente #")
                        .append(previo).append(" a #").append(nuevo);
            }
        }
        for (var nuevo : cambio.gruposNuevos()) {
            var docente = catalogo.validarDocente(nuevo.idDocente(), datos.idFacultad());
            Materia grupo = new Materia();
            grupo.setAsignatura(a);
            grupo.setGrupo(nuevo.grupo());
            grupo.setDocente(docente);
            materias.save(grupo);
            detalle.append(", nuevo grupo ").append(nuevo.grupo())
                    .append(" con docente #").append(nuevo.idDocente());
        }
        a.setCodigoAsignatura(cambio.codigo());
        a.setNombreAsignatura(cambio.nombre().trim());
        a.setSemestre(cambio.semestre());
        a.setActivo(cambio.activo());
        a.setDescripcion(cambio.descripcion() == null ? null : cambio.descripcion().trim());
        asignaturas.flush();
        auditoria.registrarObligatorio(actor, request, "EDITAR_ASIGNATURA", detalle.toString());
        return notificar(id);
    }

    private List<Long> notificar(Long id) {
        var ids = jdbc.queryForList("""
                SELECT e.id_examen FROM academico.examen e JOIN academico.materia m USING (id_materia)
                WHERE m.id_asignatura = ? AND e.eliminado_en IS NULL
                """, Long.class, id);
        ids.forEach(examen -> eventos.publishEvent(new AvisosHistorial.Cambio(examen)));
        return ids;
    }

    @Transactional
    public List<Long> eliminar(Long id, Long actor, HttpServletRequest request) {
        bloquear(id);
        var a = catalogo.obtenerPorId(id);
        jdbc.update("""
                UPDATE academico.asignatura SET eliminado_en = statement_timestamp(), eliminado_por = ?
                WHERE id_asignatura = ?
                """, actor, id);
        auditoria.registrarObligatorio(actor, request, "ELIMINAR_ASIGNATURA",
                "Eliminación lógica de asignatura #" + id + " " + a.codigoAsignatura() + " " + a.nombreAsignatura());
        return notificar(id);
    }
}
