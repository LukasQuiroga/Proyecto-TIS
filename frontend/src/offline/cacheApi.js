const NOMBRE_BD = "exampass-offline";
const VERSION_BD = 3;
const ALMACEN = "respuestas-get";
export const ALMACEN_COLA = "cola-operaciones";
const ALMACEN_QR = "codigos-qr-offline";
const MAX_RESPUESTAS_CACHEADAS = 10_000;
const MAX_BYTES_RESPUESTA = 10_000_000;
const MAX_BYTES_CACHE = 250_000_000;
const LIMPIAR_CADA_ESCRITURAS = 20;
let escriturasDesdeLimpieza = LIMPIAR_CADA_ESCRITURAS;
let bytesDesdeLimpieza = 0;
let aperturaBd;

function idUsuarioActual() {
  try {
    const sesion = JSON.parse(
      sessionStorage.getItem("exampass_sesion") || "null",
    );
    return sesion?.usuario?.idUsuario || null;
  } catch {
    return null;
  }
}

function abrirBd() {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (aperturaBd) return aperturaBd;

  aperturaBd = new Promise((resolve, reject) => {
    const solicitud = indexedDB.open(NOMBRE_BD, VERSION_BD);

    solicitud.onupgradeneeded = () => {
      const bd = solicitud.result;
      if (!bd.objectStoreNames.contains(ALMACEN)) {
        bd.createObjectStore(ALMACEN, { keyPath: "clave" });
      }
      if (!bd.objectStoreNames.contains(ALMACEN_COLA)) {
        bd.createObjectStore(ALMACEN_COLA, { keyPath: "id" });
      }
      if (!bd.objectStoreNames.contains(ALMACEN_QR)) {
        bd.createObjectStore(ALMACEN_QR, { keyPath: "clave" });
      }
    };
    solicitud.onsuccess = () => {
      const bd = solicitud.result;
      bd.onversionchange = () => {
        bd.close();
        aperturaBd = null;
      };
      resolve(bd);
    };
    solicitud.onerror = () => reject(solicitud.error);
    solicitud.onblocked = () =>
      reject(new Error("La base local está bloqueada."));
  }).catch((error) => {
    aperturaBd = null;
    throw error;
  });

  return aperturaBd;
}

export {
  abrirBd as abrirBaseOffline,
  idUsuarioActual as obtenerIdUsuarioActual,
};

function serializarParametros(parametros) {
  if (!parametros) return "";

  return Object.keys(parametros)
    .filter((nombre) => parametros[nombre] != null && parametros[nombre] !== "")
    .sort()
    .map(
      (nombre) =>
        `${encodeURIComponent(nombre)}=${encodeURIComponent(String(parametros[nombre]))}`,
    )
    .join("&");
}

function crearClave(config, idUsuario) {
  const metodo = (config.method || "get").toUpperCase();
  const base = new URL(config.baseURL || "/", window.location.origin);
  const ruta = (config.url || "").replace(/^\/+/, "");
  const prefijo = base.pathname.replace(/\/+$/, "");
  const url = new URL(`${prefijo}/${ruta}`, base.origin);
  const parametros = serializarParametros(config.params);
  const consulta = [url.searchParams.toString(), parametros]
    .filter(Boolean)
    .join("&");
  return `${idUsuario}|${metodo}|${url.pathname}${consulta ? `?${consulta}` : ""}`;
}

function contieneCampoSensible(valor) {
  if (!valor || typeof valor !== "object") return false;
  return Object.entries(valor).some(
    ([nombre, dato]) =>
      /password|contrasena|contraseña|token|secret|clave|codigoqr/i.test(
        nombre,
      ) || contieneCampoSensible(dato),
  );
}

function bytesRespuesta(data) {
  if (data instanceof Blob) return data.size;
  if (data instanceof ArrayBuffer) return data.byteLength;
  if (ArrayBuffer.isView(data)) return data.byteLength;

  const serializado = JSON.stringify(data);
  return serializado ? new TextEncoder().encode(serializado).byteLength : 0;
}

