import api from "./api";

const API = "/examenes";

export const obtenerExamenes = (params = {}) => {
  return api.get(API, { params });
};

export const obtenerHorariosDisponibles = (
  fecha,
  idMateria,
  idExamen = null,
) => {
  const params = { fecha, idMateria };

  if (idExamen !== null) {
    params.idExamen = idExamen;
  }

  return api.get(`${API}/horarios-disponibles`, { params });
};

export const eliminarExamen = (id) => api.delete(`${API}/${id}`);

export const obtenerExamenPorId = (id) => {
  return api.get(`${API}/${id}`);
};

export const registrarExamen = (datos) => {
  return api.post(API, datos);
};

export const actualizarExamen = (id, datos) => {
  return api.put(`${API}/${id}`, datos);
};

export const obtenerQrExamen = (id) => {
  return api.get(`${API}/${id}/qr`);
};

export const reenviarQrExamen = (id) => {
  return api.post(`${API}/${id}/qr/reenviar`);
};

export const obtenerAsignaturasParaExamen = () => {
  return api.get("/usuarios/materias");
};

export const obtenerPlanEstudiosMateria = (idMateria) => {
  return api.get(`/examenes/materias/${idMateria}/plan-de-estudios`);
};

export const buscarEstudiantesExamen = (buscar) => {
  return api.get("/examenes/estudiantes", { params: { buscar } });
};

export const obtenerFotoEstudianteExamen = (id) => {
  return api.get(`/examenes/estudiantes/${id}/foto`, {
    responseType: "blob",
  });
};

export const obtenerMensajeErrorExamen = (
  error,
  mensajePredeterminado = "No se pudieron cargar los exámenes. Intenta nuevamente.",
) => {
  if (error?.response?.status === 401) {
    return "Tu sesión ha expirado. Inicia sesión nuevamente.";
  }

  if (error?.response?.status === 403) {
    return "No tienes permisos para realizar esta operación.";
  }

  const mensajeBackend = error?.response?.data;

  if (
    typeof mensajeBackend === "string" &&
    mensajeBackend.trim() &&
    !/<\s*!doctype\s+html|<\s*html[\s>]|<\s*body[\s>]/i.test(mensajeBackend)
  ) {
    return mensajeBackend;
  }

  if ([502, 503, 504].includes(error?.response?.status)) {
    return "El servicio no está disponible en este momento. Intenta nuevamente en unos minutos.";
  }

  if (
    typeof mensajeBackend?.mensaje === "string" &&
    mensajeBackend.mensaje.trim()
  ) {
    return mensajeBackend.mensaje;
  }

  if (
    typeof mensajeBackend?.message === "string" &&
    mensajeBackend.message.trim()
  ) {
    return mensajeBackend.message;
  }

  return mensajePredeterminado;
};
