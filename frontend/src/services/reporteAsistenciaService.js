import api from "./api";

export function mensajeErrorReporte(error, mensaje) {
  if (error.isOfflineQueued)
    return "Solicitud guardada en el dispositivo. Consulta el historial cuando se sincronice.";
  const estado = error.response?.status;
  if (estado === 401) return "Tu sesión terminó. Inicia sesión nuevamente.";
  if (estado === 403) return "No tienes permiso para consultar este reporte.";
  if (estado === 404) return "El examen o reporte ya no está disponible.";
  if (estado === 400)
    return "Revisa el texto de búsqueda y la fecha seleccionada.";
  return mensaje + " Vuelve a intentarlo en unos momentos.";
}

export async function listarExamenesParaReporte(filtros = {}) {
  const params = {};
  if (filtros.buscar?.trim()) params.buscar = filtros.buscar.trim();
  if (filtros.fecha) params.fecha = filtros.fecha;
  const { data } = await api.get("/reportes/asistencia/examenes", { params });
  return data;
}

export async function generarReporteAsistencia(idExamen) {
  const { data } = await api.post(`/reportes/asistencia/examenes/${idExamen}`);
  return data;
}

export async function listarHistorialReportes(buscar = "") {
  const { data } = await api.get("/reportes/asistencia/historial", {
    params: buscar.trim() ? { buscar: buscar.trim() } : {},
  });
  return data;
}

export async function obtenerReporteAsistencia(idReporte) {
  const { data } = await api.get(`/reportes/asistencia/${idReporte}`);
  return data;
}

export async function descargarReporteAsistencia(idReporte) {
  const { data } = await api.get(`/reportes/asistencia/${idReporte}/descarga`, {
    responseType: "blob",
  });
  return data;
}

export async function consultarReporteAusentes(idExamen) {
  const { data } = await api.get(
    `/reportes/asistencia/ausentes/examenes/${idExamen}`,
  );
  return data;
}

export async function generarReporteAusentes(idExamen) {
  const { data } = await api.post(
    `/reportes/asistencia/ausentes/examenes/${idExamen}`,
  );
  return data;
}

export async function listarHistorialAusentes(buscar = "") {
  const { data } = await api.get("/reportes/asistencia/ausentes/historial", {
    params: buscar.trim() ? { buscar: buscar.trim() } : {},
  });
  return data;
}

export async function obtenerReporteAusentes(idReporte) {
  const { data } = await api.get(`/reportes/asistencia/ausentes/${idReporte}`);
  return data;
}

export async function descargarReporteAsistenciaExcel(idReporte) {
  const { data } = await api.get(`/reportes/asistencia/${idReporte}/excel`, {
    responseType: "blob",
  });
  return data;
}

export async function descargarReporteAsistenciaPdf(idReporte) {
  const { data } = await api.get(`/reportes/asistencia/${idReporte}/pdf`, {
    responseType: "blob",
  });
  return data;
}

export async function descargarReporteAusentesExcel(idReporte) {
  const { data } = await api.get(
    `/reportes/asistencia/ausentes/${idReporte}/excel`,
    {
      responseType: "blob",
    },
  );
  return data;
}

export async function descargarReporteAusentesPdf(idReporte) {
  const { data } = await api.get(
    `/reportes/asistencia/ausentes/${idReporte}/pdf`,
    {
      responseType: "blob",
    },
  );
  return data;
}
