package com.lacomarcasoft.dto.response;

import java.util.List;

public record HabilitacionPaginaRespuesta(
    List<HabilitacionRespuesta> estudiantes,
    int pagina,
    int tamano,
    long totalFiltrados,
    int totalPaginas,
    long totalEstudiantes,
    long habilitados,
    long inhabilitados
) {}