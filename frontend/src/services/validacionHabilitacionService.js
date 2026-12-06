import api from "./api";
import {
  buscarCodigoQrOffline,
  buscarEstudianteIdentificadoOffline,
  obtenerRespuestaGet,
} from "../offline/cacheApi.js";

export async function obtenerExamenesIngreso() {
  const { data } = await api.get("/ingresos/examenes/disponibles");
  return data;
}

export async function obtenerEstudiantesIngreso(idExamen) {
  const { data } = await api.get(
    "/ingresos/examenes/" + idExamen + "/estudiantes",
  );
  return data;
}

export async function consultarHabilitacion(idExamen, idEstudiante) {
  const { data } = await api.get(
    "/ingresos/examenes/" +
      idExamen +
      "/estudiantes/" +
      idEstudiante +
      "/habilitacion",
  );
  return data;
}

export async function identificarEstudiantePorDocumento(idExamen, documento) {
  const { data } = await api.get(
    "/ingresos/examenes/" + idExamen + "/identificar-documento",
    {
      params: { documento: documento.trim() },
    },
  );
  return data;
}

export async function identificarEstudiantePorDocumentoSinExamen(documento) {
  let data;
  try {
    const respuesta = await api.get(
      "/ingresos/examenes/identificar-documento",
      {
        params: { documento: documento.trim() },
      },
    );
    data = respuesta.data;
  } catch (error) {
    if (
      navigator.onLine &&
      !["ERR_OFFLINE_CACHE_MISS", "ERR_NETWORK"].includes(error.code) &&
      !(error.response?.status >= 500)
    )
      throw error;
    data = await buscarEstudianteEnPadronOffline("documento", documento);
  }

  await prepararIngresoOffline(data.idEstudiante);

  return data;
}

export async function identificarEstudiantePorCodigo(idExamen, codigo) {
  const { data } = await api.get(
    "/ingresos/examenes/" + idExamen + "/identificar-codigo",
    {
      params: { codigo: codigo.trim() },
    },
  );
  return data;
}

export async function identificarEstudiantePorQr(idExamen, token) {
  let data;

  if (!navigator.onLine) {
    data = await identificarQrDesdeCache(idExamen, token);
  } else {
    try {
      const respuesta = await api.post(
        `/ingresos/examenes/${idExamen}/identificar-qr`,
        { token },
      );
      data = respuesta.data;
    } catch (error) {
      if (!(error.code === "ERR_NETWORK" || error.response?.status >= 500)) {
        throw error;
      }
      data = await identificarQrDesdeCache(idExamen, token);
    }
  }

  if (navigator.onLine)
    await prepararIngresoOffline(data.idEstudiante, [idExamen]);
  return data;
}

async function identificarQrDesdeCache(idExamen, token) {
  const codigo = await buscarCodigoQrOffline(idExamen, token);
  if (!codigo) {
    const error = new Error(
      "Este código QR no se descargó previamente en este dispositivo.",
    );
    error.code = "ERR_OFFLINE_CACHE_MISS";
    error.response = { status: 503, data: { mensaje: error.message } };
    throw error;
  }

  return {
    idExamen: Number(codigo.idExamen),
    idEstudiante: Number(codigo.idEstudiante),
    nombreEstudiante: codigo.nombreEstudiante,
    asociadoAlExamen: codigo.asociadoAlExamen,
    tieneFoto: false,
  };
}

export async function obtenerFotoEstudianteIdentificado(
  idExamen,
  idEstudiante,
) {
  const { data } = await api.get(
    "/ingresos/examenes/" + idExamen + "/estudiantes/" + idEstudiante + "/foto",
    { responseType: "blob" },
  );
  return data;
}

export async function obtenerFotoEstudiantePorDocumento(
  idEstudiante,
  documento,
) {
  const { data } = await api.get(
    `/ingresos/examenes/identificar-documento/${idEstudiante}/foto`,
    {
      params: { documento: documento.trim() },
      responseType: "blob",
    },
  );

  return data;
}

