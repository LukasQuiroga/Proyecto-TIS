const normalizar = (texto) =>
  String(texto || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const normalizarRol = (rol) => normalizar(rol).replace(/\s/g, "");

const usaCorreoInstitucional = (rol) =>
  ["estudiante"].includes(normalizarRol(rol));

const correoInstitucional = (codigoSis) => {
  const codigo = String(codigoSis || "").trim();
  return /^\d+$/.test(codigo) ? `${codigo}@est.umss.edu` : "";
};

const COLUMNAS_ARCHIVO = [
  "Nombres",
  "Apellidos",
  "Correo electrónico (opcional para estudiantes)",
  "Rol (Estudiante por defecto)",
  "Estado",
  "Código universitario (estudiantes)",
  "Carreras (Estudiantes)",
];

const COLUMNAS_CSV = [
  {
    campo: "nombres",
    etiquetas: ["nombres", "nombre", "nombres y apellidos", "nombre completo"],
  },
  {
    campo: "apellidos",
    etiquetas: ["apellidos", "apellido", "apellidos del usuario"],
  },
  {
    campo: "correo",
    etiquetas: [
      "correo",
      "correo electronico",
      "correo institucional",
      "email",
      "e mail",
    ],
  },
  {
    campo: "rol",
    etiquetas: ["rol", "perfil", "rol del usuario", "tipo de usuario"],
  },
  {
    campo: "estado",
    etiquetas: ["estado", "estado del usuario"],
  },
  {
    campo: "codigoSis",
    etiquetas: [
      "codigo universitario",
      "codigo sis",
      "codigo de estudiante",
      "codigo",
      "carnet de estudiante",
    ],
  },
  {
    campo: "carreras",
    etiquetas: [
      "carrera",
      "carreras",
      "carrera del estudiante",
      "carreras del estudiante",
    ],
  },
];

const COLUMNAS_REQUERIDAS = ["nombres", "apellidos"];

const DELIMITADORES_CSV = [",", ";", "\t"];

const CORREO_ESPERADO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const errorArchivo = (mensaje) => {
  const error = new Error(mensaje);

  error.esFormatoCsv = true;

  return error;
};

const columnaDeEncabezado = (celda) => {
  const texto = normalizar(celda).replace(/\s+/g, " ").trim();

  if (!texto) {
    return null;
  }

  const exacta = COLUMNAS_CSV.find((columna) =>
    columna.etiquetas.includes(texto),
  );

  if (exacta) {
    return exacta.campo;
  }

  const porPrefijo = COLUMNAS_CSV.find((columna) =>
    columna.etiquetas.some((etiqueta) => texto.startsWith(etiqueta)),
  );

  return porPrefijo ? porPrefijo.campo : null;
};

const esFilaEncabezado = (celdas) => {
  const coincidencias = (celdas || []).filter(
    (celda) => columnaDeEncabezado(celda) !== null,
  ).length;

  return coincidencias >= 3;
};

const contarDelimitadores = (texto, delimitador) => {
  let entreComillas = false;

  let total = 0;

  for (let i = 0; i < texto.length; i++) {
    const caracter = texto[i];

    if (caracter === '"') {
      entreComillas = !entreComillas;
    } else if (!entreComillas && caracter === delimitador) {
      total++;
    }
  }

  return total;
};

const detectarDelimitador = (texto) => {
  const muestra = String(texto || "")
    .split(/\r?\n/)
    .slice(0, 20)
    .join("\n");

  const candidatos = DELIMITADORES_CSV.map((delimitador) => ({
    delimitador,
    total: contarDelimitadores(muestra, delimitador),
  })).sort((primero, segundo) => segundo.total - primero.total);

  return candidatos[0].total > 0 ? candidatos[0].delimitador : ",";
};

const indicesDesdeEncabezado = (celdas) => {
  const encabezadosCI = [
    "documento",
    "documento de identidad",
    "documento identidad",
    "documento de identidad del usuario",
    "carnet",
    "carnet de identidad",
    "ci",
    "nro de documento",
    "numero de documento",
  ];

  const contieneCI = (celdas || []).some((celda) => {
    const encabezado = normalizar(celda).replace(/\s+/g, " ").trim();

    return encabezadosCI.includes(encabezado);
  });

  if (contieneCI) {
    throw errorArchivo(
      "El archivo contiene una columna no permitida. " +
        "Utilice el formato de la plantilla CSV.",
    );
  }

  const mapa = {};

  (celdas || []).forEach((celda, indice) => {
    const campo = columnaDeEncabezado(celda);

    if (campo && mapa[campo] === undefined) {
      mapa[campo] = indice;
    }
  });

  const faltantes = COLUMNAS_REQUERIDAS.filter(
    (campo) => mapa[campo] === undefined,
  );

  if (faltantes.length > 0) {
    const nombresFaltantes = faltantes
      .map(
        (campo) =>
          COLUMNAS_CSV.find((columna) => columna.campo === campo).etiquetas[0],
      )
      .join(", ");

    throw errorArchivo(
      "El archivo no tiene las columnas requeridas. " +
        "Se esperaban: " +
        COLUMNAS_ARCHIVO.join(", ") +
        ". " +
        "Faltan: " +
        nombresFaltantes +
        ".",
    );
  }

  return mapa;
};

const indicesPosicionales = () => {
  const mapa = {};

  COLUMNAS_CSV.forEach((columna, indice) => {
    mapa[columna.campo] = indice;
  });

  return mapa;
};

const validarFilaLocal = (fila) => {
  const errores = [...(fila.erroresLocales || [])];

  if (!(fila.nombres || "").trim()) {
    errores.push("El nombre es obligatorio");
  }

  if (!(fila.apellidos || "").trim()) {
    errores.push("El apellido es obligatorio");
  }

  const rol = (fila.rol || "").trim() || "Estudiante";
  const codigoSis = (fila.codigoSis || "").trim();

  if (usaCorreoInstitucional(rol)) {
    if (!codigoSis) {
      errores.push("El código universitario es obligatorio");
    } else if (!/^\d+$/.test(codigoSis)) {
      errores.push("Código inválido");
    } else if (codigoSis.length > 15) {
      errores.push(
        "El código universitario no puede superar los 15 caracteres",
      );
    }

    if (!(fila.carreras || "").trim()) {
      errores.push("La carrera es obligatoria");
    }
  } else {
    const correo = (fila.correo || "").trim();

    if (!correo) {
      errores.push("El correo es obligatorio");
    } else if (!CORREO_ESPERADO.test(correo)) {
      errores.push("Correo electrónico inválido");
    }
  }

  return [...new Set(errores)];
};

const combinarValidaciones = (filasRespuesta, filasEnviadas) => {
  const erroresPorFila = new Map(
    filasEnviadas.map((fila) => [fila.fila, validarFilaLocal(fila)]),
  );

  return filasRespuesta.map((fila) => {
    const erroresLocales = erroresPorFila.get(fila.fila) || [];

    if (erroresLocales.length === 0) {
      return fila;
    }

    return {
      ...fila,
      estado: "Inválido",
      observaciones: [
        ...new Set([...erroresLocales, ...(fila.observaciones || [])]),
      ],
    };
  });
};

function separarRegistros(texto, delimitador, primeraLinea = 1) {
  const registros = [];

  let celdas = [];

  let campo = "";

  let entreComillas = false;

  let linea = primeraLinea;
  let inicio = primeraLinea;

  const empujar = () => {
    celdas.push(campo);

    campo = "";

    if (celdas.some((valor) => valor.trim() !== "")) {
      registros.push({
        linea: inicio,
        celdas,
      });
    }

    celdas = [];
  };

  const textoLimpio = (texto || "").replace(/^\uFEFF/, "");

  for (let i = 0; i < textoLimpio.length; i++) {
    const caracter = textoLimpio[i];

    if (entreComillas) {
      if (caracter === '"') {
        if (textoLimpio[i + 1] === '"') {
          campo += '"';
          i++;
        } else {
          entreComillas = false;
        }
      } else {
        if (
          caracter === "\n" ||
          (caracter === "\r" && textoLimpio[i + 1] !== "\n")
        )
          linea++;
        campo += caracter;
      }
    } else if (caracter === '"') {
      entreComillas = true;
    } else if (caracter === delimitador) {
      celdas.push(campo);
      campo = "";
    } else if (caracter === "\n") {
      empujar();
      inicio = ++linea;
    } else if (caracter === "\r") {
      if (textoLimpio[i + 1] === "\n") {
        i++;
      }

      empujar();
      inicio = ++linea;
    } else {
      campo += caracter;
    }
  }

  if (entreComillas)
    throw errorArchivo("Fila " + inicio + ": faltan comillas de cierre.");
  if (campo !== "" || celdas.some((valor) => valor.trim() !== "")) {
    empujar();
  }

  return registros;
}

function convertirFilas(registros) {
  const hayEncabezado =
    registros.length > 0 && esFilaEncabezado(registros[0].celdas);

  const indices = hayEncabezado
    ? indicesDesdeEncabezado(registros[0].celdas)
    : indicesPosicionales();

  return registros.slice(hayEncabezado ? 1 : 0).map((registro) => {
    const celdas = registro.celdas;

    const erroresLocales = [];

    if (celdas.length > COLUMNAS_CSV.length) {
      erroresLocales.push(
        "La fila tiene " +
          celdas.length +
          " columnas y se esperaban " +
          COLUMNAS_CSV.length,
      );
    }

    const valor = (campo) => (celdas[indices[campo]] || "").trim();

    const rol = valor("rol") || "Estudiante";
    const codigoSis = valor("codigoSis");

    return {
      fila: registro.linea,

      nombres: valor("nombres"),

      apellidos: valor("apellidos"),

      correo: usaCorreoInstitucional(rol)
        ? correoInstitucional(codigoSis)
        : valor("correo"),

      rol,

      estado: valor("estado"),

      codigoSis,

      carreras: valor("carreras"),

      erroresLocales,
    };
  });
}

// Al guardar una plantilla de una sola columna, algunas hojas de cálculo
// envuelven cada registro completo entre comillas y duplican las internas.
function leerUsuariosCSV(texto) {
  const primera = texto
    .replace(/^\uFEFF/, "")
    .trimStart()
    .split(/\r\n?|\n/, 1)[0];
  if (!primera) return [];
  const separador = detectarDelimitador(primera);
  // Algunas hojas guardan la fila con punto y coma en una sola celda
  // seguida de columnas vacías. Al borrar el nombre puede sobrar una comilla.
  const sufijo = primera.match(/,+$/)?.[0];
  if (separador === ";" && sufijo && esFilaEncabezado(primera.split(";"))) {
    texto = texto.replace(/^[^\r\n]+/gm, (linea) => {
      if (!linea.endsWith(sufijo)) return linea;
      const celda = linea.slice(0, -sufijo.length);
      if (!celda.startsWith('"') || !celda.endsWith('"""')) return celda;
      const interior = celda.slice(1, -1).replaceAll('""', '"');
      return interior.replace(/^";"/, ';"');
    });
  }
  const registros = separarRegistros(texto, separador);
  if (!registros.length) return [];
  const primeraFila = registros[0].celdas;
  const interno =
    primeraFila.length === 1 ? detectarDelimitador(primeraFila[0]) : separador;
  const filas = registros.map((registro) => {
    if (primeraFila.length !== 1 || registro.celdas.length !== 1)
      return registro;
    const contenido = registro.celdas[0];
    if (!contenido.includes(interno)) return registro;
    const partes = separarRegistros(contenido, interno, registro.linea);
    if (partes.length !== 1) return registro;
    return { linea: registro.linea, celdas: partes[0].celdas };
  });
  if (filas.every((fila) => fila.celdas.length === 1)) {
    throw errorArchivo(
      "No se pudieron separar las columnas. Use la plantilla con punto y coma, coma o tabulación.",
    );
  }
  return convertirFilas(filas);
}

const campos = {
  nombres: /^(el )?nombre\b/i,
  apellidos: /^(el )?apellido\b/i,
  correo: /^(el )?correo\b/i,
  rol: /^rol\b/i,
  codigoSis: /^(el )?código\b/i,
  carreras: /^(la )?carrera\b/i,
};

function erroresDeCampo(fila, campo) {
  return (Array.isArray(fila.observaciones) ? fila.observaciones : [])
    .filter((mensaje) => campos[campo].test(mensaje))
    .join(" | ");
}

export {
  normalizar,
  usaCorreoInstitucional,
  correoInstitucional,
  COLUMNAS_ARCHIVO,
  validarFilaLocal,
  combinarValidaciones,
  leerUsuariosCSV,
  erroresDeCampo,
};
