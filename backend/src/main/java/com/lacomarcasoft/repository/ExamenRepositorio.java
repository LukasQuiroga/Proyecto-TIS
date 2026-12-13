package com.lacomarcasoft.repository;

import com.lacomarcasoft.modelo.Examen;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface ExamenRepositorio extends JpaRepository<Examen, Long> {

    @Query(value = "SELECT CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'", nativeQuery = true)
    LocalDateTime horaRegistroBolivia();

    @Query("""
        SELECT e
        FROM Examen e
        JOIN FETCH e.materia m
        JOIN FETCH m.asignatura
        ORDER BY e.idExamen DESC
        """)
    List<Examen> listarTodos();

    @Query("""
        SELECT e
        FROM Examen e
        JOIN FETCH e.materia m
        JOIN FETCH m.asignatura
        WHERE LOWER(e.nombreExamen) LIKE
              LOWER(CONCAT('%', :texto, '%'))
           OR LOWER(m.asignatura.nombreAsignatura) LIKE
              LOWER(CONCAT('%', :texto, '%'))
        ORDER BY e.idExamen DESC
        """)
    List<Examen> buscar(@Param("texto") String texto);

    @Query("""
        SELECT e
        FROM Examen e
        JOIN FETCH e.materia m
        JOIN FETCH m.asignatura
        WHERE m.docente.idUsuario = :idDocente
        ORDER BY e.idExamen DESC
        """)
    List<Examen> listarPorDocente(@Param("idDocente") Long idDocente);

    @Query("""
        SELECT e
        FROM Examen e
        JOIN FETCH e.materia m
        JOIN FETCH m.asignatura
        WHERE m.docente.idUsuario = :idDocente
          AND (
              LOWER(e.nombreExamen) LIKE LOWER(CONCAT('%', :texto, '%'))
              OR LOWER(m.asignatura.nombreAsignatura) LIKE LOWER(CONCAT('%', :texto, '%'))
          )
        ORDER BY e.idExamen DESC
        """)
    List<Examen> buscarPorDocente(
            @Param("idDocente") Long idDocente,
            @Param("texto") String texto
    );

    @Query("""
        SELECT COUNT(e) > 0
        FROM Examen e
        WHERE e.idExamen = :idExamen
          AND e.materia.docente.idUsuario = :idDocente
        """)
    boolean perteneceADocente(
            @Param("idExamen") Long idExamen,
            @Param("idDocente") Long idDocente
    );

    @Query("""
        SELECT e
        FROM Examen e
        JOIN FETCH e.materia m
        JOIN FETCH m.asignatura
        WHERE e.idExamen = :id
        """)
    Optional<Examen> obtenerDetalle(@Param("id") Long id);

    // El índice único también reserva los códigos de exámenes eliminados.
    @Query(value = """
        SELECT COUNT(*) > 0
        FROM academico.examen e
        WHERE UPPER(TRIM(e.codigo)) = UPPER(TRIM(:codigo))
        """, nativeQuery = true)
    boolean existeCodigo(@Param("codigo") String codigo);

    @Query(value = """
        SELECT COUNT(*) > 0
        FROM academico.examen e
        WHERE UPPER(TRIM(e.codigo)) = UPPER(TRIM(:codigo))
          AND e.id_examen <> :id
        """, nativeQuery = true)
    boolean existeCodigoExcepto(
            @Param("codigo") String codigo,
            @Param("id") Long id
    );

    @Query("""
        SELECT e
        FROM Examen e
        JOIN FETCH e.materia m
        JOIN FETCH m.asignatura
        WHERE e.materia.idMateria = :idMateria
          AND e.fechaExamen IS NOT NULL
          AND e.horaInicio IS NOT NULL
          AND e.horaFin IS NOT NULL
        ORDER BY e.fechaExamen ASC, e.horaInicio ASC
        """)
    List<Examen> listarProgramadosPorMateria(
            @Param("idMateria") Long idMateria
    );

    @Query("""
        SELECT COUNT(e) > 0
        FROM Examen e
        WHERE e.materia.idMateria = :idMateria
          AND e.tipoEvaluacion = :tipo
          AND e.gestion = :gestion
          AND (:idExamen IS NULL OR e.idExamen <> :idExamen)
        """)
    boolean existeParcialEnGestion(
            @Param("idMateria") Long idMateria,
            @Param("tipo") String tipo,
            @Param("gestion") String gestion,
            @Param("idExamen") Long idExamen
    );

    @Query("""
        SELECT COUNT(e) > 0
        FROM Examen e
        WHERE e.materia.idMateria = :idMateria
          AND e.tipoEvaluacion = :tipo
          AND e.gestion LIKE CONCAT('%/', :anio)
          AND (:idExamen IS NULL OR e.idExamen <> :idExamen)
        """)
    boolean existeParcialEnAnio(
            @Param("idMateria") Long idMateria,
            @Param("tipo") String tipo,
            @Param("anio") String anio,
            @Param("idExamen") Long idExamen
    );

    @Query("""
        SELECT e
        FROM Examen e
        JOIN e.materia m
        JOIN m.asignatura a
        WHERE e.fechaExamen = :fecha
        AND a.semestre = :semestre
        AND e.horaInicio IS NOT NULL
        AND e.horaFin IS NOT NULL
        AND (:idExamen IS NULL OR e.idExamen <> :idExamen)
        ORDER BY e.horaInicio ASC
        """)
    List<Examen> listarHorariosPorFechaYSemestre(
            @Param("fecha") LocalDate fecha,
            @Param("semestre") Short semestre,
            @Param("idExamen") Long idExamen
    );

    @Query("""
        SELECT COUNT(e) > 0
        FROM Examen e
        JOIN e.auxiliares a
        WHERE a.idUsuario = :idUsuario
        """)
    boolean existeAuxiliar(@Param("idUsuario") Long idUsuario);

    @Query("""
        SELECT COUNT(e) > 0
        FROM Examen e
        LEFT JOIN e.auxiliares a
        WHERE e.idExamen = :idExamen
          AND (
              a.idUsuario = :idUsuario
              OR (e.auxiliar IS NOT NULL AND e.auxiliar.idUsuario = :idUsuario)
          )
        """)
    boolean esAuxiliarDeExamen(
            @Param("idExamen") Long idExamen,
            @Param("idUsuario") Long idUsuario
    );
}
