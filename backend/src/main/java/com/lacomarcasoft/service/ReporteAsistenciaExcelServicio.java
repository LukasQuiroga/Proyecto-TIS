package com.lacomarcasoft.service;

import com.lacomarcasoft.dto.response.ReporteAsistenciaDetalleRespuesta;
import com.lacomarcasoft.dto.response.ReporteAsistenciaRespuesta;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

@Service
public class ReporteAsistenciaExcelServicio {

    private static final ZoneId ZONA = ZoneId.of("America/La_Paz");
    private static final DateTimeFormatter FECHA =
            DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter FECHA_HORA =
            DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss");

    private final ReporteAsistenciaServicio reportes;

    public ReporteAsistenciaExcelServicio(ReporteAsistenciaServicio reportes) {
        this.reportes = reportes;
    }

    @Transactional(readOnly = true)
    public byte[] generarExcel(Long idReporte) {
        ReporteAsistenciaRespuesta reporte = reportes.obtener(idReporte);

        try (XSSFWorkbook libro = new XSSFWorkbook();
             ByteArrayOutputStream salida = new ByteArrayOutputStream()) {

            Sheet hoja = libro.createSheet("Asistencia");

            CellStyle titulo = estilo(libro, IndexedColors.DARK_BLUE, true, true);
            CellStyle encabezado = estilo(libro, IndexedColors.DARK_BLUE, true, true);
            CellStyle etiqueta = estilo(libro, IndexedColors.GREY_25_PERCENT, true, false);
            CellStyle normal = estilo(libro, IndexedColors.WHITE, false, false);

            Row filaTitulo = hoja.createRow(0);
            filaTitulo.setHeightInPoints(32);
            texto(filaTitulo, 0, "REPORTE DE ASISTENCIA", titulo);
            hoja.addMergedRegion(new CellRangeAddress(0, 0, 0, 4));

            dato(hoja, 2, "Identificador", "RPT-" + reporte.idReporte(), etiqueta, normal);
            dato(hoja, 3, "Examen", reporte.nombreExamen(), etiqueta, normal);
            dato(hoja, 4, "Asignatura", reporte.asignatura(), etiqueta, normal);
            dato(hoja, 5, "Fecha del examen",
                    reporte.fechaExamen() == null
                            ? "Sin fecha" : reporte.fechaExamen().format(FECHA),
                    etiqueta, normal);
            dato(hoja, 6, "Hora de inicio",
                    reporte.horaInicio() == null
                            ? "Sin hora" : reporte.horaInicio().toString(),
                    etiqueta, normal);
            dato(hoja, 7, "Generado por", reporte.nombreGenerador(), etiqueta, normal);
            dato(hoja, 8, "Fecha de generación",
                    formatear(reporte.fechaGeneracion()), etiqueta, normal);

            Row indicadores = hoja.createRow(10);
            texto(indicadores, 0, "TOTAL PADRÓN", encabezado);
            texto(indicadores, 2, "ASISTENTES", encabezado);
            texto(indicadores, 4, "AUSENTES", encabezado);

            Row valores = hoja.createRow(11);
            numero(valores, 0, reporte.totalPadron(), normal);
            numero(valores, 2, reporte.totalAsistentes(), normal);
            numero(valores, 4, reporte.totalAusentes(), normal);

            int filaEncabezado = 14;
            Row cabecera = hoja.createRow(filaEncabezado);
            cabecera.setHeightInPoints(28);

            String[] columnas = {
                    "N.º", "Código SIS", "Nombre completo",
                    "Estado", "Fecha y hora de ingreso"
            };

            for (int i = 0; i < columnas.length; i++) {
                texto(cabecera, i, columnas[i], encabezado);
            }

            int posicion = filaEncabezado + 1;
            int contador = 1;

            for (ReporteAsistenciaDetalleRespuesta estudiante : reporte.estudiantes()) {
                Row fila = hoja.createRow(posicion++);
                numero(fila, 0, contador++, normal);
                texto(fila, 1, estudiante.codigoEstudiante(), normal);
                texto(fila, 2, estudiante.nombreCompleto(), normal);
                texto(fila, 3,
                        "ASISTIO".equals(estudiante.estadoAsistencia())
                                ? "Asistió" : "Ausente",
                        normal);
                texto(fila, 4, formatear(estudiante.fechaHoraIngreso()), normal);
            }

            if (reporte.estudiantes().isEmpty()) {
                Row fila = hoja.createRow(posicion++);
                texto(fila, 0, "No hay estudiantes registrados", normal);
                hoja.addMergedRegion(new CellRangeAddress(
                        posicion - 1, posicion - 1, 0, 4));
            } else {
                hoja.setAutoFilter(new CellRangeAddress(
                        filaEncabezado, posicion - 1, 0, 4));
            }

            hoja.createFreezePane(0, filaEncabezado + 1);

            int[] anchos = {10, 22, 38, 18, 30};
            for (int i = 0; i < anchos.length; i++) {
                hoja.setColumnWidth(i, anchos[i] * 256);
            }

            hoja.setFitToPage(true);
            hoja.setPrintGridlines(false);

            libro.write(salida);
            return salida.toByteArray();

        } catch (IOException e) {
            throw new IllegalStateException(
                    "No se pudo generar el Excel de asistencia", e);
        }
    }

    private static CellStyle estilo(
            Workbook libro,
            IndexedColors fondo,
            boolean negrita,
            boolean blanco) {

        CellStyle estilo = libro.createCellStyle();
        estilo.setFillForegroundColor(fondo.getIndex());
        estilo.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        estilo.setVerticalAlignment(VerticalAlignment.CENTER);
        estilo.setAlignment(HorizontalAlignment.LEFT);
        estilo.setWrapText(true);

        Font fuente = libro.createFont();
        fuente.setBold(negrita);
        fuente.setColor(blanco
                ? IndexedColors.WHITE.getIndex()
                : IndexedColors.BLACK.getIndex());

        estilo.setFont(fuente);
        return estilo;
    }

    private static void texto(Row fila, int columna, String valor, CellStyle estilo) {
        Cell celda = fila.createCell(columna);
        String seguro = valor == null ? "" : valor;
        if (!seguro.isEmpty() && "=+-@".indexOf(seguro.charAt(0)) >= 0) {
            seguro = "'" + seguro;
        }
        celda.setCellValue(seguro);
        celda.setCellStyle(estilo);
    }

    private static void numero(Row fila, int columna, int valor, CellStyle estilo) {
        Cell celda = fila.createCell(columna);
        celda.setCellValue(valor);
        celda.setCellStyle(estilo);
    }

    private static void dato(
            Sheet hoja,
            int numeroFila,
            String nombre,
            String valor,
            CellStyle etiqueta,
            CellStyle normal) {

        Row fila = hoja.createRow(numeroFila);
        fila.setHeightInPoints(25);

        texto(fila, 0, nombre, etiqueta);
        hoja.addMergedRegion(new CellRangeAddress(numeroFila, numeroFila, 0, 1));

        texto(fila, 2, valor, normal);
        hoja.addMergedRegion(new CellRangeAddress(numeroFila, numeroFila, 2, 4));
    }

    private static String formatear(OffsetDateTime fecha) {
        return fecha == null
                ? "-"
                : fecha.atZoneSameInstant(ZONA).format(FECHA_HORA);
    }
}
