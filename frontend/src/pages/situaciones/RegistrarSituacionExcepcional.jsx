import { FiInfo, FiSearch, FiUploadCloud, FiSave } from "react-icons/fi";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  obtenerCatalogoExamenes,
  obtenerEstudiantesExamen,
  registrarSituacionExcepcional,
  adjuntarEvidenciaSituacion,
  obtenerErrorSituacion,
} from "../../services/situacionExcepcionalService";

import "./RegistrarSituacionExcepcional.css";

const obtenerDatosIniciales = () => {
  const ahora = new Date();

  const formato = new Intl.DateTimeFormat("es-BO", {
    timeZone: "America/La_Paz",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  const partes = Object.fromEntries(
    formato.formatToParts(ahora).map(({ type, value }) => [type, value]),
  );

  return {
    idExamen: "",
    idEstudiante: "",
    tipoSituacion: "",
    descripcion: "",
    fechaOcurrencia: `${partes.year}-${partes.month}-${partes.day}`,
    horaOcurrencia: `${partes.hour}:${partes.minute}`,
  };
};

const TAMANO_MAXIMO = 5 * 1024 * 1024;
const FECHA_MINIMA = "1900-01-01";
const FECHA_MAXIMA = "2100-12-31";

const TIPOS_ARCHIVO = ["application/pdf", "image/jpeg", "image/png"];

const obtenerOcurrenciaSegunExamen = (examen) => {
  const ahora = obtenerDatosIniciales();

  const ocurrenciaActual = {
    fechaOcurrencia: ahora.fechaOcurrencia,
    horaOcurrencia: ahora.horaOcurrencia,
  };

  if (!examen?.fechaExamen || !examen?.horaInicio || !examen?.horaFin) {
    return ocurrenciaActual;
  }

  const fecha = examen.fechaExamen;
  const horaInicio = examen.horaInicio.slice(0, 5);
  const horaFin = examen.horaFin.slice(0, 5);

  const inicio = `${fecha}T${horaInicio}`;
  const fin = `${fecha}T${horaFin}`;
  const actual = `${ahora.fechaOcurrencia}T${ahora.horaOcurrencia}`;

  if (fin <= inicio) {
    return ocurrenciaActual;
  }

  if (actual < inicio) {
    return {
      fechaOcurrencia: fecha,
      horaOcurrencia: horaInicio,
    };
  }

  if (actual > fin) {
    return {
      fechaOcurrencia: fecha,
      horaOcurrencia: horaFin,
    };
  }

  return ocurrenciaActual;
};

const obtenerAdvertenciaHorario = (examen, fecha, hora) => {
  if (!examen || !fecha || !hora) {
    return "";
  }

  const { fechaExamen, horaInicio, horaFin } = examen;

  if (!fechaExamen || !horaInicio || !horaFin) {
    return "El examen seleccionado no tiene un horario completo configurado.";
  }

  const inicio = `${fechaExamen}T${horaInicio.slice(0, 5)}`;
  const fin = `${fechaExamen}T${horaFin.slice(0, 5)}`;
  const ocurrencia = `${fecha}T${hora}`;

  if (fin <= inicio) {
    return "El examen seleccionado tiene un horario inválido.";
  }

  if (ocurrencia < inicio) {
    return (
      "La fecha y hora de ocurrencia son anteriores al inicio del examen. " +
      "Puede continuar con el registro."
    );
  }

  if (ocurrencia > fin) {
    return (
      "El examen ya ha finalizado según la fecha y hora de ocurrencia indicadas. " +
      "Puede continuar con el registro."
    );
  }

  return "";
};

function RegistrarSituacionExcepcional() {
  const navigate = useNavigate();

  const [datos, setDatos] = useState(obtenerDatosIniciales);
  const [examenes, setExamenes] = useState([]);
  const [estudiantes, setEstudiantes] = useState([]);
  const [mostrarOpciones, setMostrarOpciones] = useState(false);
  const [busquedaEstudiante, setBusquedaEstudiante] = useState("");

  const [archivo, setArchivo] = useState(null);
  const [claveArchivo, setClaveArchivo] = useState(0);

  const [cargandoExamenes, setCargandoExamenes] = useState(true);
  const [cargandoEstudiantes, setCargandoEstudiantes] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const [errores, setErrores] = useState({});
  const [errorCarga, setErrorCarga] = useState("");
  const [errorGeneral, setErrorGeneral] = useState("");
  const [aviso, setAviso] = useState("");

  const [idRegistrado, setIdRegistrado] = useState(null);
  const [finalizado, setFinalizado] = useState(false);
  const [registroSinIdentificador, setRegistroSinIdentificador] =
    useState(false);

  useEffect(() => {
    let activo = true;

    const cargarExamenes = async () => {
      try {
        const respuesta = await obtenerCatalogoExamenes();
        const lista = Array.isArray(respuesta.data) ? respuesta.data : [];

        if (activo) {
          setExamenes(lista);
          setErrorCarga("");
        }
      } catch (error) {
        if (activo) {
          setErrorCarga(
            obtenerErrorSituacion(error, "No se pudieron cargar los exámenes."),
          );
        }
      } finally {
        if (activo) {
          setCargandoExamenes(false);
        }
      }
    };

    cargarExamenes();

    return () => {
      activo = false;
    };
  }, []);

  useEffect(() => {
    if (!datos.idExamen) {
      return undefined;
    }

    let activo = true;

    const cargarEstudiantes = async () => {
      setCargandoEstudiantes(true);

      try {
        const respuesta = await obtenerEstudiantesExamen(datos.idExamen);

        if (activo) {
          setEstudiantes(Array.isArray(respuesta.data) ? respuesta.data : []);
        }
      } catch (error) {
        if (activo) {
          setEstudiantes([]);
          setErrorCarga(
            obtenerErrorSituacion(
              error,
              "No se pudieron cargar los estudiantes del examen.",
            ),
          );
        }
      } finally {
        if (activo) {
          setCargandoEstudiantes(false);
        }
      }
    };

    cargarEstudiantes();

    return () => {
      activo = false;
    };
  }, [datos.idExamen]);

  const textoBusquedaEstudiante = busquedaEstudiante
    .trim()
    .toLocaleLowerCase("es");

  const estudiantesFiltrados = estudiantes.filter((estudiante) =>
    [
      estudiante.nombreEstudiante,
      estudiante.codigoSis,
      estudiante.carnetIdentidad,
    ].some((valor) =>
      String(valor ?? "")
        .toLocaleLowerCase("es")
        .includes(textoBusquedaEstudiante),
    ),
  );

  const examenSeleccionado = examenes.find(
    (examen) => String(examen.idExamen) === String(datos.idExamen),
  );

  const advertenciaHorario = obtenerAdvertenciaHorario(
    examenSeleccionado,
    datos.fechaOcurrencia,
    datos.horaOcurrencia,
  );

  const actualizarCampo = (campo, valor) => {
    const ocurrencia =
      campo === "idExamen"
        ? obtenerOcurrenciaSegunExamen(
            examenes.find(
              (examen) => String(examen.idExamen) === String(valor),
            ),
          )
        : {};

    setDatos((anterior) => ({
      ...anterior,
      [campo]: valor,
      ...(campo === "idExamen"
        ? {
            idEstudiante: "",
            ...ocurrencia,
          }
        : {}),
    }));

    if (campo === "idExamen") {
      setEstudiantes([]);
      setBusquedaEstudiante("");
      setErrorCarga("");
    }

    setErrores((anterior) => ({
      ...anterior,
      [campo]: "",
      ...(campo === "idExamen"
        ? {
            idEstudiante: "",
            fechaOcurrencia: "",
            horaOcurrencia: "",
          }
        : {}),
    }));

    setErrorGeneral("");
  };

  const seleccionarArchivo = (evento) => {
    const seleccionado = evento.target.files?.[0] ?? null;
    setArchivo(seleccionado);

    setErrores((anterior) => ({
      ...anterior,
      archivo: "",
    }));

    setErrorGeneral("");
  };

  const validarArchivo = () => {
    if (!archivo) {
      return "";
    }

    if (archivo.size === 0) {
      return "El archivo está vacío.";
    }

    if (archivo.size > TAMANO_MAXIMO) {
      return "El archivo no puede superar 5 MB.";
    }

    if (!TIPOS_ARCHIVO.includes(archivo.type)) {
      return "Solo se permiten archivos PDF, JPG y PNG.";
    }

    return "";
  };

  const validarFormulario = () => {
    const nuevos = {};

    if (!datos.idExamen) {
      nuevos.idExamen = "Seleccione un examen.";
    }

    if (busquedaEstudiante.trim() && !datos.idEstudiante) {
      nuevos.idEstudiante =
        "Seleccione un estudiante de la lista o deje la búsqueda vacía.";
    }

    if (!datos.tipoSituacion.trim()) {
      nuevos.tipoSituacion = "Indique el tipo de situación.";
    } else if (datos.tipoSituacion.trim().length > 100) {
      nuevos.tipoSituacion = "El tipo no puede superar 100 caracteres.";
    }

    if (!datos.descripcion.trim()) {
      nuevos.descripcion = "Ingrese una descripción de lo ocurrido.";
    }

    if (!datos.fechaOcurrencia) {
      nuevos.fechaOcurrencia = "Seleccione una fecha de ocurrencia válida.";
    } else {
      const fecha = datos.fechaOcurrencia;
      const formatoValido = /^\d{4}-\d{2}-\d{2}$/.test(fecha);
      const fechaConvertida = formatoValido
        ? new Date(`${fecha}T00:00:00Z`)
        : null;

      if (
        !formatoValido ||
        fecha < FECHA_MINIMA ||
        fecha > FECHA_MAXIMA ||
        Number.isNaN(fechaConvertida.getTime()) ||
        fechaConvertida.toISOString().slice(0, 10) !== fecha
      ) {
        nuevos.fechaOcurrencia =
          "La fecha ingresada no es válida. Introduzca una fecha entre 1900 y 2100.";
      }
    }

    if (!datos.horaOcurrencia) {
      nuevos.horaOcurrencia = "Seleccione la hora de ocurrencia.";
    }

    const errorArchivo = validarArchivo();

    if (errorArchivo) {
      nuevos.archivo = errorArchivo;
    }

    return nuevos;
  };

  const registrar = async (evento) => {
    evento.preventDefault();

    if (guardando || finalizado || registroSinIdentificador) {
      return;
    }

    if (!idRegistrado) {
      const nuevosErrores = validarFormulario();

      if (Object.keys(nuevosErrores).length > 0) {
        setErrores(nuevosErrores);
        setErrorGeneral("Revise los campos marcados.");
        return;
      }
    } else {
      const errorArchivo = validarArchivo();

      if (!archivo || errorArchivo) {
        setErrores({ archivo: errorArchivo || "Seleccione un archivo." });
        return;
      }
    }

    setErrores({});
    setErrorGeneral("");
    setAviso("");
    setGuardando(true);

    try {
      let identificador = idRegistrado;

      if (!identificador) {
        const respuesta = await registrarSituacionExcepcional({
          idExamen: Number(datos.idExamen),
          idEstudiante: datos.idEstudiante ? Number(datos.idEstudiante) : null,
          tipoSituacion: datos.tipoSituacion.trim(),
          descripcion: datos.descripcion.trim(),
          fechaOcurrencia: datos.fechaOcurrencia,
          horaOcurrencia: datos.horaOcurrencia,
        });

        identificador = Number(respuesta.data?.idSituacion);

        if (!Number.isSafeInteger(identificador) || identificador <= 0) {
          setRegistroSinIdentificador(true);
          setErrorGeneral(
            "El servidor confirmó el registro, pero no devolvió " +
              "su identificador. Consulte el historial antes de " +
              "intentar registrar nuevamente.",
          );
          return;
        }

        setIdRegistrado(identificador);
      }

      if (archivo) {
        try {
          await adjuntarEvidenciaSituacion(identificador, archivo);
        } catch (error) {
          setAviso(
            `La situación ${identificador} se registró correctamente, ` +
              "pero no se pudo adjuntar la evidencia. " +
              obtenerErrorSituacion(error) +
              " Puede reintentar la subida sin duplicar el registro.",
          );
          return;
        }
      }

      setFinalizado(true);
    } catch (error) {
      setErrorGeneral(
        obtenerErrorSituacion(
          error,
          "No se pudo registrar la situación excepcional.",
        ),
      );
    } finally {
      setGuardando(false);
    }
  };

  const nuevoRegistro = () => {
    setDatos(obtenerDatosIniciales());
    setEstudiantes([]);
    setBusquedaEstudiante("");
    setMostrarOpciones(false);
    setArchivo(null);
    setClaveArchivo((anterior) => anterior + 1);
    setErrores({});
    setErrorGeneral("");
    setAviso("");
    setIdRegistrado(null);
    setFinalizado(false);
    setRegistroSinIdentificador(false);
  };

  const registroCreado = idRegistrado !== null;

  return (
    <div className="situacion-pagina">
      <header className="situacion-encabezado">
        <h1>
          Registrar situación excepcional <FiInfo aria-hidden="true" />
        </h1>
        <p>
          Registre una incidencia ocurrida durante un examen. Los campos
          marcados con * son obligatorios.
        </p>
      </header>

      {errorCarga && (
        <div className="situacion-alerta" role="alert">
          {errorCarga}
        </div>
      )}

      {errorGeneral && (
        <div className="situacion-alerta" role="alert">
          {errorGeneral}
        </div>
      )}

      {aviso && (
        <div className="situacion-aviso" role="alert">
          {aviso}
        </div>
      )}

      {finalizado && (
        <div className="situacion-exito" role="status">
          <h2>Situación registrada correctamente</h2>
          <p>Número de registro: {idRegistrado}</p>
          <p>
            {archivo
              ? "La evidencia también fue adjuntada correctamente."
              : "El registro se completó sin evidencia adjunta."}
          </p>
          <button type="button" onClick={nuevoRegistro}>
            Registrar otra situación
          </button>
        </div>
      )}

      {!finalizado && (
        <section className="situacion-tarjeta">
          <form onSubmit={registrar} noValidate>
            <fieldset
              disabled={guardando || registroCreado || registroSinIdentificador}
            >
              <legend>Información de la situación</legend>

              <div className="situacion-grid">
                <div className="situacion-campo">
                  <label htmlFor="situacion-examen">
                    Examen <span className="situacion-requerido">*</span>
                  </label>

                  <select
                    id="situacion-examen"
                    value={datos.idExamen}
                    onChange={(e) =>
                      actualizarCampo("idExamen", e.target.value)
                    }
                    aria-invalid={Boolean(errores.idExamen)}
                    disabled={cargandoExamenes}
                  >
                    <option value="">
                      {cargandoExamenes
                        ? "Cargando exámenes..."
                        : "Seleccione un examen"}
                    </option>

                    {examenes.map((examen) => (
                      <option key={examen.idExamen} value={examen.idExamen}>
                        {examen.nombreExamen}
                      </option>
                    ))}
                  </select>

                  {examenSeleccionado?.fechaExamen &&
                    examenSeleccionado?.horaInicio &&
                    examenSeleccionado?.horaFin && (
                      <small>
                        Fecha del examen:{" "}
                        {examenSeleccionado.fechaExamen
                          .split("-")
                          .reverse()
                          .join("/")}
                        {" | "}
                        Horario: {examenSeleccionado.horaInicio.slice(0, 5)}
                        {" - "}
                        {examenSeleccionado.horaFin.slice(0, 5)}
                      </small>
                    )}

                  {errores.idExamen && (
                    <span className="situacion-error">{errores.idExamen}</span>
                  )}
                </div>

                <div className="situacion-campo">
                  <label htmlFor="situacion-tipo">
                    Tipo de situación{" "}
                    <span className="situacion-requerido">*</span>
                  </label>

                  <input
                    id="situacion-tipo"
                    type="text"
                    value={datos.tipoSituacion}
                    onChange={(e) =>
                      actualizarCampo("tipoSituacion", e.target.value)
                    }
                    maxLength={100}
                    placeholder="Ej.: Corte de energía"
                    aria-invalid={Boolean(errores.tipoSituacion)}
                  />

                  {errores.tipoSituacion && (
                    <span className="situacion-error">
                      {errores.tipoSituacion}
                    </span>
                  )}
                </div>

                <div className="situacion-campo">
                  <label htmlFor="situacion-fecha">
                    Fecha de ocurrencia{" "}
                    <span className="situacion-requerido">*</span>
                  </label>

                  <input
                    id="situacion-fecha"
                    type="date"
                    min={FECHA_MINIMA}
                    max={FECHA_MAXIMA}
                    value={datos.fechaOcurrencia}
                    onChange={(e) =>
                      actualizarCampo("fechaOcurrencia", e.target.value)
                    }
                    aria-invalid={Boolean(errores.fechaOcurrencia)}
                  />

                  {errores.fechaOcurrencia && (
                    <span className="situacion-error">
                      {errores.fechaOcurrencia}
                    </span>
                  )}
                </div>

                <div className="situacion-campo">
                  <label htmlFor="situacion-hora">
                    Hora de ocurrencia{" "}
                    <span className="situacion-requerido">*</span>
                  </label>

                  <input
                    id="situacion-hora"
                    type="time"
                    value={datos.horaOcurrencia}
                    onChange={(e) =>
                      actualizarCampo("horaOcurrencia", e.target.value)
                    }
                    aria-invalid={Boolean(errores.horaOcurrencia)}
                  />

                  {errores.horaOcurrencia && (
                    <span className="situacion-error">
                      {errores.horaOcurrencia}
                    </span>
                  )}
                </div>

                {advertenciaHorario && (
                  <div
                    className="situacion-aviso situacion-ancho"
                    role="status"
                  >
                    {advertenciaHorario}
                  </div>
                )}

                <div className="situacion-campo situacion-ancho">
                  <label htmlFor="situacion-buscar-estudiante">
                    Estudiante (opcional)
                  </label>
                  <div
                    className="situacion-buscador"
                    onBlur={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget))
                        setMostrarOpciones(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.preventDefault();
                        setMostrarOpciones(false);
                      }
                    }}
                  >
                    <FiSearch aria-hidden="true" />
                    <input
                      id="situacion-buscar-estudiante"
                      type="search"
                      autoComplete="off"
                      value={busquedaEstudiante}
                      onFocus={() => setMostrarOpciones(true)}
                      onClick={() => setMostrarOpciones(true)}
                      onChange={(e) => {
                        setBusquedaEstudiante(e.target.value);
                        actualizarCampo("idEstudiante", "");
                        setMostrarOpciones(true);
                      }}
                      onKeyDown={(e) => {
                        if (
                          mostrarOpciones &&
                          (e.key === "ArrowDown" || e.key === "Enter")
                        ) {
                          e.preventDefault();
                          e.currentTarget.parentElement
                            .querySelector("button")
                            ?.focus();
                        }
                      }}
                      placeholder={
                        cargandoEstudiantes
                          ? "Cargando estudiantes…"
                          : "Buscar por nombre, apellido, CI o código SIS — Sin estudiante específico"
                      }
                      disabled={!datos.idExamen || cargandoEstudiantes}
                      aria-invalid={Boolean(errores.idEstudiante)}
                      aria-describedby="situacion-ayuda-estudiante"
                    />
                    {mostrarOpciones &&
                      !datos.idEstudiante &&
                      datos.idExamen &&
                      !cargandoEstudiantes && (
                        <div className="situacion-opciones">
                          {estudiantesFiltrados.map((estudiante) => {
                            const etiqueta = [
                              estudiante.nombreEstudiante,
                              estudiante.codigoSis ||
                                estudiante.carnetIdentidad,
                            ]
                              .filter(Boolean)
                              .join(" · ");
                            return (
                              <button
                                key={estudiante.idEstudiante}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  actualizarCampo(
                                    "idEstudiante",
                                    estudiante.idEstudiante,
                                  );
                                  setBusquedaEstudiante(etiqueta);
                                  setMostrarOpciones(false);
                                }}
                              >
                                {etiqueta}
                              </button>
                            );
                          })}
                          {!estudiantesFiltrados.length && (
                            <small role="status">
                              No se encontraron estudiantes.
                            </small>
                          )}
                        </div>
                      )}
                  </div>
                  {errores.idEstudiante && (
                    <span className="situacion-error">
                      {errores.idEstudiante}
                    </span>
                  )}
                  <small id="situacion-ayuda-estudiante">
                    Déjelo vacío si la situación afectó a todo el examen.
                  </small>
                </div>

                <div className="situacion-campo situacion-ancho">
                  <label htmlFor="situacion-descripcion">
                    Descripción de lo ocurrido{" "}
                    <span className="situacion-requerido">*</span>
                  </label>

                  <textarea
                    id="situacion-descripcion"
                    value={datos.descripcion}
                    onChange={(e) =>
                      actualizarCampo("descripcion", e.target.value)
                    }
                    rows={5}
                    placeholder="Describa qué ocurrió y cómo afectó al examen..."
                    aria-invalid={Boolean(errores.descripcion)}
                  />

                  {errores.descripcion && (
                    <span className="situacion-error">
                      {errores.descripcion}
                    </span>
                  )}
                </div>
              </div>
            </fieldset>

            <div className="situacion-campo situacion-evidencia">
              <label htmlFor="situacion-archivo">
                Evidencia adjunta (opcional)
              </label>

              <div className="situacion-zona-archivo">
                <input
                  key={claveArchivo}
                  id="situacion-archivo"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={seleccionarArchivo}
                  aria-describedby="situacion-formatos"
                  disabled={guardando || finalizado || registroSinIdentificador}
                />
                <span aria-live="polite">
                  <FiUploadCloud aria-hidden="true" />{" "}
                  {archivo?.name ||
                    "Arrastra un archivo aquí o haz clic para seleccionar"}
                </span>
                <small id="situacion-formatos">PDF, JPG o PNG, máx. 5 MB</small>
              </div>
              {archivo && !guardando && !registroSinIdentificador && (
                <button
                  type="button"
                  className="situacion-quitar"
                  onClick={() => {
                    setArchivo(null);
                    setClaveArchivo((actual) => actual + 1);
                    setErrores((actual) => ({ ...actual, archivo: "" }));
                  }}
                >
                  Quitar archivo
                </button>
              )}

              {errores.archivo && (
                <span className="situacion-error">{errores.archivo}</span>
              )}
            </div>

            {registroCreado && (
              <div className="situacion-aviso">
                El registro {idRegistrado} ya existe. Solo se reintentará
                adjuntar la evidencia.
              </div>
            )}

            <div className="situacion-acciones">
              <button
                type="button"
                className="situacion-cancelar"
                onClick={() => navigate("/")}
                disabled={guardando}
              >
                Volver al inicio
              </button>

              <button
                type="submit"
                className="situacion-guardar"
                disabled={
                  guardando || cargandoExamenes || registroSinIdentificador
                }
              >
                <FiSave aria-hidden="true" />
                {guardando
                  ? "Guardando..."
                  : registroCreado
                    ? "Reintentar evidencia"
                    : "Registrar situación"}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}

export default RegistrarSituacionExcepcional;
