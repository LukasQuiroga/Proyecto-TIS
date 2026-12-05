package com.lacomarcasoft.controller;

import com.lacomarcasoft.dto.response.ReporteAsistenciaExamenRespuesta;
import com.lacomarcasoft.dto.response.ReporteAsistenciaHistorialRespuesta;
import com.lacomarcasoft.dto.response.ReporteAsistenciaRespuesta;
import com.lacomarcasoft.dto.response.ReporteAusentesHistorialRespuesta;
import com.lacomarcasoft.dto.response.ReporteAusentesRespuesta;
import com.lacomarcasoft.service.ReporteAsistenciaServicio;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import com.lacomarcasoft.service.ReporteAsistenciaExcelServicio;
import com.lacomarcasoft.service.ReporteAsistenciaPdfServicio;
import com.lacomarcasoft.service.ReporteAusentesExcelServicio;
import com.lacomarcasoft.service.ReporteAusentesPdfServicio;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/reportes/asistencia")
public class ReporteAsistenciaControlador {

    private final ReporteAsistenciaServicio servicio;
    private final ReporteAsistenciaExcelServicio excelServicio;
    private final ReporteAsistenciaPdfServicio pdfServicio;
    private final ReporteAusentesExcelServicio ausentesExcelServicio;
    private final ReporteAusentesPdfServicio ausentesPdfServicio;

    public ReporteAsistenciaControlador(
            ReporteAsistenciaServicio servicio,
            ReporteAsistenciaExcelServicio excelServicio,
            ReporteAsistenciaPdfServicio pdfServicio,
            ReporteAusentesExcelServicio ausentesExcelServicio,
            ReporteAusentesPdfServicio ausentesPdfServicio) {

        this.servicio = servicio;
        this.excelServicio = excelServicio;
        this.pdfServicio = pdfServicio;
        this.ausentesExcelServicio = ausentesExcelServicio;
        this.ausentesPdfServicio = ausentesPdfServicio;
    }

    @GetMapping("/examenes")
    public List<ReporteAsistenciaExamenRespuesta> listarExamenes(
            @RequestParam(required = false) String buscar,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fecha) {
        return servicio.listarExamenes(buscar, fecha);
    }

    @GetMapping("/ausentes/examenes/{idExamen}")
    public ReporteAusentesRespuesta consultarAusentes(@PathVariable Long idExamen) {
        return servicio.consultarAusentes(idExamen);
    }

    @PostMapping("/ausentes/examenes/{idExamen}")
    public ReporteAusentesRespuesta generarAusentes(
            @PathVariable Long idExamen,
            Authentication authentication,
            HttpServletRequest request) {
        Long idGenerador = authentication != null && authentication.getDetails() instanceof Long id
                ? id : null;
        return servicio.generarAusentes(idExamen, idGenerador, obtenerIp(request));
    }

    @GetMapping("/ausentes/historial")
    public List<ReporteAusentesHistorialRespuesta> historialAusentes(
            @RequestParam(required = false) String buscar) {
        return servicio.historialAusentes(buscar);
    }

    @GetMapping("/ausentes/{idReporte}")
    public ReporteAusentesRespuesta obtenerAusentes(@PathVariable Long idReporte) {
        return servicio.obtenerAusentes(idReporte);
    }

    @PostMapping("/examenes/{idExamen}")
    public ReporteAsistenciaRespuesta generar(
            @PathVariable Long idExamen,
            Authentication authentication,
            HttpServletRequest request) {
        Long idGenerador = authentication != null && authentication.getDetails() instanceof Long id
                ? id : null;
        return servicio.generar(idExamen, idGenerador, obtenerIp(request));
    }

    @GetMapping("/historial")
    public List<ReporteAsistenciaHistorialRespuesta> historial(
            @RequestParam(required = false) String buscar) {
        return servicio.historial(buscar);
    }

    @GetMapping("/{idReporte}")
    public ReporteAsistenciaRespuesta obtener(@PathVariable Long idReporte) {
        return servicio.obtener(idReporte);
    }

    @GetMapping(value = "/{idReporte}/descarga", produces = "text/csv")
    public ResponseEntity<byte[]> descargar(@PathVariable Long idReporte) {
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("text/csv;charset=UTF-8"))
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"reporte-asistencia-" + idReporte + ".csv\"")
                .body(servicio.descargarCsv(idReporte));
    }

    @GetMapping(
            value = "/{idReporte}/excel",
            produces = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    public ResponseEntity<byte[]> descargarExcel(@PathVariable Long idReporte) {
        byte[] archivo = excelServicio.generarExcel(idReporte);

        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .header(
                        HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"reporte-asistencia-" + idReporte + ".xlsx\""
                )
                .contentLength(archivo.length)
                .body(archivo);
    }

    @GetMapping(
            value = "/{idReporte}/pdf",
            produces = MediaType.APPLICATION_PDF_VALUE
    )
    public ResponseEntity<byte[]> descargarPdf(@PathVariable Long idReporte) {
        byte[] archivo = pdfServicio.generarPdf(idReporte);

        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(
                        HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"reporte-asistencia-" + idReporte + ".pdf\""
                )
                .contentLength(archivo.length)
                .body(archivo);
    }

    @GetMapping(
            value = "/ausentes/{idReporte}/excel",
            produces = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    public ResponseEntity<byte[]> descargarAusentesExcel(
            @PathVariable Long idReporte) {

        byte[] archivo = ausentesExcelServicio.generarExcel(idReporte);

        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                ))
                .header(
                        HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"reporte-ausentes-"
                                + idReporte + ".xlsx\""
                )
                .contentLength(archivo.length)
                .body(archivo);
    }

    @GetMapping(
            value = "/ausentes/{idReporte}/pdf",
            produces = MediaType.APPLICATION_PDF_VALUE
    )
    public ResponseEntity<byte[]> descargarAusentesPdf(
            @PathVariable Long idReporte) {

        byte[] archivo = ausentesPdfServicio.generarPdf(idReporte);

        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(
                        HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"reporte-ausentes-"
                                + idReporte + ".pdf\""
                )
                .contentLength(archivo.length)
                .body(archivo);
    }

    private String obtenerIp(HttpServletRequest request) {
        String ip = request.getHeader("X-Forwarded-For");
        if (ip != null && !ip.isBlank()) {
            return ip.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
