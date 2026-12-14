import api from "../services/api.js";
import {
  obtenerIdUsuarioActual,
  guardarCodigosQrOffline,
  obtenerRespuestaGet,
} from "./cacheApi.js";

const CLAVE_ESTADO = "exampass_preparacion_ingreso";
const preparacionesActivas = new Map();

async function obtenerYConfirmarCache(url, params) {
  const respuesta = await api.get(url, { params, timeout: 20000 });
  if (respuesta.desdeCacheOffline)
    throw new Error("No se pudo actualizar la copia local.");
  const guardada = await obtenerRespuestaGet(respuesta.config);
  if (!guardada) {
    throw new Error(`No se pudo guardar la consulta offline: ${url}`);
  }
  return respuesta.data;
}

function publicarAvance(estado) {
  try {
    sessionStorage.setItem(CLAVE_ESTADO, JSON.stringify(estado));
  } catch {
    // La preparación sigue aunque el navegador no permita guardar el estado visual.
  }

  window.dispatchEvent(
    new CustomEvent("exampass:offline-admission-sync", { detail: estado }),
  );
}

async function ejecutarTareas(items, limite, procesar, vigente) {
  let siguiente = 0;
  const trabajadores = Array.from(
    { length: Math.min(2, limite, items.length) },
    async () => {
      while (siguiente < items.length && vigente()) {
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

  if (rol === "DOCENTE" || permisos.includes("GENERAR_REPORTES")) {
    consultas.push({ url: "/ingresos/historial/examenes" });
  }
  if (permisos.includes("CONSULTAR_USUARIOS")) {
    consultas.push({
      url: "/usuarios/paginado",
      params: { page: 0, size: 10 },
    });
  }
  if (permisos.includes("GESTIONAR_ROLES")) {
    consultas.push({ url: "/roles" }, { url: "/permisos" });
  } else if (permisos.includes("REGISTRAR_USUARIOS")) {
    consultas.push(
      { url: "/roles" },
      { url: "/usuarios/materias" },
      { url: "/facultades" },
      { url: "/carreras" },
    );
  }
  if (permisos.includes("GESTIONAR_MATERIAS")) {
    consultas.push(
      { url: "/asignaturas" },
      { url: "/facultades" },
      { url: "/carreras" },
      { url: "/usuarios/materias" },
    );
  }
  if (permisos.includes("GESTIONAR_EXAMENES")) {
    consultas.push(
      { url: "/examenes" },
      { url: "/examenes/estudiantes" },
      { url: "/usuarios/materias" },
      { url: "/facultades" },
      { url: "/carreras" },
      { url: "/asignaturas" },
    );
  }
  if (permisos.includes("GESTIONAR_HABILITACIONES")) {
    consultas.push({ url: "/habilitaciones/motivos" }, { url: "/examenes" });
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
      { url: "/reportes/expulsados/historial" },
      { url: "/reportes/asistencia/ausentes/historial" },
      { url: "/reportes/accesos-incorrectos/historial" },
      { url: "/reportes/horarios/historial" },
      { url: "/ingresos/examenes/registrados" },
      { url: "/ingresos/examenes/registrados/resumen" },
      { url: "/ingresos/examenes/pendientes" },
      {
        url: "/ingresos/examenes/registrados/resumen/listado",
        params: { tipo: "RECHAZADOS" },
      },
    );
  }
  if (rol === "ESTUDIANTE") {
    consultas.push(
      { url: "/estudiante/examenes" },
      { url: "/inscripciones-qr/materias/estudiante" },
    );
  }
  if (rol === "DOCENTE") {
    consultas.push(
      { url: "/inscripciones-qr/materias/docente" },
      { url: "/situaciones-excepcionales" },
      { url: "/situaciones-excepcionales/catalogo/examenes" },
    );
  }
  return Array.from(
    new Map(
      consultas.map((consulta) => [JSON.stringify(consulta), consulta]),
    ).values(),
  );
}

function idDeExamen(examen) {
  return examen?.idExamen ?? examen?.id ?? null;
}

function idDeUsuario(usuario) {
  return usuario?.idEstudiante ?? usuario?.idUsuario ?? usuario?.id ?? null;
}

function idDeReporte(reporte) {
  return reporte?.idReporte ?? reporte?.id ?? null;
}

function elementosDe(data) {
  if (Array.isArray(data)) return data;
  return data?.content || data?.items || data?.resultados || [];
}

export function leerEstadoPreparacionIngreso() {
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE_ESTADO) || "null");
  } catch {
    return null;
  }
}

