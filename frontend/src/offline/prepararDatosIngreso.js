import api from "../services/api.js";
import { guardarCodigosQrOffline, obtenerRespuestaGet } from "./cacheApi.js";

const CLAVE_ESTADO = "exampass_preparacion_ingreso";
const preparacionesActivas = new Map();

async function obtenerYConfirmarCache(url, params) {
  const respuesta = await api.get(url, { params });
  const guardada = await obtenerRespuestaGet(respuesta.config);
  if (!guardada) {
    throw new Error(`No se pudo guardar la consulta offline: ${url}`);
  }
  return respuesta.data;
}

function publicarEstado(estado) {
  try {
    sessionStorage.setItem(CLAVE_ESTADO, JSON.stringify(estado));
  } catch {
    // La preparación sigue aunque el navegador no permita guardar el estado visual.
  }

  window.dispatchEvent(
    new CustomEvent("exampass:offline-admission-sync", { detail: estado }),
  );
}

async function ejecutarConLimite(items, limite, procesar) {
  let siguiente = 0;
  const trabajadores = Array.from(
    { length: Math.min(limite, items.length) },
    async () => {
      while (siguiente < items.length) {
        const indice = siguiente++;
        await procesar(items[indice], indice);
      }
    },
  );
  await Promise.all(trabajadores);
}

function consultasInicialesOffline(usuario, permisos) {
  const consultas = [{ url: "/perfil/me" }];
  const rol = usuario?.nombreRol?.trim().toUpperCase();

  if (permisos.includes("CONSULTAR_USUARIOS")) {
    consultas.push({
      url: "/usuarios/paginado",
      params: { page: 0, size: 10 },
    });
  }
  if (permisos.includes("GESTIONAR_ROLES")) {
    consultas.push({ url: "/roles" }, { url: "/permisos" });
  }
  if (permisos.includes("GESTIONAR_MATERIAS")) {
    consultas.push(
      { url: "/asignaturas" },
      { url: "/facultades" },
      { url: "/carreras" },
      { url: "/usuarios/materias" },
    );
  }
  if (permisos.includes("GESTIONAR_HABILITACIONES")) {
    consultas.push({ url: "/habilitaciones/motivos" });
  }
  if (permisos.includes("VER_AUDITORIA")) {
    consultas.push(
      { url: "/logs", params: { pagina: 0, tamanio: 10 } },
      { url: "/logs/tipos" },
    );
  }
  if (permisos.includes("GENERAR_REPORTES")) {
    consultas.push(
      { url: "/reportes/asistencia/examenes" },
      { url: "/reportes/asistencia/historial" },
      { url: "/reportes/asistencia/ausentes/historial" },
      { url: "/reportes/accesos-incorrectos/historial" },
      { url: "/reportes/horarios/historial" },
      { url: "/ingresos/examenes/registrados" },
      { url: "/ingresos/examenes/registrados/resumen" },
      { url: "/ingresos/examenes/pendientes" },
      {
        url: "/ingresos/examenes/registrados/resumen/listado",
        params: { tipo: "PENDIENTES" },
      },
      {
        url: "/ingresos/examenes/registrados/resumen/listado",
        params: { tipo: "RECHAZADOS" },
      },
    );
  }
  if (rol === "ESTUDIANTE") {
    consultas.push({ url: "/estudiante/examenes" });
  }
  if (rol === "ADMINISTRADOR") {
    consultas.push({ url: "/situaciones-excepcionales" });
  }
  return consultas;
}

export function leerEstadoPreparacionIngreso() {
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE_ESTADO) || "null");
  } catch {
    return null;
  }
}