export async function guardarRespuestaGet(response) {
  const config = response.config;
  const idUsuario = idUsuarioActual();
  if (
    !idUsuario ||
    (config.method || "get").toLowerCase() !== "get" ||
    response.desdeCacheOffline ||
    !response.status ||
    response.status < 200 ||
    response.status >= 300 ||
    contieneCampoSensible(response.data)
  ) {
    return false;
  }

  try {
    const bytes = bytesRespuesta(response.data);
    if (!bytes) return false;
    if (bytes > MAX_BYTES_RESPUESTA) return false;

    const bd = await abrirBd();
    if (!bd) return false;
    let resolveGuardado;
    let rejectGuardado;
    const guardado = new Promise((resolve, reject) => {
      resolveGuardado = resolve;
      rejectGuardado = reject;
    });
    const transaccion = bd.transaction(ALMACEN, "readwrite");
    const almacen = transaccion.objectStore(ALMACEN);
    escriturasDesdeLimpieza += 1;
    bytesDesdeLimpieza += bytes;
    const revisarLimites =
      escriturasDesdeLimpieza >= LIMPIAR_CADA_ESCRITURAS ||
      bytesDesdeLimpieza >= MAX_BYTES_RESPUESTA;
    if (revisarLimites) {
      escriturasDesdeLimpieza = 0;
      bytesDesdeLimpieza = 0;
    }
    transaccion.oncomplete = resolveGuardado;
    transaccion.onerror = () => rejectGuardado(transaccion.error);
    transaccion.onabort = () => rejectGuardado(transaccion.error);
    almacen.put({
      clave: crearClave(config, idUsuario),
      idUsuario: String(idUsuario),
      data: response.data,
      status: response.status,
      actualizado: Date.now(),
      bytes,
    });
    if (revisarLimites) {
      const todas = almacen.getAll();
      todas.onsuccess = () => {
        const registros = todas.result.sort(
          (a, b) => a.actualizado - b.actualizado,
        );
        let totalBytes = registros.reduce((total, registro) => {
          const bytesRegistro = registro.bytes ?? bytesRespuesta(registro.data);
          return total + bytesRegistro;
        }, 0);

        while (
          registros.length > MAX_RESPUESTAS_CACHEADAS ||
          totalBytes > MAX_BYTES_CACHE
        ) {
          const antiguo = registros.shift();
          if (!antiguo) break;
          totalBytes -= antiguo.bytes ?? bytesRespuesta(antiguo.data);
          almacen.delete(antiguo.clave);
        }
      };
      todas.onerror = () => {
        try {
          transaccion.abort();
        } catch {
          rejectGuardado(todas.error);
        }
      };
    }
    await guardado;
    return true;
  } catch (error) {
    console.warn("No se pudo guardar la consulta para uso offline:", error);
    return false;
  }
}

export async function guardarCodigosQrOffline(idExamen, codigos) {
  const idUsuario = idUsuarioActual();
  if (!idUsuario || !idExamen || !Array.isArray(codigos)) return false;

  const normalizados = codigos.filter(
    (codigo) =>
      codigo &&
      String(codigo.idExamen) === String(idExamen) &&
      codigo.codigoQr &&
      codigo.idEstudiante,
  );
  const bd = await abrirBd();
  if (!bd) return false;

  return new Promise((resolve, reject) => {
    const clave = `${idUsuario}|${idExamen}`;
    const transaccion = bd.transaction(ALMACEN_QR, "readwrite");
    transaccion.objectStore(ALMACEN_QR).put({
      clave,
      idUsuario: String(idUsuario),
      idExamen: String(idExamen),
      codigos: normalizados,
      actualizado: Date.now(),
    });
    transaccion.oncomplete = () => resolve(true);
    transaccion.onerror = () => reject(transaccion.error);
    transaccion.onabort = () => reject(transaccion.error);
  }).catch((error) => {
    console.warn("No se pudieron guardar los QR para uso sin conexión:", error);
    return false;
  });
}

export async function buscarCodigoQrOffline(codigoQr) {
  const idUsuario = idUsuarioActual();
  if (!idUsuario || !codigoQr) return null;

  try {
    const bd = await abrirBd();
    if (!bd) return null;

    return await new Promise((resolve, reject) => {
      const solicitud = bd
        .transaction(ALMACEN_QR, "readonly")
        .objectStore(ALMACEN_QR)
        .openCursor(IDBKeyRange.bound(`${idUsuario}|`, `${idUsuario}|\uffff`));
      solicitud.onsuccess = () => {
        const cursor = solicitud.result;
        if (!cursor) return resolve(null);
        const codigo = cursor.value.codigos.find(
          (c) => c.codigoQr === codigoQr,
        );
        if (codigo && cursor.value.idUsuario === String(idUsuario))
          resolve(codigo);
        else cursor.continue();
      };
      solicitud.onerror = () => reject(solicitud.error);
    });
  } catch (error) {
    console.warn("No se pudo consultar el QR guardado:", error);
    return null;
  }
}

