import { FiInfo, FiSearch, FiUploadCloud, FiSave, FiCheckCircle, FiXCircle, FiAlertTriangle } from "react-icons/fi";
import { useEffect, useRef, useState } from "react";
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
  return {
    idExamen: "",
    idEstudiante: "",
    tipoSituacion: "",
    descripcion: "",
  };
};

const TAMANO_MAXIMO = 5 * 1024 * 1024;

const TIPOS_ARCHIVO = ["application/pdf", "image/jpeg", "image/png"];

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
  const [resultado, setResultado] = useState(null);
  const modalRef = useRef(null);
  const registrandoRef = useRef(false);

  useEffect(() => {
    const modal = modalRef.current;
    if (resultado && modal && !modal.open) {
      modal.showModal();
    }
  }, [resultado]);

  const mostrarResultado = (tipo, titulo, mensaje) => {
    setResultado({ tipo, titulo, mensaje });
  };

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

  const actualizarCampo = (campo, valor) => {
    setDatos((anterior) => ({
      ...anterior,
      [campo]: valor,
      ...(campo === "idExamen"
        ? {
            idEstudiante: "",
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

    const errorArchivo = validarArchivo();

    if (errorArchivo) {
      nuevos.archivo = errorArchivo;
    }

    return nuevos;
  };

  const registrar = async (evento) => {
    evento.preventDefault();

    if (registrandoRef.current || guardando || finalizado || registroSinIdentificador) {
      return;
    }

    if (!idRegistrado) {
      const nuevosErrores = validarFormulario();

      if (Object.keys(nuevosErrores).length > 0) {
        setErrores(nuevosErrores);
        setErrorGeneral("Revise los campos marcados.");
        mostrarResultado(
          "error",
          "Formulario incompleto",
          "Revise los campos marcados antes de registrar la situación."
        );
        return;
      }
    } else {
      const errorArchivo = validarArchivo();

      if (!archivo || errorArchivo) {
        setErrores({ archivo: errorArchivo || "Seleccione un archivo." });
        mostrarResultado(
          "aviso",
          "Revise la evidencia",
          errorArchivo || "Seleccione un archivo para continuar."
        );
        return;
      }
    }

    setErrores({});
    setErrorGeneral("");
    setAviso("");
    registrandoRef.current = true;
    setGuardando(true);

    try {
      let identificador = idRegistrado;

      if (!identificador) {
        const respuesta = await registrarSituacionExcepcional({
          idExamen: Number(datos.idExamen),
          idEstudiante: datos.idEstudiante ? Number(datos.idEstudiante) : null,
          tipoSituacion: datos.tipoSituacion.trim(),
          descripcion: datos.descripcion.trim(),
        }, archivo);

        identificador = Number(respuesta.data?.idSituacion);

        if (!Number.isSafeInteger(identificador) || identificador <= 0) {
          setRegistroSinIdentificador(true);
          mostrarResultado(
            "aviso",
            "Registro sin identificador",
            "El servidor confirmó el registro, pero no devolvió su identificador. Consulte el historial antes de volver a registrar."
          );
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
          if (error.isOfflineQueued) throw error;
          mostrarResultado(
            "aviso",
            "Registro guardado sin evidencia confirmada",
            "La situación fue registrada, pero no se pudo confirmar la subida de la evidencia. Puede reintentar sin crear otra situación."
          );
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
      mostrarResultado(
        "exito",
        "¡Registro exitoso!",
        `La situación ${identificador} se registró correctamente. ` +
          "La fecha y hora se guardaron automáticamente." +
          (archivo ? " La evidencia también fue adjuntada." : "")
      );
    } catch (error) {
      if (error.isOfflineQueued) {
        setFinalizado(true);
        mostrarResultado("aviso", "Pendiente de sincronización",
          "Los datos quedaron guardados en este dispositivo. Se enviarán cuando vuelva la conexión."
        );
        return;
      }
      const mensaje = obtenerErrorSituacion(
        error,
        "No se pudo registrar la situación excepcional."
      );

      const estado = error.response?.status;
      const resultadoIncierto = !estado || estado >= 500 || estado === 408;

      if (resultadoIncierto) {
        setRegistroSinIdentificador(true);
        const advertencia =
          "No se pudo confirmar el resultado del registro. Consulte el historial antes de volver a registrar.";

        setErrorGeneral(advertencia);
        mostrarResultado("aviso", "Registro no confirmado", advertencia);
      } else {
        setErrorGeneral(mensaje);
        mostrarResultado("error", "Error de registro", mensaje);
      }
    } finally {
      registrandoRef.current = false;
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
      <dialog
        ref={modalRef}
        className="situacion-modal-resultado"
        aria-labelledby="situacion-modal-titulo"
        aria-describedby="situacion-modal-mensaje"
        onClose={() => {
          if (resultado?.tipo === "exito") {
            nuevoRegistro();
          }
          setResultado(null);
        }}
      >
        {resultado && (
          <div className={`situacion-modal-contenido ${resultado.tipo}`}>
            <div className="situacion-modal-icono" aria-hidden="true">
              {resultado.tipo === "exito" ? (
                <FiCheckCircle />
              ) : resultado.tipo === "error" ? (
                <FiXCircle />
              ) : (
                <FiAlertTriangle />
              )}
            </div>
            <h2 id="situacion-modal-titulo">{resultado.titulo}</h2>
            <p id="situacion-modal-mensaje">{resultado.mensaje}</p>
            <button
              type="button"
              onClick={() => modalRef.current?.close()}
            >
              Aceptar
            </button>
          </div>
        )}
      </dialog>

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

                <div className="situacion-campo situacion-ancho">
                  <small>
                    La fecha y hora se registrarán automáticamente al guardar la situación.
                  </small>
                </div>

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