export async function consultarIngresoRegistrado(idExamen, idEstudiante) {
  const { data } = await api.get(
    "/ingresos/examenes/" + idExamen + "/estudiantes/" + idEstudiante,
  );
  return data;
}

export async function registrarIntentoIngresoDuplicado(idExamen, idEstudiante) {
  await api.post(
    "/ingresos/examenes/" +
      idExamen +
      "/estudiantes/" +
      idEstudiante +
      "/intentos-duplicados",
  );
}

export async function registrarIntentoIngresoDuplicadoConFoto(
  idExamen,
  idEstudiante,
  fotoFile,
) {
  const formData = new FormData();
  formData.append("foto", fotoFile);
  await api.post(
    "/ingresos/examenes/" +
      idExamen +
      "/estudiantes/" +
      idEstudiante +
      "/intentos-duplicados",
    formData,
  );
}

export async function obtenerDetalleIntento(idIntento) {
  const { data } = await api.get(
    "/ingresos/examenes/intentos-no-autorizados/" + idIntento,
  );
  return data;
}

export async function resolverIncidencia(idIntento, veredicto) {
  const { data } = await api.put(
    "/ingresos/examenes/intentos-no-autorizados/" + idIntento + "/resolver",
    { veredicto },
  );
  return data;
}

export async function obtenerFotoIntento(idIntento) {
  const { data } = await api.get(
    "/ingresos/examenes/intentos-no-autorizados/" + idIntento + "/foto",
    {
      responseType: "blob",
    },
  );
  return data;
}

export async function registrarIngresoExamen(
  idExamen,
  idEstudiante,
  metodoRegistro,
  codigoQr,
) {
  const solicitud = { idEstudiante, metodoRegistro };
  if (metodoRegistro === "QR" && codigoQr) solicitud.codigoQr = codigoQr;

  if (!navigator.onLine)
    solicitud.fechaHoraDispositivo = new Date().toISOString();

  const { data } = await api.post(
    "/ingresos/examenes/" + idExamen + "/ingresos",
    solicitud,
  );
  return data;
}

export async function listarIngresosRegistrados(filtros = {}) {
  const { q, idExamen, fecha, metodoRegistro } = filtros;
  const params = {};

  if (q && q.trim() !== "") params.q = q.trim();

  if (idExamen !== undefined && idExamen !== null && idExamen !== "")
    params.idExamen = idExamen;

  if (fecha) params.fecha = fecha;

  if (metodoRegistro) params.metodoRegistro = metodoRegistro;

  const url = "/ingresos/examenes/registrados";
  if (!navigator.onLine) {
    return obtenerIngresosRegistradosDesdeCache(url, params);
  }

  try {
    const { data } = await api.get(url, { params });
    return data;
  } catch (error) {
    const locales = await obtenerIngresosRegistradosDesdeCache(url, params);
    if (locales) return locales;
    throw error;
  }
}

async function obtenerIngresosRegistradosDesdeCache(url, filtros) {
  const paramsBase = filtros.idExamen ? { idExamen: filtros.idExamen } : {};
  const respuesta = await obtenerRespuestaGet({
    baseURL: api.defaults.baseURL,
    url,
    method: "get",
    params: paramsBase,
  });
  if (!Array.isArray(respuesta?.data)) return null;

  const normalizar = (valor) =>
    String(valor ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase();
  const fechaLocal = (valor) => {
    if (!valor) return "";
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) return "";
    const mes = String(fecha.getMonth() + 1).padStart(2, "0");
    const dia = String(fecha.getDate()).padStart(2, "0");
    return `${fecha.getFullYear()}-${mes}-${dia}`;
  };
  const busqueda = normalizar(filtros.q).trim();

  return respuesta.data.filter((ingreso) => {
    const coincideBusqueda =
      !busqueda ||
      [
        ingreso.codigoUniversitario,
        ingreso.nombreEstudiante,
        ingreso.nombreExamen,
        ingreso.ambiente,
      ].some((campo) => normalizar(campo).includes(busqueda));
    const coincideFecha =
      !filtros.fecha || fechaLocal(ingreso.fechaHoraIngreso) === filtros.fecha;
    const coincideMetodo =
      !filtros.metodoRegistro ||
      ingreso.metodoRegistro === filtros.metodoRegistro;
    return coincideBusqueda && coincideFecha && coincideMetodo;
  });
}