export async function obtenerRespuestaGet(config) {
  const idUsuario = idUsuarioActual();
  if (!idUsuario || (config.method || "get").toLowerCase() !== "get")
    return null;

  try {
    const bd = await abrirBd();
    if (!bd) return null;

    const ruta =
      crearClave(config, idUsuario).split("|GET|")[1]?.split("?")[0] || "";
    if (
      !navigator.onLine &&
      ruta.endsWith("/ingresos/historial") &&
      !config.paginaLocal
    ) {
      const historial = await filtrarHistorial(config, idUsuario);
      if (historial) return historial;
    }
    if (
      !navigator.onLine &&
      ruta.endsWith("/reportes/asistencia/examenes") &&
      (config.params?.buscar || config.params?.fecha)
    ) {
      const copia = await obtenerRespuestaGet({ ...config, params: {} });
      if (Array.isArray(copia?.data)) {
        const { buscar, fecha } = config.params;
        return {
          ...copia,
          config,
          data: copia.data.filter(
            (e) =>
              (!fecha || e.fechaExamen === fecha) &&
              [e.nombreExamen, e.codigoExamen, e.asignatura].some((valor) =>
                normalizarTexto(valor).includes(normalizarTexto(buscar)),
              ),
          ),
        };
      }
    }
    if (ruta.endsWith("/usuarios/paginado")) {
      const listadoCompleto = await obtenerListadoUsuariosOffline(
        bd,
        idUsuario,
        ruta,
        config.params || {},
        config,
      );
      if (listadoCompleto) return listadoCompleto;
    }

    return await new Promise((resolve, reject) => {
      const transaccion = bd.transaction(ALMACEN, "readonly");
      const solicitud = transaccion
        .objectStore(ALMACEN)
        .get(crearClave(config, idUsuario));
      solicitud.onsuccess = () => {
        const registro = solicitud.result;
        if (!registro || registro.idUsuario !== String(idUsuario)) {
          resolve(null);
          return;
        }

        resolve({
          data: registro.data,
          status: registro.status,
          statusText: "Respuesta local offline",
          headers: {},
          config,
          request: null,
          desdeCacheOffline: true,
          cacheActualizada: registro.actualizado,
          cacheBytes: registro.bytes,
        });
      };
      solicitud.onerror = () => reject(solicitud.error);
    });
  } catch (error) {
    console.warn("No se pudo leer la consulta guardada offline:", error);
    return null;
  }
}

