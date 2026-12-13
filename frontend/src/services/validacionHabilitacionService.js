import api from "./api";
import {
  buscarCodigoQrOffline,
  buscarEstudianteIdentificadoOffline,
} from "../offline/cacheApi.js";

export async function obtenerExamenesIngreso() {
  const { data } = await api.get("/ingresos/examenes/disponibles");
  return data;
}

async function obtenerEstudiantesIngreso(idExamen) {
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

  void prepararIngresoOffline(data.idEstudiante);

  return data;
}

export async function identificarEstudiantePorQr(token) {
  let data;

  if (!navigator.onLine) {
    data = await identificarQrDesdeCache(token);
  } else {
    try {
      const respuesta = await api.post("/ingresos/examenes/identificar-qr", {
        token,
      });
      data = {
        ...respuesta.data.estudiante,
        nombreExamen: respuesta.data.nombreExamen,
        fin: respuesta.data.fin,
      };
    } catch (error) {
      if (!(error.code === "ERR_NETWORK" || error.response?.status >= 500)) {
        throw error;
      }
      data = await identificarQrDesdeCache(token);
    }
  }

  if (navigator.onLine)
    void prepararIngresoOffline(data.idEstudiante, [data.idExamen]);
  return data;
}

async function identificarQrDesdeCache(token) {
  const codigo = await buscarCodigoQrOffline(token);
  if (!codigo) {
    const error = new Error(
      "Este código QR no se descargó previamente en este dispositivo.",
    );
    error.code = "ERR_OFFLINE_CACHE_MISS";
    error.response = { status: 503, data: { mensaje: error.message } };
    throw error;
  }

  const vigentes = await obtenerExamenesIdentificacionDocumento();
  const examen = vigentes.find(
    (e) => Number(e.idExamen) === Number(codigo.idExamen),
  );
  if (!examen) {
    throw new Error("El examen está inactivo o fuera de horario.");
  }
  const perfil = await buscarEstudianteIdentificadoOffline(
    "id",
    codigo.idEstudiante,
  );
  return {
    ...perfil,
    nombreExamen: examen.nombreExamen,
    fin: examen.fin,
    idExamen: Number(codigo.idExamen),
    idEstudiante: Number(codigo.idEstudiante),
    nombreEstudiante: codigo.nombreEstudiante,
    asociadoAlExamen: codigo.asociadoAlExamen,
    tieneFoto: Boolean(perfil?.tieneFoto),
  };
}

export async function obtenerFotoEstudianteIdentificado(
  idExamen,
  idEstudiante,
) {
  if (!navigator.onLine) {
    const perfil = await buscarEstudianteIdentificadoOffline(
      "id",
      idEstudiante,
    );
    if (
      perfil?.codigoUniversitario &&
      Number(perfil.idEstudiante) === Number(idEstudiante)
    ) {
      return obtenerFotoEstudiantePorCodigo(
        idEstudiante,
        perfil.codigoUniversitario,
      );
    }
  }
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
  if (!navigator.onLine) {
    const perfil = await buscarEstudianteIdentificadoOffline(
      "documento",
      documento,
    );
    if (
      perfil?.codigoUniversitario &&
      Number(perfil.idEstudiante) === Number(idEstudiante)
    ) {
      return obtenerFotoEstudiantePorCodigo(
        idEstudiante,
        perfil.codigoUniversitario,
      );
    }
  }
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

  if (!navigator.onLine) {
    const fecha = new Date();
    const examenes = await obtenerExamenesIdentificacionDocumento();
    const examen = examenes.find(
      (e) => Number(e.idExamen) === Number(idExamen),
    );
    if (!examen?.comprobanteOffline) {
      const mensaje =
        "No hay una preparación vigente para este examen. Actualice con conexión antes de registrar.";
      throw Object.assign(new Error(mensaje), {
        response: { data: { mensaje } },
      });
    }
    solicitud.fechaHoraDispositivo = fecha.toISOString();
    solicitud.comprobanteOffline = examen.comprobanteOffline;
  }

  const { data } = await api.post(
    "/ingresos/examenes/" + idExamen + "/ingresos",
    solicitud,
  );
  return data;
}

export async function obtenerIngresoRegistrado(idIngreso) {
  const { data } = await api.get("/ingresos/examenes/registrados/" + idIngreso);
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
  const ahora = Date.now();
  return data.filter(
    (examen) =>
      Date.parse(examen.inicio) <= ahora && ahora < Date.parse(examen.fin),
  );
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

  void prepararIngresoOffline(data.idEstudiante);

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
  const resultados = await Promise.allSettled(
    examenes.map((examen) => obtenerEstudiantesIngreso(examen.idExamen)),
  );
  const listas = resultados
    .filter((r) => r.status === "fulfilled")
    .map((r) => r.value);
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