export async function registrarIngreso(idExamen, idEstudiante) {
  const { data } = await api.post(
    "/ingresos/examenes/" + idExamen + "/ingresos",
    { idEstudiante },
  );
  return data;
}

export async function obtenerIngresoRegistrado(idIngreso) {
  const { data } = await api.get("/ingresos/examenes/registrados/" + idIngreso);
  return data;
}

export async function actualizarIngresoRegistrado(idIngreso, payload) {
  const { data } = await api.put(
    "/ingresos/examenes/registrados/" + idIngreso,
    payload,
  );
  return data;
}

export async function listarIntentosNoAutorizados(filtros = {}) {
  const { data } = await api.get("/ingresos/examenes/intentos-no-autorizados", {
    params: filtros,
  });
  return data;
}

export async function verificarIngresoYRegistrarRechazo(
  idExamen,
  idEstudiante,
) {
  const { data } = await api.post(
    `/ingresos/examenes/${idExamen}/estudiantes/${idEstudiante}/habilitacion/verificar-ingreso`,
  );
  return data;
}

export async function obtenerExamenesIdentificacionDocumento() {
  const { data } = await api.get(
    "/ingresos/examenes/identificar-documento/examenes",
  );
  return data;
}

export async function consultarHabilitacionPorDocumento(
  idExamen,
  idEstudiante,
) {
  const { data } = await api.get(
    `/ingresos/examenes/identificar-documento/${idExamen}/estudiantes/${idEstudiante}/habilitacion`,
  );
  return data;
}

export async function identificarEstudiantePorCodigoSinExamen(codigo) {
  let data;
  try {
    const respuesta = await api.get("/ingresos/examenes/identificar-codigo", {
      params: {
        codigo: codigo.trim(),
      },
    });
    data = respuesta.data;
  } catch (error) {
    if (
      navigator.onLine &&
      !["ERR_OFFLINE_CACHE_MISS", "ERR_NETWORK"].includes(error.code) &&
      !(error.response?.status >= 500)
    )
      throw error;
    data = await buscarEstudianteEnPadronOffline("codigo", codigo);
  }

  await prepararIngresoOffline(data.idEstudiante);

  return data;
}

async function prepararIngresoOffline(idEstudiante, idsExamenes = null) {
  if (!navigator.onLine || !idEstudiante) return;

  window.dispatchEvent(new Event("exampass:offline-admission-preparing"));

  try {
    const todosLosExamenes = await obtenerExamenesIdentificacionDocumento();
    const examenes = idsExamenes
      ? todosLosExamenes.filter((examen) =>
          idsExamenes.some(
            (idExamen) => Number(idExamen) === Number(examen.idExamen),
          ),
        )
      : todosLosExamenes;
    const examenesValidos = examenes.filter((examen) => examen?.idExamen);
    let siguiente = 0;
    let preparados = 0;

    const prepararExamen = async () => {
      while (siguiente < examenesValidos.length) {
        const examen = examenesValidos[siguiente++];
        const idExamen = Number(examen.idExamen);
        const resultados = await Promise.allSettled([
          comprobarCorrespondencia(idExamen, Number(idEstudiante)),
          consultarHabilitacion(idExamen, Number(idEstudiante)),
          consultarIngresoRegistrado(idExamen, Number(idEstudiante)),
        ]);

        if (resultados.some((resultado) => resultado.status === "rejected")) {
          console.warn(
            "No se prepararon todos los datos offline para el examen",
            idExamen,
          );
        } else {
          preparados += 1;
        }
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(2, examenesValidos.length) }, () =>
        prepararExamen(),
      ),
    );

    if (preparados === 0 && examenesValidos.length > 0) {
      window.dispatchEvent(new Event("exampass:offline-admission-failed"));
    } else {
      window.dispatchEvent(
        new CustomEvent("exampass:offline-admission-ready", {
          detail: {
            examenes: preparados,
            total: examenesValidos.length,
            idEstudiante,
          },
        }),
      );
    }
  } catch (error) {
    console.warn(
      "No se pudieron preparar todos los datos de ingreso offline:",
      error,
    );
    window.dispatchEvent(new Event("exampass:offline-admission-failed"));
  }
}