function normalizarTexto(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

// No calcular totales parciales si faltan páginas o si los registros cambiaron entre descargas.
async function filtrarHistorial(config, idUsuario) {
  const { idExamen, q, tipo = "Todos", pagina = 1 } = config.params || {};
  if (!q && tipo === "Todos" && !idExamen) return null;
  const leer = (numero) =>
    obtenerRespuestaGet({
      ...config,
      paginaLocal: true,
      params: { tipo: "Todos", pagina: numero },
    });
  const primera = await leer(1);
  const paginas = primera?.data?.paginas;
  if (!Number.isInteger(paginas) || paginas < 1 || paginas > 100) return null;
  const partes = await Promise.all(
    Array.from({ length: paginas }, (_, i) => (i ? leer(i + 1) : primera)),
  );
  if (
    idUsuarioActual() !== idUsuario ||
    partes.some(
      (p, i) =>
        p?.data?.pagina !== i + 1 || p.data.total !== primera.data.total,
    )
  )
    return null;
  const todos = partes.flatMap((p) => p.data.registros);
  if (
    todos.length !== primera.data.total ||
    new Set(todos.map((r) => [r.tipo, r.idExamen, r.id].join("-"))).size !==
      todos.length
  )
    return null;
  const grupo = todos.filter(
    (r) =>
      (!idExamen || String(r.idExamen) === String(idExamen)) &&
      [r.codigo, r.estudiante].some((valor) =>
        normalizarTexto(valor).includes(normalizarTexto(q)),
      ),
  );
  const filas = grupo.filter((r) => tipo === "Todos" || r.tipo === tipo);
  const contar = (clase) => grupo.filter((r) => r.tipo === clase).length;
  const cantidad = Math.max(1, Math.ceil(filas.length / 10));
  const actual = Math.min(cantidad, Math.max(1, Number(pagina)));
  return {
    ...primera,
    config,
    data: {
      asistencias: contar("Asistencia"),
      incidentes: contar("Incidente"),
      faltantes: contar("Faltante"),
      licencias: contar("Licencia"),
      duplicados: grupo.filter(
        (r) => r.tipo === "Incidente" && r.detalle === "Ingreso duplicado",
      ).length,
      registros: filas.slice((actual - 1) * 10, actual * 10),
      total: filas.length,
      paginas: cantidad,
      pagina: actual,
    },
  };
}

async function obtenerListadoUsuariosOffline(
  bd,
  idUsuario,
  ruta,
  params,
  config,
) {
  try {
    const prefijo = `${idUsuario}|GET|${ruta}?`;
    const registros = await new Promise((resolve, reject) => {
      const solicitud = bd
        .transaction(ALMACEN, "readonly")
        .objectStore(ALMACEN)
        .getAll();
      solicitud.onsuccess = () => resolve(solicitud.result);
      solicitud.onerror = () => reject(solicitud.error);
    });
    const paginas = registros
      .filter(
        (registro) =>
          registro.idUsuario === String(idUsuario) &&
          registro.clave.startsWith(prefijo),
      )
      .map((registro) => {
        const consulta = new URLSearchParams(
          registro.clave.slice(prefijo.length),
        );
        const tieneFiltros = [...consulta.keys()].some(
          (nombre) => !["page", "size"].includes(nombre),
        );
        return {
          consulta,
          tieneFiltros,
          data: registro.data,
          actualizado: registro.actualizado,
        };
      })
      .filter(
        (pagina) => !pagina.tieneFiltros && Array.isArray(pagina.data?.content),
      );

    if (!paginas.length) return null;
    const tamanios = [
      ...new Set(
        paginas.map((pagina) => Number(pagina.consulta.get("size")) || 10),
      ),
    ].sort((a, b) => (a === 10 ? -1 : b === 10 ? 1 : a - b));
    let tamanioBase;
    let paginasPorNumero;
    let primera;
    let totalPaginasBase;
    for (const tamanio of tamanios) {
      const candidatas = new Map(
        paginas
          .filter((pagina) => Number(pagina.consulta.get("size")) === tamanio)
          .map((pagina) => [
            Number(pagina.consulta.get("page")) || 0,
            pagina.data,
          ]),
      );
      const primeraCandidata = candidatas.get(0);
      const totalCandidatas = Number(primeraCandidata?.totalPages) || 1;
      if (
        primeraCandidata &&
        candidatas.size >= totalCandidatas &&
        Array.from({ length: totalCandidatas }, (_, index) =>
          candidatas.has(index),
        ).every(Boolean)
      ) {
        tamanioBase = tamanio;
        paginasPorNumero = candidatas;
        primera = primeraCandidata;
        totalPaginasBase = totalCandidatas;
        break;
      }
    }
    if (!primera) return null;

    const todos = Array.from(
      { length: totalPaginasBase },
      (_, numero) => paginasPorNumero.get(numero)?.content || [],
    ).flat();
    const buscar = (valor) =>
      String(valor ?? "")
        .trim()
        .toLocaleLowerCase();
    const filtros = Object.fromEntries(
      Object.entries(params).map(([nombre, valor]) => [nombre, buscar(valor)]),
    );
    const filtrados = todos.filter((usuario) => {
      const campos = {
        nombre: usuario.nombre,
        apellido: usuario.apellido,
        ci: usuario.carnetIdentidad,
        correo: usuario.correo,
        rol: usuario.nombreRol,
      };
      if (
        Object.entries(campos).some(
          ([campo, valor]) =>
            filtros[campo] && !buscar(valor).includes(filtros[campo]),
        )
      )
        return false;
      if (filtros.estado) {
        const activo = Boolean(usuario.activo);
        if ((filtros.estado === "activo") !== activo) return false;
      }
      return true;
    });
    const pagina = Math.max(0, Number(params.page) || 0);
    const size = Math.max(1, Number(params.size) || tamanioBase);
    const content = filtrados.slice(pagina * size, (pagina + 1) * size);
    return {
      data: {
        ...primera,
        content,
        totalElements: filtrados.length,
        totalPages: Math.ceil(filtrados.length / size),
        number: pagina,
        size,
        numberOfElements: content.length,
        first: pagina === 0,
        last: pagina >= Math.ceil(filtrados.length / size) - 1,
        empty: content.length === 0,
      },
      status: 200,
      statusText: "Listado local offline",
      headers: {},
      config,
      request: null,
      desdeCacheOffline: true,
      cacheActualizada: Math.min(
        ...paginas.map((registro) => registro.actualizado || Date.now()),
      ),
    };
  } catch (error) {
    console.warn("No se pudo construir el listado local de usuarios:", error);
    return null;
  }
}

export async function buscarEstudianteIdentificadoOffline(tipo, valor) {
  const idUsuario = idUsuarioActual();
  const campo =
    tipo === "id"
      ? "idEstudiante"
      : tipo === "documento"
        ? "documentoIdentidad"
        : "codigoUniversitario";
  const buscado = String(valor ?? "")
    .trim()
    .toLocaleLowerCase();
  if (!idUsuario || !buscado) return null;

  try {
    const bd = await abrirBd();
    if (!bd) return null;

    return await new Promise((resolve, reject) => {
      const solicitud = bd
        .transaction(ALMACEN, "readonly")
        .objectStore(ALMACEN)
        .getAll();
      solicitud.onsuccess = () => {
        const prefijo = `${idUsuario}|GET|`;
        const perfiles = solicitud.result
          .filter(
            (registro) =>
              registro.idUsuario === String(idUsuario) &&
              registro.clave.startsWith(prefijo) &&
              registro.clave.includes("/ingresos/examenes/identificar-codigo?"),
          )
          .map((registro) => registro.data)
          .filter((perfil) => perfil && typeof perfil === "object");
        const coincidencias = perfiles.filter(
          (perfil) =>
            String(perfil[campo] ?? "")
              .trim()
              .toLocaleLowerCase() === buscado,
        );
        resolve(coincidencias.length === 1 ? coincidencias[0] : null);
      };
      solicitud.onerror = () => reject(solicitud.error);
    });
  } catch (error) {
    console.warn("No se pudo buscar en el padrón local:", error);
    return null;
  }
}

// Descarta listados y resúmenes sin borrar los QR de otros exámenes ni la cola de sincronización.
export async function invalidarCacheExamen(idExamen) {
  const ids = new Set([].concat(idExamen).map(String));
  try {
    const bd = await abrirBd();
    if (!bd) return;
    await new Promise((resolve, reject) => {
      const tx = bd.transaction([ALMACEN, ALMACEN_QR], "readwrite");
      const respuestas = tx.objectStore(ALMACEN);
      const qr = tx.objectStore(ALMACEN_QR);
      respuestas.openKeyCursor().onsuccess = (evento) => {
        const cursor = evento.target.result;
        if (!cursor) return;
        const ruta = String(cursor.key).split("|")[2] || "";
        if (
          /\/(asignaturas|materias|inscripciones-qr|examenes|ingresos|reportes|expulsiones|habilitaciones|situaciones-excepcionales|intentos-no-autorizados)([/?]|$)/.test(
            ruta,
          )
        ) {
          respuestas.delete(cursor.key);
        }
        cursor.continue();
      };
      qr.openKeyCursor().onsuccess = (evento) => {
        const cursor = evento.target.result;
        if (!cursor) return;
        if (ids.has(String(cursor.key).split("|")[1])) qr.delete(cursor.key);
        cursor.continue();
      };
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
    });
  } catch (error) {
    console.warn("No se pudo actualizar la caché de exámenes:", error);
  }
}

export async function limpiarCacheOffline() {
  try {
    const bd = await abrirBd();
    if (!bd) return;

    await new Promise((resolve, reject) => {
      const almacenes = bd.objectStoreNames.contains(ALMACEN_QR)
        ? [ALMACEN, ALMACEN_QR]
        : [ALMACEN];
      const transaccion = bd.transaction(almacenes, "readwrite");
      transaccion.objectStore(ALMACEN).clear();
      if (bd.objectStoreNames.contains(ALMACEN_QR)) {
        transaccion.objectStore(ALMACEN_QR).clear();
      }
      transaccion.oncomplete = resolve;
      transaccion.onerror = () => reject(transaccion.error);
      transaccion.onabort = () => reject(transaccion.error);
    });
  } catch (error) {
    console.warn("No se pudo limpiar la caché local:", error);
  }
}
