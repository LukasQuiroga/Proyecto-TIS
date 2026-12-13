package com.lacomarcasoft.controller;

import com.lacomarcasoft.service.ReporteExpulsadosServicio;
import com.lacomarcasoft.service.ReporteExpulsadosServicio.Reporte;
import com.lacomarcasoft.service.ReporteExpulsadosServicio.Resumen;
import com.lacomarcasoft.service.ReportePdfUtil;
import jakarta.servlet.http.HttpServletRequest;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/reportes/expulsados")
public class ReporteExpulsadosControlador {
    private final ReporteExpulsadosServicio servicio;
    private static final String[] COLUMNAS = {"Código SIS", "Estudiante", "Fecha y hora", "Motivo", "Responsable"};
    private static final DateTimeFormatter FECHA = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss")
        .withZone(ZoneId.of("America/La_Paz"));

    public ReporteExpulsadosControlador(ReporteExpulsadosServicio servicio) {
        this.servicio = servicio;
    }

    @PostMapping("/examenes/{examen}")
    public Reporte generar(@PathVariable long examen, Authentication auth, HttpServletRequest request) {
        return servicio.generar(examen, (Long) auth.getDetails(), request.getRemoteAddr());
    }

    @GetMapping("/historial")
    public List<Resumen> historial(@RequestParam(defaultValue = "") String buscar) {
        return servicio.historial(buscar);
    }

    @GetMapping("/{id}")
    public Reporte obtener(@PathVariable long id) {
        return servicio.obtener(id);
    }

    private List<String[]> filas(Reporte reporte) {
        return reporte.expulsados().stream().map(x -> new String[]{
            x.codigo(), x.estudiante(), FECHA.format(x.fecha()), x.motivo(), x.responsable()
        }).toList();
    }

    @GetMapping(value = "/{id}/pdf", produces = "application/pdf")
    public byte[] pdf(@PathVariable long id) throws IOException {
        var reporte = servicio.obtener(id);
        try (var doc = new PDDocument()) {
            var pdf = new ReportePdfUtil(doc, true);
            pdf.titulo("REPORTE DE EXPULSADOS");
            pdf.dato("Examen", reporte.nombreExamen() + " · " + reporte.codigoExamen());
            pdf.dato("Asignatura", reporte.asignatura());
            pdf.dato("Generado por", reporte.nombreGenerador() + " · " + FECHA.format(reporte.fechaGeneracion()));
            pdf.indicador("TOTAL DE EXPULSADOS", reporte.totalExpulsados());
            pdf.tabla(COLUMNAS, new float[]{80,160,115,235,170}, filas(reporte));
            return pdf.finalizar();
        }
    }

    @GetMapping(value = "/{id}/excel", produces = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    public byte[] excel(@PathVariable long id) throws IOException {
        var reporte = servicio.obtener(id);
        try (var libro = new XSSFWorkbook(); var salida = new ByteArrayOutputStream()) {
            var hoja = libro.createSheet("Expulsados");
            hoja.createRow(0).createCell(0).setCellValue("Reporte de expulsados · " + reporte.nombreExamen()
                + " · " + reporte.codigoExamen() + " · " + reporte.asignatura());
            hoja.createRow(1).createCell(0).setCellValue("Total de expulsados: " + reporte.totalExpulsados());
            var cabecera = hoja.createRow(3);
            var estilo = libro.createCellStyle();
            estilo.setWrapText(true);
            for (int i = 0; i < COLUMNAS.length; i++) {
                cabecera.createCell(i).setCellValue(COLUMNAS[i]);
                hoja.setColumnWidth(i, (i == 3 ? 60 : 30) * 256);
            }
            hoja.createFreezePane(0, 4);
            for (var fila : filas(reporte)) {
                var row = hoja.createRow(hoja.getLastRowNum() + 1);
                for (int i = 0; i < fila.length; i++) {
                    var celda = row.createCell(i);
                    celda.setCellValue(fila[i]);
                    celda.setCellStyle(estilo);
                }
            }
            libro.write(salida);
            return salida.toByteArray();
        }
    }
}