async function buscarEstudianteEnPadronOffline(tipo, valor) {
  const buscado = String(valor || "")
    .trim()
    .toLocaleLowerCase();

  const perfilLocal = await buscarEstudianteIdentificadoOffline(tipo, buscado);
  if (perfilLocal) return perfilLocal;

  const examenes = await obtenerExamenesIdentificacionDocumento();
  const listas = await Promise.all(
    examenes.map((examen) => obtenerEstudiantesIngreso(examen.idExamen)),
  );
  const estudiantes = new Map();

  listas.flat().forEach((estudiante) => {
    const codigo = String(estudiante.codigoUniversitario || "").trim();
    if (codigo && estudiante.idEstudiante) {
      estudiantes.set(String(estudiante.idEstudiante), {
        ...estudiante,
        codigo,
      });
    }
  });

  for (const estudiante of estudiantes.values()) {
    if (
      tipo === "codigo" &&
      estudiante.codigo.toLocaleLowerCase() === buscado
    ) {
      return {
        idEstudiante: estudiante.idEstudiante,
        codigoUniversitario: estudiante.codigoUniversitario,
        nombreEstudiante: estudiante.nombreEstudiante,
        tieneFoto: false,
      };
    }

    try {
      const respuesta = await api.get("/ingresos/examenes/identificar-codigo", {
        params: { codigo: estudiante.codigo },
      });
      const perfil = respuesta.data;
      if (
        tipo === "documento" &&
        String(perfil.documentoIdentidad || "")
          .trim()
          .toLocaleLowerCase() === buscado
      ) {
        return perfil;
      }
    } catch {
      // Algunos estudiantes pueden no tener una ficha de identificación cacheada.
    }
  }

  const error = new Error(
    "No hay datos guardados para esta consulta en este dispositivo. Conéctate para actualizar los datos del docente.",
  );
  error.code = "ERR_OFFLINE_CACHE_MISS";
  error.response = { status: 503, data: { mensaje: error.message } };
  throw error;
}

export async function obtenerFotoEstudiantePorCodigo(idEstudiante, codigo) {
  const { data } = await api.get(
    `/ingresos/examenes/identificar-codigo/${idEstudiante}/foto`,
    {
      params: {
        codigo: codigo.trim(),
      },
      responseType: "blob",
    },
  );

  return data;
}

export async function comprobarCorrespondencia(idExamen, idEstudiante) {
  const { data } = await api.get(
    `/ingresos/examenes/${idExamen}/estudiantes/${idEstudiante}/correspondencia`,
  );

  return data;
}

export async function listarEstudiantesPendientes(idExamen = "") {
  const params = {};

  if (idExamen !== "" && idExamen != null) {
    params.idExamen = idExamen;
  }

  const { data } = await api.get("/ingresos/examenes/pendientes", { params });

  return data;
}

export async function obtenerEstudiantePendiente(idExamen, idEstudiante) {
  const { data } = await api.get(
    `/ingresos/examenes/pendientes/${idExamen}/estudiantes/${idEstudiante}`,
  );

  return data;
}