export function prepararDatosOfflineUsuario(usuario, permisos = []) {
  const idUsuario = usuario?.idUsuario ?? usuario;
  const clave = String(idUsuario);
  if (!navigator.onLine || !idUsuario) return Promise.resolve(null);
  if (preparacionesActivas.has(clave)) return preparacionesActivas.get(clave);

  const preparacion = (async () => {
    let completados = 0;
    let fallidos = 0;
    const base = {
      idUsuario: clave,
      estado: "preparando",
      examenes: 0,
      estudiantes: 0,
      completados: 0,
      total: 0,
      fallidos: 0,
    };
    publicarEstado(base);

    const puedeUsarIngreso =
      permisos.includes("CONTROL_INGRESO") ||
      permisos.includes("CONTROL_INGRESO_AUXILIAR");
    let examenesParaReporte = [];

    try {
      try {
        await navigator.storage?.persist?.();
      } catch {
        // El navegador puede denegar almacenamiento persistente; IndexedDB sigue disponible.
      }

      await ejecutarConLimite(
        consultasInicialesOffline(
          typeof usuario === "object" ? usuario : null,
          permisos,
        ),
        3,
        async (consulta) => {
          try {
            const datos = await obtenerYConfirmarCache(
              consulta.url,
              consulta.params,
            );
            if (
              consulta.url === "/reportes/asistencia/examenes" &&
              Array.isArray(datos)
            ) {
              examenesParaReporte = datos;
            }
          } catch (error) {
            fallidos += 1;
            console.warn(
              "No se pudo preparar una consulta inicial offline:",
              consulta.url,
              error,
            );
          }
        },
      );

      if (permisos.includes("GENERAR_REPORTES")) {
        const consultasAusentes = examenesParaReporte
          .map((examen) => examen.idExamen ?? examen.id)
          .filter((idExamen) => idExamen != null)
          .map((idExamen) => ({
            url: `/reportes/asistencia/ausentes/examenes/${idExamen}`,
          }));
        await ejecutarConLimite(consultasAusentes, 3, async (consulta) => {
          try {
            await obtenerYConfirmarCache(consulta.url);
          } catch (error) {
            fallidos += 1;
            console.warn(
              "No se pudo preparar un reporte de ausentes offline:",
              error,
            );
          }
        });
      }

      if (permisos.includes("GESTIONAR_EXAMENES")) {
        try {
          const listaGestion = await obtenerYConfirmarCache("/examenes");
          const examenesGestion = Array.isArray(listaGestion)
            ? listaGestion
            : [];
          await ejecutarConLimite(examenesGestion, 4, async (examen) => {
            const idExamen = examen.idExamen ?? examen.id;
            if (idExamen == null) return;
            try {
              await obtenerYConfirmarCache(`/examenes/${idExamen}`);
            } catch (error) {
              fallidos += 1;
              console.warn(
                "No se pudo preparar el detalle offline del examen:",
                idExamen,
                error,
              );
            }
          });
        } catch (error) {
          fallidos += 1;
          console.warn(
            "No se pudo preparar la lista offline de exámenes:",
            error,
          );
        }
      }

      if (!puedeUsarIngreso) {
        const resultado = {
          idUsuario: clave,
          estado: fallidos ? "parcial" : "listo",
          examenes: 0,
          estudiantes: 0,
          completados: 0,
          total: 0,
          fallidos,
        };
        publicarEstado(resultado);
        return resultado;
      }

      const [examenesDisponibles, listaExamenes] = await Promise.all([
        obtenerYConfirmarCache("/ingresos/examenes/disponibles"),
        obtenerYConfirmarCache(
          "/ingresos/examenes/identificar-documento/examenes",
        ),
      ]);
      const examenesPorId = new Map();
      [
        ...(Array.isArray(examenesDisponibles) ? examenesDisponibles : []),
        ...(Array.isArray(listaExamenes) ? listaExamenes : []),
      ].forEach((examen) => {
        if (examen?.idExamen != null) {
          examenesPorId.set(String(examen.idExamen), examen);
        }
      });
      const examenes = [...examenesPorId.values()];
      const listas = new Array(examenes.length);
      await ejecutarConLimite(examenes, 4, async (examen, indice) => {
        try {
          const idExamen = Number(examen.idExamen);
          const [estudiantes, respuestaQr] = await Promise.all([
            obtenerYConfirmarCache(
              `/ingresos/examenes/${idExamen}/estudiantes`,
            ),
            api.get(`/ingresos/examenes/${idExamen}/codigos-qr-offline`),
          ]);
          if (!(await guardarCodigosQrOffline(idExamen, respuestaQr.data))) {
            fallidos += 1;
          }
          listas[indice] = {
            examen,
            estudiantes: Array.isArray(estudiantes) ? estudiantes : [],
          };
        } catch (error) {
          fallidos += 1;
          console.warn(
            "No se pudo preparar la lista de estudiantes del examen:",
            examen.idExamen,
            error,
          );
          listas[indice] = { examen, estudiantes: [] };
        }
      });

      if (puedeUsarIngreso) {
        const consultasControlIngreso = [
          { url: "/ingresos/examenes/registrados" },
          { url: "/ingresos/examenes/pendientes" },
          ...examenes.flatMap((examen) => {
            const idExamen = Number(examen.idExamen);
            return [
              {
                url: "/ingresos/examenes/registrados",
                params: { idExamen },
              },
              {
                url: "/ingresos/examenes/pendientes",
                params: { idExamen },
              },
            ];
          }),
        ];
        const listasControl = [];

        await ejecutarConLimite(
          consultasControlIngreso,
          4,
          async (consulta) => {
            try {
              const lista = await obtenerYConfirmarCache(
                consulta.url,
                consulta.params,
              );
              if (Array.isArray(lista)) listasControl.push(...lista);
            } catch (error) {
              fallidos += 1;
              console.warn(
                "No se pudo preparar una lista de Control de ingreso:",
                error,
              );
            }
          },
        );

        const detalles = new Map();
        listasControl.forEach((registro) => {
          if (registro.idIngreso != null) {
            const url = `/ingresos/examenes/registrados/${registro.idIngreso}`;
            detalles.set(url, { url });
          }
          if (registro.idExamen != null && registro.idEstudiante != null) {
            const url = `/ingresos/examenes/pendientes/${registro.idExamen}/estudiantes/${registro.idEstudiante}`;
            detalles.set(url, { url });
          }
        });

        await ejecutarConLimite([...detalles.values()], 4, async ({ url }) => {
          try {
            await obtenerYConfirmarCache(url);
          } catch (error) {
            fallidos += 1;
            console.warn(
              "No se pudo preparar un detalle de Control de ingreso:",
              url,
              error,
            );
          }
        });
      }

      if (permisos.includes("GENERAR_REPORTES")) {
        const consultasReportes = [
          { url: "/ingresos/examenes/registrados" },
          { url: "/ingresos/examenes/registrados/resumen" },
          { url: "/ingresos/examenes/pendientes" },
          { url: "/carreras" },
          {
            url: "/ingresos/examenes/registrados/resumen/listado",
            params: { tipo: "PENDIENTES" },
          },
          {
            url: "/ingresos/examenes/registrados/resumen/listado",
            params: { tipo: "RECHAZADOS" },
          },
          ...examenes.flatMap((examen) => {
            const idExamen = Number(examen.idExamen);
            return [
              {
                url: "/ingresos/examenes/registrados",
                params: { idExamen },
              },
              {
                url: "/ingresos/examenes/registrados/resumen",
                params: { idExamen },
              },
              {
                url: "/ingresos/examenes/pendientes",
                params: { idExamen },
              },
              {
                url: "/ingresos/examenes/registrados/resumen/listado",
                params: { idExamen, tipo: "PENDIENTES" },
              },
              {
                url: "/ingresos/examenes/registrados/resumen/listado",
                params: { idExamen, tipo: "RECHAZADOS" },
              },
            ];
          }),
        ];
        await ejecutarConLimite(consultasReportes, 4, async (consulta) => {
          try {
            await obtenerYConfirmarCache(consulta.url, consulta.params);
          } catch (error) {
            fallidos += 1;
            console.warn(
              "No se pudo descargar una vista de Control de ingreso:",
              error,
            );
          }
        });
      }

      if (puedeUsarIngreso) {
        try {
          await obtenerYConfirmarCache(
            "/ingresos/examenes/intentos-no-autorizados",
          );
        } catch (error) {
          fallidos += 1;
          console.warn("No se pudo descargar el historial de intentos:", error);
        }
      }

      const pares = listas.flatMap(({ examen, estudiantes }) =>
        estudiantes.map((estudiante) => ({ examen, estudiante })),
      );
      const estudiantesUnicos = new Map();
      pares.forEach(({ estudiante }) => {
        const codigo = String(estudiante.codigoUniversitario || "").trim();
        if (codigo && estudiante.idEstudiante)
          estudiantesUnicos.set(String(estudiante.idEstudiante), {
            ...estudiante,
            codigo,
          });
      });

      const total = pares.length + estudiantesUnicos.size;
      const actualizar = () =>
        publicarEstado({
          idUsuario: clave,
          estado: "preparando",
          examenes: examenes.length,
          estudiantes: pares.length,
          completados,
          total,
          fallidos,
        });
      actualizar();

      await ejecutarConLimite(
        Array.from(estudiantesUnicos.values()),
        4,
        async (estudiante) => {
          try {
            await obtenerYConfirmarCache(
              "/ingresos/examenes/identificar-codigo",
              {
                codigo: estudiante.codigo,
              },
            );
          } catch (error) {
            fallidos += 1;
            console.warn(
              "No se pudo preparar la identificación offline del estudiante:",
              estudiante.idEstudiante,
              error,
            );
          } finally {
            completados += 1;
            actualizar();
          }
        },
      );

      await ejecutarConLimite(pares, 4, async ({ examen, estudiante }) => {
        const idExamen = Number(examen.idExamen);
        const idEstudiante = Number(estudiante.idEstudiante);
        const resultados = await Promise.allSettled([
          obtenerYConfirmarCache(
            `/ingresos/examenes/${idExamen}/estudiantes/${idEstudiante}/correspondencia`,
          ),
          obtenerYConfirmarCache(
            `/ingresos/examenes/${idExamen}/estudiantes/${idEstudiante}/habilitacion`,
          ),
          obtenerYConfirmarCache(
            `/ingresos/examenes/${idExamen}/estudiantes/${idEstudiante}`,
          ),
        ]);
        if (resultados.some((resultado) => resultado.status === "rejected"))
          fallidos += 1;
        completados += 1;
        actualizar();
      });

      const resultado = {
        idUsuario: clave,
        estado: fallidos ? "parcial" : "listo",
        examenes: examenes.length,
        estudiantes: pares.length,
        completados,
        total,
        fallidos,
      };
      publicarEstado(resultado);
      return resultado;
    } catch (error) {
      console.warn(
        "No se pudieron preparar los datos de ingreso offline:",
        error,
      );
      const resultado = {
        idUsuario: clave,
        estado: "error",
        examenes: 0,
        estudiantes: 0,
        completados,
        total: 0,
        fallidos: fallidos + 1,
      };
      publicarEstado(resultado);
      return resultado;
    }
  })().finally(() => preparacionesActivas.delete(clave));

  preparacionesActivas.set(clave, preparacion);
  return preparacion;
}
