package com.lacomarcasoft.service;

import com.lacomarcasoft.dto.response.ReporteAsistenciaDetalleRespuesta;
import com.lacomarcasoft.dto.response.ReporteAsistenciaRespuesta;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

@Service
public class ReporteAsistenciaPdfServicio {

    private static final ZoneId ZONA = ZoneId.of("America/La_Paz");
    private static final DateTimeFormatter FECHA =
            DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter FECHA_HORA =
            DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss");

    private final ReporteAsistenciaServicio reportes;

    public ReporteAsistenciaPdfServicio(ReporteAsistenciaServicio reportes) {
        this.reportes = reportes;
    }

    @Transactional(readOnly = true)
    public byte[] generarPdf(Long idReporte) {
        ReporteAsistenciaRespuesta reporte = reportes.obtener(idReporte);

        try (PDDocument documento = new PDDocument()) {
            ReportePdfUtil pdf = new ReportePdfUtil(documento, false);

            pdf.titulo("REPORTE DE ASISTENCIA");
            pdf.dato("Identificador", "RPT-" + reporte.idReporte());
            pdf.dato("Examen", reporte.nombreExamen());
            pdf.dato("Asignatura", reporte.asignatura());
            pdf.dato("Fecha del examen",
                    reporte.fechaExamen() == null
                            ? "Sin fecha" : reporte.fechaExamen().format(FECHA));
            pdf.dato("Hora de inicio",
                    reporte.horaInicio() == null
                            ? "Sin hora" : reporte.horaInicio().toString());
            pdf.dato("Generado por", reporte.nombreGenerador());
            pdf.dato("Fecha de generación", formatear(reporte.fechaGeneracion()));

            pdf.indicador("TOTAL DE ESTUDIANTES", reporte.totalPadron());
            pdf.indicador("TOTAL DE ASISTENTES", reporte.totalAsistentes());
            pdf.indicador("TOTAL DE AUSENTES", reporte.totalAusentes());

            pdf.seccion("Detalle de asistencia");

            String[] encabezados = {
                    "N.º", "Código SIS", "Nombre completo",
                    "Estado", "Fecha y hora de ingreso"
            };

            float[] anchos = {32, 82, 155, 65, 181};

            List<String[]> filas = new ArrayList<>();
            int numero = 1;

            for (ReporteAsistenciaDetalleRespuesta estudiante : reporte.estudiantes()) {
                filas.add(new String[]{
                        String.valueOf(numero++),
                        estudiante.codigoEstudiante(),
                        estudiante.nombreCompleto(),
                        "ASISTIO".equals(estudiante.estadoAsistencia())
                                ? "Asistió" : "Ausente",
                        formatear(estudiante.fechaHoraIngreso())
                });
            }

            pdf.tabla(encabezados, anchos, filas);

            return pdf.finalizar();

        } catch (IOException e) {
            throw new IllegalStateException(
                    "No se pudo generar el PDF de asistencia", e);
        }
    }

    private static String formatear(OffsetDateTime fecha) {
        return fecha == null
                ? "-"
                : fecha.atZoneSameInstant(ZONA).format(FECHA_HORA);
    }
}
