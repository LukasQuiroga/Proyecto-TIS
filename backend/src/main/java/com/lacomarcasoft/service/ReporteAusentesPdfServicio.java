package com.lacomarcasoft.service;

import com.lacomarcasoft.dto.response.ReporteAsistenciaDetalleRespuesta;
import com.lacomarcasoft.dto.response.ReporteAusentesRespuesta;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

@Service
public class ReporteAusentesPdfServicio {

    private static final DateTimeFormatter FECHA =
            DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private static final DateTimeFormatter HORA =
            DateTimeFormatter.ofPattern("HH:mm");

    private final ReporteAsistenciaServicio reportes;

    public ReporteAusentesPdfServicio(ReporteAsistenciaServicio reportes) {
        this.reportes = reportes;
    }

    @Transactional(readOnly = true)
    public byte[] generarPdf(Long idReporte) {
        ReporteAusentesRespuesta reporte = reportes.obtenerAusentes(idReporte);

        try (PDDocument documento = new PDDocument()) {
            ReportePdfUtil pdf = new ReportePdfUtil(documento, false);

            pdf.titulo("REPORTE DE AUSENTES");
            pdf.dato("Identificador", "RPT-" + idReporte);
            pdf.dato("Código del examen", reporte.codigoExamen());
            pdf.dato("Examen", reporte.nombreExamen());
            pdf.dato("Asignatura", reporte.asignatura());

            pdf.dato(
                    "Fecha del examen",
                    reporte.fechaExamen() == null
                            ? "Sin fecha"
                            : reporte.fechaExamen().format(FECHA)
            );

            pdf.dato(
                    "Hora de inicio",
                    reporte.horaInicio() == null
                            ? "Sin hora"
                            : reporte.horaInicio().format(HORA)
            );

            pdf.indicador("TOTAL DEL PADRÓN", reporte.totalPadron());
            pdf.indicador("TOTAL DE ASISTENTES", reporte.totalAsistentes());
            pdf.indicador("TOTAL DE AUSENTES", reporte.totalAusentes());

            pdf.seccion("Estudiantes ausentes");

            String[] encabezados = {
                    "N.º",
                    "Código SIS",
                    "Nombre completo",
                    "Estado"
            };

            float[] anchos = {
                    45,
                    120,
                    255,
                    95
            };

            List<String[]> filas = new ArrayList<>();
            int numero = 1;

            for (ReporteAsistenciaDetalleRespuesta estudiante
                    : reporte.estudiantesAusentes()) {

                filas.add(new String[]{
                        String.valueOf(numero++),
                        estudiante.codigoEstudiante(),
                        estudiante.nombreCompleto(),
                        "Ausente"
                });
            }

            pdf.tabla(encabezados, anchos, filas);

            return pdf.finalizar();

        } catch (IOException e) {
            throw new IllegalStateException(
                    "No se pudo generar el PDF de ausentes", e);
        }
    }
}
