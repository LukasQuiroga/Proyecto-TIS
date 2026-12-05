package com.lacomarcasoft.service;

import com.lacomarcasoft.dto.response.ReporteAsistenciaDetalleRespuesta;
import com.lacomarcasoft.dto.response.ReporteAusentesRespuesta;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.format.DateTimeFormatter;

@Service
public class ReporteAusentesExcelServicio {

    private static final DateTimeFormatter FECHA =
            DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private static final DateTimeFormatter HORA =
            DateTimeFormatter.ofPattern("HH:mm");

    private final ReporteAsistenciaServicio reportes;

    public ReporteAusentesExcelServicio(ReporteAsistenciaServicio reportes) {
        this.reportes = reportes;
    }

    @Transactional(readOnly = true)
    public byte[] generarExcel(Long idReporte) {
        ReporteAusentesRespuesta reporte = reportes.obtenerAusentes(idReporte);

        try (XSSFWorkbook libro = new XSSFWorkbook();
             ByteArrayOutputStream salida = new ByteArrayOutputStream()) {

            Sheet hoja = libro.createSheet("Ausentes");

            CellStyle titulo = estilo(libro, IndexedColors.DARK_BLUE, true, true);
            CellStyle encabezado = estilo(libro, IndexedColors.DARK_BLUE, true, true);
            CellStyle etiqueta = estilo(libro, IndexedColors.GREY_25_PERCENT, true, false);
            CellStyle normal = estilo(libro, IndexedColors.WHITE, false, false);

            Row filaTitulo = hoja.createRow(0);
            filaTitulo.setHeightInPoints(32);
            texto(filaTitulo, 0, "REPORTE DE AUSENTES", titulo);
            hoja.addMergedRegion(new CellRangeAddress(0, 0, 0, 3));

            dato(hoja, 2, "Identificador", "RPT-" + idReporte, etiqueta, normal);
            dato(hoja, 3, "Código del examen", reporte.codigoExamen(), etiqueta, normal);
            dato(hoja, 4, "Examen", reporte.nombreExamen(), etiqueta, normal);
            dato(hoja, 5, "Asignatura", reporte.asignatura(), etiqueta, normal);
            dato(hoja, 6, "Fecha del examen",
                    reporte.fechaExamen() == null
                            ? "Sin fecha"
                            : reporte.fechaExamen().format(FECHA),
                    etiqueta, normal);
            dato(hoja, 7, "Hora de inicio",
                    reporte.horaInicio() == null
                            ? "Sin hora"
                            : reporte.horaInicio().format(HORA),
                    etiqueta, normal);

            Row indicadores = hoja.createRow(9);
            texto(indicadores, 0, "TOTAL PADRÓN", encabezado);
            texto(indicadores, 1, "ASISTENTES", encabezado);
            texto(indicadores, 2, "AUSENTES", encabezado);

            Row valores = hoja.createRow(10);
            numero(valores, 0, reporte.totalPadron(), normal);
            numero(valores, 1, reporte.totalAsistentes(), normal);
            numero(valores, 2, reporte.totalAusentes(), normal);

            int filaEncabezado = 13;
            Row cabecera = hoja.createRow(filaEncabezado);
            cabecera.setHeightInPoints(28);

            String[] columnas = {
                    "N.º", "Código SIS", "Nombre completo", "Estado"
            };

            for (int i = 0; i < columnas.length; i++) {
                texto(cabecera, i, columnas[i], encabezado);
            }

            int posicion = filaEncabezado + 1;
            int contador = 1;

            for (ReporteAsistenciaDetalleRespuesta estudiante
                    : reporte.estudiantesAusentes()) {
                Row fila = hoja.createRow(posicion++);
                numero(fila, 0, contador++, normal);
                texto(fila, 1, estudiante.codigoEstudiante(), normal);
                texto(fila, 2, estudiante.nombreCompleto(), normal);
                texto(fila, 3, "Ausente", normal);
            }

            if (reporte.estudiantesAusentes().isEmpty()) {
                Row fila = hoja.createRow(posicion);
                texto(fila, 0, "No hay estudiantes ausentes", normal);
                hoja.addMergedRegion(new CellRangeAddress(
                        posicion, posicion, 0, 3));
            } else {
                hoja.setAutoFilter(new CellRangeAddress(
                        filaEncabezado, posicion - 1, 0, 3));
            }

            hoja.createFreezePane(0, filaEncabezado + 1);

            int[] anchos = {12, 24, 42, 20};
            for (int i = 0; i < anchos.length; i++) {
                hoja.setColumnWidth(i, anchos[i] * 256);
            }

            hoja.setFitToPage(true);
            hoja.setPrintGridlines(false);

            libro.write(salida);
            return salida.toByteArray();

        } catch (IOException e) {
            throw new IllegalStateException(
                    "No se pudo generar el Excel de ausentes", e);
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

    private static void texto(
            Row fila,
            int columna,
            String valor,
            CellStyle estilo) {

        Cell celda = fila.createCell(columna);
        String seguro = valor == null ? "" : valor;

        if (!seguro.isEmpty() && "=+-@".indexOf(seguro.charAt(0)) >= 0) {
            seguro = "'" + seguro;
        }

        celda.setCellValue(seguro);
        celda.setCellStyle(estilo);
    }

    private static void numero(
            Row fila,
            int columna,
            int valor,
            CellStyle estilo) {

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
        hoja.addMergedRegion(
                new CellRangeAddress(numeroFila, numeroFila, 0, 1));

        texto(fila, 2, valor, normal);
        hoja.addMergedRegion(
                new CellRangeAddress(numeroFila, numeroFila, 2, 3));
    }
}
