import api from "./api";
import { obtenerRespuestaGet } from "../offline/cacheApi.js";

function normalizar(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase();
}

function filtrarListaLocal(lista, filtros = {}) {
  const busqueda = normalizar(filtros.q).trim();
  return lista.filter((registro) => {
    const coincideBusqueda =
      !busqueda ||
      [
        registro.nombreEstudiante,
        registro.nombreCompleto,
        registro.codigoUniversitario,
      ].some((campo) => normalizar(campo).includes(busqueda));
    const fechaRegistro = registro.fechaHoraIngreso || registro.fechaExamen;
    const coincideFecha =
      !filtros.fecha ||
      (fechaRegistro && fechaRegistro.slice(0, 10) === filtros.fecha);
    return coincideBusqueda && coincideFecha;
  });
}

async function leerListaCacheada(url, params = {}) {
  const respuesta = await obtenerRespuestaGet({
    baseURL: api.defaults.baseURL,
    url,
    method: "get",
    params,
  });
  return Array.isArray(respuesta?.data) ? respuesta.data : null;
}

// Los indicadores utilizan los mismos filtros de estudiante, examen y fecha.
export async function obtenerResumenIngresos(filtros = {}) {
  const { q, idExamen, fecha } = filtros;
  const params = {};

  if (q?.trim()) params.q = q.trim();

  if (idExamen !== undefined && idExamen !== null && idExamen !== "") {
    params.idExamen = idExamen;
  }

  if (fecha) params.fecha = fecha;

  const url = "/ingresos/examenes/registrados/resumen";
  if (!navigator.onLine) {
    return obtenerResumenLocal(filtros);
  }
  try {
    const { data } = await api.get(url, { params });
    return data;
  } catch (error) {
    const local = await obtenerResumenLocal(filtros);
    if (local) return local;
    throw error;
  }
}

async function obtenerResumenLocal(filtros) {
  const base = filtros.idExamen ? { idExamen: filtros.idExamen } : {};
  const [ingresos, pendientes, rechazados] = await Promise.all([
    leerListaCacheada("/ingresos/examenes/registrados", base),
    leerListaCacheada("/ingresos/examenes/pendientes", base),
    leerListaCacheada("/ingresos/examenes/registrados/resumen/listado", {
      ...base,
      tipo: "RECHAZADOS",
    }),
  ]);
  if (!ingresos || !pendientes || !rechazados) return null;
  return {
    ingresados: filtrarListaLocal(ingresos, filtros).length,
    pendientes: filtrarListaLocal(pendientes, filtros).length,
    rechazados: filtrarListaLocal(rechazados, filtros).length,
  };
}

// Consulta de solo lectura para las vistas de pendientes y rechazos.
export async function listarRegistrosPorTipo(tipo, filtros = {}) {
  const params = { tipo };

  if (filtros.q?.trim()) params.q = filtros.q.trim();

  if (
    filtros.idExamen !== undefined &&
    filtros.idExamen !== null &&
    filtros.idExamen !== ""
  ) {
    params.idExamen = filtros.idExamen;
  }

  if (filtros.fecha) params.fecha = filtros.fecha;

  const url = "/ingresos/examenes/registrados/resumen/listado";
  if (!navigator.onLine) {
    return obtenerListadoLocal(url, tipo, filtros);
  }
  try {
    const { data } = await api.get(url, { params });
    return data;
  } catch (error) {
    const local = await obtenerListadoLocal(url, tipo, filtros);
    if (local) return local;
    throw error;
  }
}

async function obtenerListadoLocal(url, tipo, filtros) {
  const base = filtros.idExamen ? { idExamen: filtros.idExamen } : {};
  const lista = await leerListaCacheada(url, { ...base, tipo });
  return lista ? filtrarListaLocal(lista, filtros) : null;
}
