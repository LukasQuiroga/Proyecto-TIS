package com.lacomarcasoft.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class EstadoAutomaticoExamenServicio {

    private final JdbcTemplate jdbc;

    public EstadoAutomaticoExamenServicio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Scheduled(cron = "0 * * * * *", zone = "America/La_Paz")
    @Transactional
    public void finalizarExamenes() {
        jdbc.update("""
                UPDATE academico.examen_visible
                SET estado = 'INACTIVO'
                WHERE estado = 'ACTIVO'
                  AND fecha_examen IS NOT NULL
                  AND hora_fin IS NOT NULL
                  AND (fecha_examen + hora_fin) <=
                      (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')
                """);
    }
}