export function prepararDatosOfflineUsuario(
  usuario,
  permisos = [],
  soloIngreso = false,
) {
  const idUsuario = usuario?.idUsuario ?? usuario;
  const nombreRol =
    usuario?.nombreRol ??
    usuario?.rol?.nombreRol ??
    usuario?.rol?.nombre ??
    (typeof usuario?.rol === "string" ? usuario.rol : "");
  const rol = String(nombreRol).trim().toUpperCase();
  const clave = String(idUsuario);
  const tarea = soloIngreso ? clave + "-ingreso" : clave;
  if (!navigator.onLine || !idUsuario) return Promise.resolve(null);
  if (preparacionesActivas.has(tarea)) return preparacionesActivas.get(tarea);

  const preparacion = (async () => {
    const vigente = () =>
      navigator.onLine && String(obtenerIdUsuarioActual()) === clave;
    const ejecutarConLimite = (items, limite, procesar) =>
      ejecutarTareas(items, limite, procesar, vigente);
    const publicarEstado = (estado) => {
      if (vigente())
        publicarAvance({
          ...estado,
          finIngreso: examenes
            .map((e) => Date.parse(e.fin))
            .sort((a, b) => a - b)[0],
        });
    };
    let completados = 0;
    let fallidos = 0;
    const puedeUsarIngreso =
      (permisos.includes("CONTROL_INGRESO") &&
        !["ADMINISTRADOR", "ESTUDIANTE"].includes(rol)) ||
      permisos.includes("CONTROL_INGRESO_AUXILIAR");
    const base = {
      idUsuario: clave,
      estado: "preparando",
      fase: puedeUsarIngreso ? "control-ingreso" : "otras-funciones",
      examenes: 0,
      estudiantes: 0,
      completados: 0,
      total: 0,
      fallidos: 0,
    };
    let examenes = [];
    publicarEstado(base);

    let examenesParaReporte = [];
    const datosIniciales = new Map();

    try {
      try {
        await navigator.storage?.persist?.();
      } catch {
        // El navegador puede denegar el almacenamiento persistente; IndexedDB sigue disponible.
      }

      const prepararConsultasIniciales = () =>
        ejecutarConLimite(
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
              datosIniciales.set(consulta.url, datos);
              if (
                consulta.url === "/ingresos/historial/examenes" &&
                Array.isArray(datos)
              ) {
                const idExamen =
                  rol === "DOCENTE"
                    ? datos.find((e) => e.sugerido)?.id
                    : undefined;
                if (idExamen)
                  await obtenerYConfirmarCache("/ingresos/historial", {
                    idExamen,
                    q: "",
                    tipo: "Todos",
                    pagina: 1,
                  });
              }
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

      const prepararOtrasFuncionesOffline = async () => {
        await prepararConsultasIniciales();
        if (!puedeUsarIngreso)
          publicarEstado({
            idUsuario: clave,
            estado: "preparando",
            fase: "otras-funciones",
            examenes: examenes.length,
            estudiantes: 0,
            completados: 0,
            total: 0,
            fallidos,
          });
        if (datosIniciales.has("/ingresos/historial/examenes") && vigente()) {
          try {
            const leerPagina = (pagina) =>
              obtenerYConfirmarCache("/ingresos/historial", {
                tipo: "Todos",
                pagina,
              });
            const primera = await leerPagina(1);
            if (primera.paginas > 100) fallidos++;
            await ejecutarConLimite(
              Array.from(
                { length: Math.min(100, primera.paginas) - 1 },
                (_, i) => i + 2,
              ),
              2,
              async (pagina) => {
                try {
                  await leerPagina(pagina);
                } catch {
                  fallidos++;
                }
              },
            );
          } catch {
            fallidos++;
          }
        }
        const prepararDetalles = async (items, crearUrl, etiqueta) => {
          const tareas = elementosDe(items)
            .map((item) => crearUrl(item))
            .filter(Boolean);
          await ejecutarConLimite(tareas, 3, async (url) => {
            try {
              await obtenerYConfirmarCache(url);
            } catch (error) {
              fallidos += 1;
              console.warn(`No se pudo preparar ${etiqueta}:`, url, error);
            }
          });
        };

        if (permisos.includes("GENERAR_REPORTES")) {
          const historiales = [
            [
              "/reportes/expulsados/historial",
              (item) => "/reportes/expulsados/" + idDeReporte(item),
            ],
            [
              "/reportes/asistencia/historial",
              (item) => `/reportes/asistencia/${idDeReporte(item)}`,
            ],
            [
              "/reportes/asistencia/ausentes/historial",
              (item) => `/reportes/asistencia/ausentes/${idDeReporte(item)}`,
            ],
            [
              "/reportes/accesos-incorrectos/historial",
              (item) => `/reportes/accesos-incorrectos/${idDeReporte(item)}`,
            ],
            [
              "/reportes/horarios/historial",
              (item) => `/reportes/horarios/${idDeReporte(item)}`,
            ],
          ];
          for (const [url, crearUrl] of historiales) {
            await prepararDetalles(
              datosIniciales.get(url),
              (item) => (idDeReporte(item) == null ? null : crearUrl(item)),
              "el detalle de un reporte",
            );
          }
        }

        if (permisos.includes("VER_AUDITORIA")) {
          await prepararDetalles(
            datosIniciales.get("/logs"),
            (item) => {
              const idLog = item.idLog ?? item.id ?? item.idAuditoria;
              return idLog == null ? null : `/logs/${idLog}`;
            },
            "un detalle de auditoría",
          );
        }

        if (permisos.includes("CONSULTAR_USUARIOS")) {
          const primeraPagina = datosIniciales.get("/usuarios/paginado");
          const totalPaginas = Number(primeraPagina?.totalPages) || 0;
          const limitePaginas = Math.min(totalPaginas, 500);
          if (totalPaginas > limitePaginas) fallidos += 1;
          await ejecutarConLimite(
            Array.from(
              { length: Math.max(0, limitePaginas - 1) },
              (_, indice) => ({
                url: "/usuarios/paginado",
                params: { page: indice + 1, size: 10 },
              }),
            ),
            3,
            async (consulta) => {
              try {
                await obtenerYConfirmarCache(consulta.url, consulta.params);
              } catch (error) {
                fallidos += 1;
                console.warn(
                  "No se pudo preparar una página del listado de usuarios:",
                  error,
                );
              }
            },
          );
        }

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
            const listaGestion =
              datosIniciales.get("/examenes") ||
              (await obtenerYConfirmarCache("/examenes"));
            datosIniciales.set("/examenes", listaGestion);
            const examenesGestion = Array.isArray(listaGestion)
              ? listaGestion
              : [];
            const materias = datosIniciales.get("/asignaturas");
            const tareasMaterias = (Array.isArray(materias) ? materias : [])
              .map(
                (materia) =>
                  materia.idAsignatura ?? materia.idMateria ?? materia.id,
              )
              .filter((id) => id != null)
              .flatMap((id) => [
                `/asignaturas/${id}`,
                `/asignaturas/${id}/grupos`,
                `/examenes/materias/${id}/plan-de-estudios`,
              ]);
            await ejecutarConLimite(tareasMaterias, 4, async (url) => {
              try {
                await obtenerYConfirmarCache(url);
              } catch (error) {
                fallidos += 1;
                console.warn(
                  "No se pudo preparar un catálogo académico:",
                  url,
                  error,
                );
              }
            });
            await ejecutarConLimite(examenesGestion, 4, async (examen) => {
              const idExamen = idDeExamen(examen);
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

        if (
          permisos.includes("GESTIONAR_HABILITACIONES") ||
          rol === "DOCENTE"
        ) {
          const idsExamenes = new Set(
            examenes
              .map(idDeExamen)
              .filter((id) => id != null)
              .map(String),
          );
          const examenesGestion = datosIniciales.get("/examenes");
          if (Array.isArray(examenesGestion)) {
            examenesGestion.forEach((examen) => {
              const id = idDeExamen(examen);
              if (id != null) idsExamenes.add(String(id));
            });
          }

          const tareas = [];
          for (const idExamen of idsExamenes) {
            if (permisos.includes("GESTIONAR_HABILITACIONES")) {
              tareas.push(`/habilitaciones/examenes/${idExamen}`);
            }
            if (rol === "DOCENTE") {
              tareas.push(
                "/situaciones-excepcionales/catalogo/examenes/" +
                  idExamen +
                  "/estudiantes",
                `/expulsiones/examenes/${idExamen}/estudiantes`,
                `/expulsiones/examenes/${idExamen}/historial`,
              );
            }
          }
          await ejecutarConLimite([...new Set(tareas)], 4, async (url) => {
            try {
              const respuesta = await obtenerYConfirmarCache(url);
              const datos = respuesta?.estudiantes ?? respuesta;
              if (
                url.includes("/habilitaciones/examenes/") &&
                Array.isArray(datos)
              ) {
                const coincidencia = url.match(
                  /\/habilitaciones\/examenes\/(\d+)/,
                );
                const idExamen = coincidencia?.[1];
                if (idExamen) {
                  await ejecutarConLimite(datos, 4, async (estudiante) => {
                    const idEstudiante = idDeUsuario(estudiante);
                    if (idEstudiante == null) return;
                    await Promise.allSettled([
                      obtenerYConfirmarCache(
                        `/habilitaciones/examenes/${idExamen}/estudiantes/${idEstudiante}`,
                      ),
                      obtenerYConfirmarCache(
                        `/habilitaciones/examenes/${idExamen}/estudiantes/${idEstudiante}/historial`,
                      ),
                    ]);
                  });
                }
              }
            } catch (error) {
              fallidos += 1;
              console.warn(
                "No se pudo preparar la vista de habilitaciones/expulsiones:",
                url,
                error,
              );
            }
          });
        }

        if (rol === "ESTUDIANTE") {
          try {
            const materias = await obtenerYConfirmarCache(
              "/inscripciones-qr/materias/estudiante",
            );
            datosIniciales.set(
              "/inscripciones-qr/materias/estudiante",
              materias,
            );
          } catch (error) {
            fallidos += 1;
            console.warn(
              "No se pudieron preparar las materias del estudiante:",
              error,
            );
          }
        }

        if (rol === "DOCENTE") {
          try {
            const situaciones = await obtenerYConfirmarCache(
              "/situaciones-excepcionales",
            );
            const lista = Array.isArray(situaciones)
              ? situaciones
              : situaciones?.content || situaciones?.items || [];
            const tareasSituaciones = lista
              .map((situacion) => situacion.idSituacion ?? situacion.id)
              .filter((id) => id != null)
              .map((id) => `/situaciones-excepcionales/${id}`);
            await ejecutarConLimite(tareasSituaciones, 3, async (url) => {
              try {
                await obtenerYConfirmarCache(url);
              } catch (error) {
                fallidos += 1;
                console.warn(
                  "No se pudo preparar el detalle de una situación:",
                  url,
                  error,
                );
              }
            });
          } catch (error) {
            fallidos += 1;
            console.warn(
              "No se pudo preparar el historial de situaciones:",
              error,
            );
          }
        }
      };

      if (!puedeUsarIngreso) {
        await prepararOtrasFuncionesOffline();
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

      if (!vigente()) return null;
      // Preparar primero las evaluaciones abiertas, sin descargar padrones históricos.
      try {
        const actuales = await obtenerYConfirmarCache(
          "/ingresos/examenes/identificar-documento/examenes",
        );
        examenes = actuales.filter(
          (e) =>
            Date.parse(e.inicio) <= Date.now() &&
            Date.now() < Date.parse(e.fin),
        );
        if (examenes.some((e) => !e.comprobanteOffline)) fallidos++;
      } catch (error) {
        fallidos++;
        console.warn("No se pudo actualizar el horario de ingreso", error);
      }
      const listas = new Array(examenes.length);
      await ejecutarConLimite(examenes, 4, async (examen, indice) => {
        try {
          const idExamen = Number(examen.idExamen);
          const [padron, qr] = await Promise.allSettled([
            obtenerYConfirmarCache(
              "/ingresos/examenes/" + idExamen + "/estudiantes",
            ),
            api
              .get("/ingresos/examenes/" + idExamen + "/codigos-qr-offline", {
                timeout: 30000,
              })
              .then(
                (r) =>
                  String(obtenerIdUsuarioActual()) === clave &&
                  guardarCodigosQrOffline(idExamen, r.data),
              ),
          ]);
          if (qr.status === "rejected" || !qr.value) fallidos++;
          if (padron.status === "rejected") throw padron.reason;
          const estudiantes = padron.value;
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

      const pares = puedeUsarIngreso
        ? listas.flatMap(({ examen, estudiantes }) =>
            estudiantes.map((estudiante) => ({ examen, estudiante })),
          )
        : [];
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
          fase: "control-ingreso",
          examenes: examenes.length,
          estudiantes: pares.length,
          completados,
          total,
          fallidos,
        });
      actualizar();

      await ejecutarConLimite(
        puedeUsarIngreso ? Array.from(estudiantesUnicos.values()) : [],
        4,
        async (estudiante) => {
          try {
            const perfil = await obtenerYConfirmarCache(
              "/ingresos/examenes/identificar-codigo",
              {
                codigo: estudiante.codigo,
              },
            );
            if (perfil.tieneFoto && vigente()) {
              await api.get(
                "/ingresos/examenes/identificar-codigo/" +
                  estudiante.idEstudiante +
                  "/foto",
                {
                  params: { codigo: estudiante.codigo },
                  responseType: "blob",
                  timeout: 15000,
                },
              );
            }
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

      if (!vigente()) return null;
      const fallosIngreso = fallidos;
      if (soloIngreso) {
        const estado = {
          ...base,
          estado: fallidos ? "parcial" : "listo",
          examenes: examenes.length,
          estudiantes: pares.length,
          completados,
          total,
          fallidos,
          fallosIngreso,
        };
        publicarEstado(estado);
        return estado;
      }
      publicarEstado({
        ...base,
        fase: "otras-funciones",
        examenes: examenes.length,
        estudiantes: pares.length,
        completados,
        total,
        fallidos,
        fallosIngreso,
      });
      if (vigente()) {
        try {
          await obtenerYConfirmarCache("/ingresos/examenes/disponibles");
        } catch {
          fallidos++;
        }
      }
      await prepararOtrasFuncionesOffline();
      if (rol === "DOCENTE" || permisos.includes("GENERAR_REPORTES")) {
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
        const examenesParaConsulta = examenes.length
          ? examenes
          : examenesParaReporte;
        const consultasReportes = [
          { url: "/ingresos/examenes/registrados" },
          { url: "/ingresos/examenes/registrados/resumen" },
          { url: "/ingresos/examenes/pendientes" },
          { url: "/carreras" },
          {
            url: "/ingresos/examenes/registrados/resumen/listado",
            params: { tipo: "RECHAZADOS" },
          },
          ...examenesParaConsulta.flatMap((examen) => {
            const idExamen = Number(idDeExamen(examen));
            if (!Number.isSafeInteger(idExamen) || idExamen <= 0) return [];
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

      const resultado = {
        idUsuario: clave,
        estado: fallidos ? "parcial" : "listo",
        fallosIngreso,
        examenes: examenes.length,
        estudiantes: pares.length,
        completados,
        total,
        fallidos,
      };
      const ultimo = leerEstadoPreparacionIngreso();
      if (ultimo?.idUsuario === clave && ultimo?.fase === "control-ingreso")
        return resultado;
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
  })().finally(() => preparacionesActivas.delete(tarea));

  preparacionesActivas.set(tarea, preparacion);
  return preparacion;
}
