package com.lacomarcasoft.service;

import com.lacomarcasoft.dto.response.IngresoRegistradoRespuesta;
import com.lacomarcasoft.dto.response.CorrespondenciaExamenRespuesta;
import com.lacomarcasoft.dto.response.ValidacionHabilitacionRespuesta;
import com.lacomarcasoft.repository.ExamenRepositorio;
import com.lacomarcasoft.repository.UsuarioRepositorio;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.ArgumentMatchers;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class IngresoExamenServicioTest {

    private JdbcTemplate jdbc;
    private ExamenRepositorio examenes;
    private UsuarioRepositorio usuarios;
    private ValidacionHabilitacionIngresoServicio validacionHabilitacion;
    private AccesoExamenDocenteServicio accesoExamenDocente;
    private ComprobacionCorrespondenciaServicio correspondencia;
    private IngresoExamenServicio servicio;

    @Test
    void sincronizaDespuesDelFinSoloConHorarioYResponsableOriginales() {
        var examen = new com.lacomarcasoft.modelo.Examen();
        var inicio = OffsetDateTime.parse("2026-12-13T15:25:00-04:00");
        var fin = inicio.plusMinutes(110);
        examen.setIdExamen(5L);
        examen.setFechaExamen(inicio.toLocalDate());
        examen.setHoraInicio(inicio.plusMinutes(20).toLocalTime());
        examen.setHoraFin(fin.toLocalTime());
        var emisor = new HorarioAsistencia("prueba", java.time.Clock.fixed(inicio.toInstant(), HorarioAsistencia.ZONA));
        var firma = emisor.emitir(8L, 5L, inicio, fin);
        var receptor = new HorarioAsistencia("prueba", java.time.Clock.fixed(fin.plusHours(2).toInstant(), HorarioAsistencia.ZONA));
        assertThrows(ResponseStatusException.class, () -> receptor.validar(9L, examen, inicio, firma));
        assertThrows(ResponseStatusException.class, () -> receptor.validar(8L, examen, fin, firma));
        assertThrows(ResponseStatusException.class, () -> receptor.validar(8L, examen, inicio.minusSeconds(1), firma));
        assertThrows(ResponseStatusException.class, () -> receptor.validar(8L, examen, inicio, firma + "x"));
        assertNull(receptor.capturaPara(5L));
        receptor.validar(8L, examen, inicio, firma);
        assertEquals(inicio, receptor.capturaPara(5L));
        assertNull(receptor.capturaPara(7L));
        examen.setHoraFin(fin.plusMinutes(5).toLocalTime());
        assertThrows(ResponseStatusException.class, () -> receptor.validar(8L, examen, inicio, firma));
    }

    @BeforeEach
    void preparar() {
        jdbc = mock(JdbcTemplate.class);
        examenes = mock(ExamenRepositorio.class);
        usuarios = mock(UsuarioRepositorio.class);
        validacionHabilitacion = mock(ValidacionHabilitacionIngresoServicio.class);
        accesoExamenDocente = mock(AccesoExamenDocenteServicio.class);
        correspondencia = mock(ComprobacionCorrespondenciaServicio.class);

        servicio = new IngresoExamenServicio(
            jdbc,
            examenes,
            usuarios,
            validacionHabilitacion,
            accesoExamenDocente,
            mock(IntentoIngresoNoAutorizadoServicio.class),
            correspondencia,
            mock(IntentoFotoServicio.class),
            mock(org.springframework.context.ApplicationEventPublisher.class)
        );
    }

    private void verificarFiltro(String metodoRecibido, String metodoEsperado) {
        servicio.listarRegistrados(null, null, null, metodoRecibido);

        ArgumentCaptor<String> sql = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<Object[]> parametros =
            ArgumentCaptor.forClass(Object[].class);

        verify(jdbc).query(
            sql.capture(),
            ArgumentMatchers.<RowMapper<IngresoRegistradoRespuesta>>any(),
            parametros.capture()
        );

        assertTrue(sql.getValue().contains("ie.metodo_registro"));
        assertTrue(sql.getValue().contains("AND ie.metodo_registro = ?"));
        assertArrayEquals(new Object[]{metodoEsperado}, parametros.getValue());
    }

    @Test
    void debeFiltrarIngresosPorQr() {
        verificarFiltro("QR", "QR");
    }

    @Test
    void debeFiltrarIngresosPorCodigo() {
        verificarFiltro("CODIGO", "CODIGO");
    }

    @Test
    void debeFiltrarIngresosPorDocumento() {
        verificarFiltro("DOCUMENTO", "DOCUMENTO");
    }

    @Test
    void debeNormalizarMetodoAntesDeFiltrar() {
        verificarFiltro(" codigo ", "CODIGO");
    }

    @Test
    void debeListarTodosLosIngresosSinFiltroDeMetodo() {
        servicio.listarRegistrados(null, null, null, null);

        ArgumentCaptor<String> sql = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<Object[]> parametros =
            ArgumentCaptor.forClass(Object[].class);

        verify(jdbc).query(
            sql.capture(),
            ArgumentMatchers.<RowMapper<IngresoRegistradoRespuesta>>any(),
            parametros.capture()
        );

        assertFalse(sql.getValue().contains("AND ie.metodo_registro = ?"));
        assertArrayEquals(new Object[0], parametros.getValue());
    }

    @Test
    void debeRechazarMetodoInvalidoEnListado() {
        ResponseStatusException error = assertThrows(
            ResponseStatusException.class,
            () -> servicio.listarRegistrados(null, null, null, "MANUAL")
        );

        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        verifyNoInteractions(jdbc);
    }

    @Test
    void debeRechazarMetodoInvalidoAlRegistrar() {
        ResponseStatusException error = assertThrows(
            ResponseStatusException.class,
            () -> servicio.registrar(1L, 2L, 3L, null, "MANUAL")
        );

        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        verifyNoInteractions(jdbc);
    }

    private void verificarRegistroConMetodo(String metodo) {
        when(accesoExamenDocente.obtenerDocenteAutenticado()).thenReturn(3L);

        when(examenes.existsById(1L)).thenReturn(true);
        when(usuarios.existsById(2L)).thenReturn(true);
        when(usuarios.existsById(3L)).thenReturn(true);

        when(jdbc.queryForObject(
            anyString(),
            eq(Boolean.class),
            eq(1L)
        )).thenReturn(true);

        when(correspondencia.comprobar(1L, 2L)).thenReturn(
            new CorrespondenciaExamenRespuesta(
                1L, 2L, true, true, "Correspondencia confirmada"
            )
        );

        when(validacionHabilitacion.validar(1L, 2L)).thenReturn(
            new ValidacionHabilitacionRespuesta(
                1L, 2L, "HABILITADO", true, "", "", "Habilitado"
            )
        );

        when(jdbc.update(
            anyString(),
            eq(2L),
            eq(3L),
            eq(metodo),
            ArgumentMatchers.isNull(),
            eq(1L)
        )).thenReturn(1);

        servicio.registrar(1L, 2L, 3L, null, metodo);

        ArgumentCaptor<String> sql = ArgumentCaptor.forClass(String.class);

        verify(jdbc).update(
            sql.capture(),
            eq(2L),
            eq(3L),
            eq(metodo),
            ArgumentMatchers.isNull(),
            eq(1L)
        );

        assertTrue(sql.getValue().contains("metodo_registro"));
        assertTrue(sql.getValue().contains("FROM academico.examen_visible e"));
        assertTrue(sql.getValue().contains("horario.inicio <= statement_timestamp() AND statement_timestamp() < horario.fin"));
        assertTrue(sql.getValue().contains("t.fecha >= e.inicio AND t.fecha < e.fin"));
    }

    @Test
    void debeGuardarMetodoQrAlRegistrarIngreso() {
        verificarRegistroConMetodo("QR");
    }

    @Test
    void debeGuardarMetodoCodigoAlRegistrarIngreso() {
        verificarRegistroConMetodo("CODIGO");
    }

    @Test
    void debeGuardarMetodoDocumentoAlRegistrarIngreso() {
        verificarRegistroConMetodo("DOCUMENTO");
    }

    @Test
    void debePermitirRegistroSinMetodo() {
        verificarRegistroConMetodo(null);
    }

    @Test
    void debeGuardarMetodoYFechaDelDispositivo() {
        OffsetDateTime fechaDispositivo = OffsetDateTime.now().minusMinutes(10);

        when(accesoExamenDocente.obtenerDocenteAutenticado()).thenReturn(3L);

        when(examenes.existsById(1L)).thenReturn(true);
        when(usuarios.existsById(2L)).thenReturn(true);
        when(usuarios.existsById(3L)).thenReturn(true);

        when(jdbc.queryForObject(
            anyString(),
            eq(Boolean.class),
            eq(1L)
        )).thenReturn(true);

        when(correspondencia.comprobar(1L, 2L)).thenReturn(
            new CorrespondenciaExamenRespuesta(
                1L, 2L, true, true, "Correspondencia confirmada"
            )
        );

        when(validacionHabilitacion.validar(1L, 2L)).thenReturn(
            new ValidacionHabilitacionRespuesta(
                1L, 2L, "HABILITADO", true, "", "", "Habilitado"
            )
        );

        when(jdbc.update(
            anyString(),
            eq(2L),
            eq(3L),
            eq("QR"),
            eq(fechaDispositivo),
            eq(1L)
        )).thenReturn(1);

        servicio.registrar(1L, 2L, 3L, fechaDispositivo, "QR");

        ArgumentCaptor<String> sql = ArgumentCaptor.forClass(String.class);

        verify(jdbc).update(
            sql.capture(),
            eq(2L),
            eq(3L),
            eq("QR"),
            eq(fechaDispositivo),
            eq(1L)
        );

        assertTrue(sql.getValue().contains("fecha_hora_ingreso, metodo_registro"));
        assertTrue(sql.getValue().contains("FROM academico.examen_visible e"));
        assertTrue(sql.getValue().contains("horario.inicio <= statement_timestamp() AND statement_timestamp() < horario.fin"));
        assertTrue(sql.getValue().contains("t.fecha >= e.inicio AND t.fecha < e.fin"));
    }

    @Test
    void debeRechazarIngresoCuandoExamenFinalizo() {
        when(examenes.existsById(1L)).thenReturn(true);
        when(usuarios.existsById(2L)).thenReturn(true);

        when(jdbc.queryForObject(
            anyString(),
            eq(Boolean.class),
            eq(1L)
        )).thenReturn(false);

        ResponseStatusException error = assertThrows(
            ResponseStatusException.class,
            () -> servicio.registrar(1L, 2L, 3L, null, "QR")
        );

        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
        assertEquals(
            "El examen está inactivo o fuera de horario",
            error.getReason()
        );

        verify(jdbc, never()).update(
            anyString(),
            ArgumentMatchers.<Object>any()
        );
    }
}