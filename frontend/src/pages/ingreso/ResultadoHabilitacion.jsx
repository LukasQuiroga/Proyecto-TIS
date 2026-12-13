import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  FiAlertCircle,
  FiCamera,
  FiCheckCircle,
  FiFileText,
  FiInfo,
  FiX,
} from "react-icons/fi";

import {
  consultarHabilitacion,
  consultarIngresoRegistrado,
  obtenerIngresoRegistrado,
  registrarIntentoIngresoDuplicadoConFoto,
  registrarIngresoExamen,
  verificarIngresoYRegistrarRechazo,
} from "../../services/validacionHabilitacionService";
import { obtenerIngresoEnCola } from "../../offline/outbox.js";

import "./ValidarHabilitacion.css";

function ResultadoHabilitacion({
  idExamen,
  idEstudiante,
  nombreExamen,
  nombreEstudiante,
  codigoEstudiante,
  metodoRegistro,
  codigoQr,
  onSiguiente,
}) {
  const navigate = useNavigate();

  const [consulta, setConsulta] = useState(null);
  const [estadoIngreso, setEstadoIngreso] = useState(null);
  const [guardandoIngreso, setGuardandoIngreso] = useState(false);

  const [modalDuplicadoAbierto, setModalDuplicadoAbierto] =
    useState(false);
  const [modalIncidenciaAbierto, setModalIncidenciaAbierto] =
    useState(false);
  const [errorRegistroIntento, setErrorRegistroIntento] = useState("");
  const [fotografia, setFotografia] = useState(null);
  const [fotografiaUrl, setFotografiaUrl] = useState(null);
  const [guardandoIncidencia, setGuardandoIncidencia] = useState(false);
  const [errorIncidencia, setErrorIncidencia] = useState("");
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const registrandoActual = useRef(false);
  const verificacionesEnCurso = useRef(new Map());

  const claveIngreso = `${idExamen}:${idEstudiante}`;

  const consultaActual =
    consulta?.clave === claveIngreso ? consulta : null;

  const resultado = consultaActual?.resultado || null;
  const error = consultaActual?.error || "";
  const cargando = !consultaActual;

  const habilitado =
    resultado?.estado === "HABILITADO" &&
    resultado?.puedeContinuar === true;

  const ingresoActual =
    estadoIngreso?.clave === claveIngreso
      ? estadoIngreso
      : null;

  // Control del modal
  useEffect(() => {
    if (!modalDuplicadoAbierto) {
      return undefined;
    }

    const overflowAnterior = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    const cerrarConEscape = (evento) => {
      if (evento.key === "Escape") {
        setModalDuplicadoAbierto(false);
      }
    };

    window.addEventListener("keydown", cerrarConEscape);

    return () => {
      document.body.style.overflow = overflowAnterior;

      window.removeEventListener(
        "keydown",
        cerrarConEscape
      );
    };
  }, [modalDuplicadoAbierto]);

  // Control de la camara para captura de evidencia
  useEffect(() => {
    if (!modalIncidenciaAbierto) {
      return undefined;
    }

    const videoElement = videoRef.current;
    let activo = true;

    async function iniciarCamara() {
      setErrorIncidencia("");

      if (
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== "function"
      ) {
        setErrorIncidencia(
          "El dispositivo no dispone de la API de la cámara."
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });

        if (!activo) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;

        if (videoElement) {
          videoElement.srcObject = stream;
          await videoElement.play();
        }
      } catch {
        if (activo) {
          setErrorIncidencia(
            "No se pudo acceder a la cámara. Verifique los permisos."
          );
        }
      }
    }

    void iniciarCamara();

    return () => {
      activo = false;

      const stream = streamRef.current;

      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }

      if (videoElement) {
        videoElement.srcObject = null;
      }
    };
  }, [modalIncidenciaAbierto]);

  // Consultar habilitación
  useEffect(() => {
    let activo = true;

    async function validar() {
      try {
        let solicitud = verificacionesEnCurso.current.get(claveIngreso);
        if (!solicitud) {
          solicitud = navigator.onLine
            ? verificarIngresoYRegistrarRechazo(
                Number(idExamen),
                Number(idEstudiante)
              )
            : consultarHabilitacion(Number(idExamen), Number(idEstudiante));
          verificacionesEnCurso.current.set(claveIngreso, solicitud);
        }
        const datos = await solicitud;

        if (!activo) {
          return;
        }

        const estadosValidos = [
          "HABILITADO",
          "INHABILITADO",
          "SIN_ESTADO",
          "NO_ASOCIADO",
        ];

        const respuestaValida =
          Number(datos?.idExamen) === Number(idExamen) &&
          Number(datos?.idEstudiante) ===
            Number(idEstudiante) &&
          estadosValidos.includes(datos?.estado) &&
          typeof datos?.puedeContinuar === "boolean" &&
          (
            datos.estado === "HABILITADO" ||
            datos.puedeContinuar === false
          );

        if (!respuestaValida) {
          setConsulta({
            clave: claveIngreso,
            resultado: null,
            error:
              "El servidor devolvió una validación incompleta o inconsistente.",
          });

          return;
        }

        setConsulta({
          clave: claveIngreso,
          resultado: datos,
          error: "",
        });
      } catch (err) {
        verificacionesEnCurso.current.delete(claveIngreso);
        if (!activo) {
          return;
        }

        setConsulta({
          clave: claveIngreso,
          resultado: null,
          error:
            err.response?.data?.mensaje ||
            err.response?.data?.message ||
            "No se pudo completar la validación. Verifique la conexión.",
        });
      }
    }

    void validar();

    return () => {
      activo = false;
    };
  }, [
    idExamen,
    idEstudiante,
    claveIngreso,
  ]);

  // Consultar ingreso existente
  useEffect(() => {
    if (!resultado || error) {
      return undefined;
    }

    let activo = true;

    async function consultarIngreso() {
      try {
        const datos = await consultarIngresoRegistrado(
          Number(idExamen),
          Number(idEstudiante)
        );

        if (!activo) {
          return;
        }

        setEstadoIngreso({
          clave: claveIngreso,
          registrado: datos.ingresoRegistrado === true,
          duplicado: datos.ingresoRegistrado === true,
          pendienteSync: false,
          datos,
          detalle: null,
          error: "",
        });

        const ingresoEnCola = await obtenerIngresoEnCola(idExamen, idEstudiante);
        if (ingresoEnCola && !datos.ingresoRegistrado) {
          setEstadoIngreso({
            clave: claveIngreso,
            registrado: false,
            duplicado: false,
            pendienteSync: ingresoEnCola.estado !== "rechazada",
            datos: null,
            detalle: null,
            error:
              ingresoEnCola.estado === "rechazada"
                ? ingresoEnCola.mensaje || "El servidor rechazó el registro de ingreso."
                : "El ingreso está guardado en este dispositivo y espera sincronizarse.",
          });
        }

        if (datos.ingresoRegistrado === true) {
          setModalDuplicadoAbierto(metodoRegistro !== "QR");
          setErrorRegistroIntento("");
        }

        if (
          datos.ingresoRegistrado === true &&
          datos.idIngreso
        ) {
          try {
            const detalle = await obtenerIngresoRegistrado(
              datos.idIngreso
            );

            if (!activo) {
              return;
            }

            setEstadoIngreso((actual) =>
              actual?.clave === claveIngreso
                ? {
                    ...actual,
                    detalle,
                  }
                : actual
            );
          } catch (err) {
            console.warn(
              "No se pudo consultar el detalle del ingreso:",
              err
            );
          }
        }
      } catch (err) {
        if (!activo) {
          return;
        }

        setEstadoIngreso({
          clave: claveIngreso,
          registrado: false,
          duplicado: false,
          pendienteSync: false,
          datos: null,
          detalle: null,
          error:
            err.response?.data?.mensaje ||
            err.response?.data?.message ||
            "No se pudo verificar si el estudiante ya ingresó.",
        });
      }
    }

    void consultarIngreso();

    return () => {
      activo = false;
    };
  }, [
    resultado,
    error,
    idExamen,
    idEstudiante,
    claveIngreso,
    metodoRegistro,
  ]);

  // Registrar asistencia
  const registrarAsistencia = async () => {
    if (
      !habilitado ||
      registrandoActual.current ||
      !ingresoActual ||
      ingresoActual.registrado ||
      ingresoActual.error
    ) {
      return;
    }

    registrandoActual.current = true;
    setGuardandoIngreso(true);

    try {
      const datos = await registrarIngresoExamen(
        Number(idExamen),
        Number(idEstudiante),
        metodoRegistro,
        codigoQr
      );

      setEstadoIngreso({
        clave: claveIngreso,
        registrado: true,
        duplicado: false,
        pendienteSync: false,
        datos,
        detalle: null,
        error: "",
      });
    } catch (err) {
      if (err.isOfflineQueued) {
        setEstadoIngreso({
          clave: claveIngreso,
          registrado: false,
          duplicado: false,
          pendienteSync: true,
          datos: null,
          detalle: null,
          error: "El ingreso quedó guardado en este dispositivo. Se confirmará al sincronizarse.",
        });
        return;
      }

      const conflicto = err.response?.status === 409;
      let registroExistente = null;

      if (conflicto) {
        try {
          registroExistente = await consultarIngresoRegistrado(
            Number(idExamen),
            Number(idEstudiante)
          );
        } catch (errorConsulta) {
          console.warn(
            "No se pudo comprobar si el ingreso ya estaba registrado:",
            errorConsulta
          );
        }
      }

      const duplicado =
        conflicto && registroExistente?.ingresoRegistrado === true;

      setEstadoIngreso({
        clave: claveIngreso,
        registrado: duplicado,
        duplicado,
        datos: null,
        detalle: null,
        error: duplicado
          ? "Este estudiante ya tiene un ingreso registrado para este examen."
          : err.response?.data?.mensaje ||
            err.response?.data?.message ||
            "No se pudo registrar el ingreso. Verifique la conexión.",
      });

      if (duplicado) {
        setModalDuplicadoAbierto(metodoRegistro !== "QR");
        setErrorRegistroIntento("");

        try {
          const detalle = registroExistente.idIngreso
            ? await obtenerIngresoRegistrado(
                registroExistente.idIngreso
              )
            : null;

          setEstadoIngreso((actual) =>
            actual?.clave === claveIngreso
              ? {
                  ...actual,
                  datos: registroExistente,
                  detalle,
                }
              : actual
          );
        } catch (errorConsulta) {
          console.warn(
            "No se pudo recuperar el registro existente:",
            errorConsulta
          );
        }
      }
    } finally {
      registrandoActual.current = false;
      setGuardandoIngreso(false);
    }
  };

  useEffect(() => {
    if (!ingresoActual?.pendienteSync) return undefined;
    let activo = true;

    const revisarIngresoSincronizado = async () => {
      if (!navigator.onLine) return;
      try {
        const operacion = await obtenerIngresoEnCola(idExamen, idEstudiante);
        if (operacion?.estado === "rechazada") {
          if (!activo) return;
          setEstadoIngreso((actual) =>
            actual?.clave === claveIngreso
              ? {
                  ...actual,
                  pendienteSync: false,
                  error: operacion.mensaje || "El servidor rechazó el registro de ingreso.",
                }
              : actual
          );
          return;
        }
        if (operacion) return;

        const datos = await consultarIngresoRegistrado(
          Number(idExamen),
          Number(idEstudiante)
        );
        if (!activo || !datos.ingresoRegistrado) return;
        setEstadoIngreso({
          clave: claveIngreso,
          registrado: true,
          duplicado: false,
          pendienteSync: false,
          datos,
          detalle: null,
          error: "",
        });
      } catch {
        // La cola local conserva el estado hasta que el servidor responda.
      }
    };

    window.addEventListener("online", revisarIngresoSincronizado);
    window.addEventListener("exampass:outbox-updated", revisarIngresoSincronizado);
    return () => {
      activo = false;
      window.removeEventListener("online", revisarIngresoSincronizado);
      window.removeEventListener("exampass:outbox-updated", revisarIngresoSincronizado);
    };
  }, [ingresoActual?.pendienteSync, idExamen, idEstudiante, claveIngreso]);

  const abrirRegistroExistente = () => {
    setModalDuplicadoAbierto(true);
  };

  const idIngresoExistente =
    ingresoActual?.detalle?.idIngreso ||
    ingresoActual?.datos?.idIngreso;

  const iniciarCaptura = async () => {
    setErrorIncidencia("");
    setFotografia(null);

    if (
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      setErrorIncidencia(
        "El dispositivo no dispone de la API de la cámara."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        capturarFoto();
      }
    } catch {
      setErrorIncidencia(
        "No se pudo acceder a la cámara. Verifique los permisos."
      );
    }
  };

  const detenerCaptura = () => {
    const stream = streamRef.current;

    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const capturarFoto = () => {
    const video = videoRef.current;

    if (!video || !video.videoWidth) {
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const contexto = canvas.getContext("2d");
    contexto.drawImage(video, 0, 0);

    canvas.toBlob((blob) => {
      if (blob) {
        const url = URL.createObjectURL(blob);
        setFotografiaUrl(url);
        setFotografia(
          new File([blob], "evidencia.jpg", { type: "image/jpeg" })
        );
      }
    }, "image/jpeg", 0.8);
  };

  const cerrarModalIncidencia = () => {
    detenerCaptura();
    if (fotografiaUrl) {
      URL.revokeObjectURL(fotografiaUrl);
    }
    setModalIncidenciaAbierto(false);
    setFotografia(null);
    setFotografiaUrl(null);
    setErrorIncidencia("");
  };

  const guardarIncidencia = async () => {
    if (!fotografia) {
      setErrorIncidencia(
        "Debe capturar una fotografia de la persona que intento ingresar."
      );
      return;
    }

    setGuardandoIncidencia(true);
    setErrorIncidencia("");

    try {
      await registrarIntentoIngresoDuplicadoConFoto(
        Number(idExamen),
        Number(idEstudiante),
        fotografia
      );

      setModalIncidenciaAbierto(false);
      setModalDuplicadoAbierto(false);
      setFotografia(null);
    } catch (error) {
      setErrorIncidencia(
        error.response?.data?.mensaje ||
          error.response?.data?.message ||
          "No se pudo registrar la incidencia. Verifique la conexion."
      );
    } finally {
      setGuardandoIncidencia(false);
    }
  };

  return (
    <div className="validacion-integrada">

      {/* Estado de carga */}

      {cargando && (
        <section
          className="validacion-resultado"
          role="status"
        >
          <h2>Validando habilitación...</h2>

          <p>
            Consultando el estado del estudiante.
          </p>
        </section>
      )}

      {/* Error de validación */}

      {!cargando && error && (
        <section
          className="validacion-resultado validacion-error"
          role="alert"
        >
          <h2>Validación no completada</h2>

          <p>{error}</p>

          <strong>Ingreso no autorizado.</strong>
        </section>
      )}

      {/* Resultado de habilitación */}

      {!cargando && resultado && (
        <section
          className={`validacion-resultado ${
            habilitado
              ? "validacion-habilitado"
              : "validacion-bloqueado"
          }`}
          aria-live="polite"
        >
          <h2>
            {habilitado
              ? "Estudiante habilitado"
              : resultado.estado === "INHABILITADO"
                ? "Estudiante inhabilitado"
                : "Ingreso no autorizado"}
          </h2>

          <div className="validacion-detalles">
            <p>
              <strong>Examen:</strong>{" "}
              {nombreExamen || idExamen}
            </p>

            <p>
              <strong>Estudiante:</strong>{" "}
              {nombreEstudiante || idEstudiante}
            </p>

            <p>
              <strong>Estado:</strong>{" "}
              {resultado.estado}
            </p>
          </div>

          <p>{resultado.mensaje}</p>

          {/* Motivo de inhabilitación */}

          {resultado.estado === "INHABILITADO" && (
            <div className="validacion-motivo">
              <h3>Motivo de inhabilitación</h3>

              <p>
                <strong>
                  {resultado.tituloMotivo ||
                    "Sin título registrado"}
                </strong>
              </p>

              <p>
                {resultado.motivo ||
                  "Sin detalle registrado"}
              </p>
            </div>
          )}

          <div className="validacion-decision">
            {habilitado
              ? "Habilitación confirmada. Puede continuar con las demás verificaciones."
              : "No se permite continuar con el ingreso."}
          </div>
        </section>
      )}

      {/* Registro de asistencia */}

      {!cargando && habilitado && ingresoActual?.pendienteSync && (
        <section
          className="validacion-panel ingreso-existente-panel ingreso-pendiente-sync"
          aria-live="polite"
        >
          <div className="ingreso-existente-aviso ingreso-pendiente-sync-aviso" role="status">
            <span className="ingreso-existente-icono" aria-hidden="true"><FiInfo /></span>
            <div className="ingreso-existente-contenido">
              <strong>Ingreso guardado sin conexión</strong>
              <p>El registro se enviará al recuperar internet. Quedará confirmado cuando el servidor valide el examen, la habilitación y que no exista otro ingreso.</p>
            </div>
            <span className="ingreso-existente-etiqueta ingreso-pendiente-sync-etiqueta">PENDIENTE</span>
          </div>
        </section>
      )}

      {!cargando && habilitado && !ingresoActual?.registrado && !ingresoActual?.pendienteSync && (
        <section
          className="validacion-panel"
          aria-live="polite"
        >
          <h2>Registro de asistencia</h2>

          {!ingresoActual ? (
            <p>
              Comprobando si el estudiante ya tiene
              un ingreso registrado...
            </p>
          ) : (
            <>
              {ingresoActual.error && (
                <p
                  role="alert"
                  className="ingreso-ya-registrado"
                >
                  {ingresoActual.error}
                </p>
              )}

              <button
                type="button"
                className="validacion-boton"
                disabled={
                  guardandoIngreso ||
                  Boolean(ingresoActual.error)
                }
                onClick={registrarAsistencia}
              >
                {guardandoIngreso
                  ? "Registrando..."
                  : "Tomar asistencia"}
              </button>

              <p className="validacion-ayuda">
                La habilitación y los permisos del
                docente se comprueban nuevamente
                en el servidor.
              </p>
            </>
          )}
        </section>
      )}

      {!cargando && ingresoActual?.registrado && ingresoActual?.duplicado && (
        <section className="validacion-panel ingreso-existente-panel" aria-live="polite">
          <div className="ingreso-existente-aviso" role="status">
            <span className="ingreso-existente-icono" aria-hidden="true"><FiAlertCircle /></span>
            <div className="ingreso-existente-contenido">
              <strong>Asistencia ya registrada</strong>
              <p>{nombreEstudiante || `El estudiante ${idEstudiante}`} ya tiene asistencia para {nombreExamen || "este examen"}. El nuevo intento fue rechazado.</p>
            </div>
            <span className="ingreso-existente-etiqueta">DUPLICADO</span>
          </div>
          {errorRegistroIntento && <p className="duplicado-modal-error-historial" role="alert">{errorRegistroIntento}</p>}
          <button type="button" className="validacion-boton ingreso-existente-boton" onClick={abrirRegistroExistente}>
            <FiFileText aria-hidden="true" />
            Ver asistencia registrada
            <span aria-hidden="true">→</span>
          </button>
        </section>
      )}

      {!cargando && ingresoActual?.registrado && !ingresoActual?.duplicado && (
        <section className="validacion-panel ingreso-existente-panel ingreso-registro-confirmado" aria-live="polite">
          <div className="ingreso-existente-aviso ingreso-registro-confirmado-aviso" role="status">
            <span className="ingreso-existente-icono ingreso-registro-confirmado-icono" aria-hidden="true"><FiCheckCircle /></span>
            <div className="ingreso-existente-contenido">
              <strong>Asistencia registrada</strong>
              <p>El ingreso de {nombreEstudiante || `el estudiante ${idEstudiante}`} se registró correctamente para {nombreExamen || "este examen"}.</p>
            </div>
            <span className="ingreso-existente-etiqueta ingreso-registro-confirmado-etiqueta">REGISTRADO</span>
          </div>
          <button type="button" className="validacion-boton ingreso-existente-boton" onClick={() => navigate("/ingreso/historial", { state: { idIngreso: idIngresoExistente, idExamen } })}>
            <FiFileText aria-hidden="true" />
            Ver asistencia registrada
            <span aria-hidden="true">→</span>
          </button>
        </section>
      )}

      {onSiguiente && (ingresoActual?.registrado || ingresoActual?.pendienteSync || resultado?.puedeContinuar === false) && (
        <div className="identificacion-acciones">
          <button
            type="button"
            className="validacion-boton"
            disabled={guardandoIngreso || guardandoIncidencia}
            onClick={onSiguiente}
          >
            Registrar nuevo estudiante
          </button>
        </div>
      )}

      {/* Modal de ingreso existente */}

      {ingresoActual?.registrado && ingresoActual?.duplicado &&
        modalDuplicadoAbierto && (
          <div
            className="duplicado-modal-overlay"
            onMouseDown={(evento) => {
              if (
                evento.target === evento.currentTarget
              ) {
                setModalDuplicadoAbierto(false);
              }
            }}
          >
            <section
              className="duplicado-modal"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="duplicado-titulo"
              aria-describedby="duplicado-descripcion"
            >
              <button
                type="button"
                className="duplicado-modal-cerrar-icono"
                onClick={() =>
                  setModalDuplicadoAbierto(false)
                }
                aria-label="Cerrar aviso"
              >
                <FiX aria-hidden="true" />
              </button>

              <div
                className="duplicado-modal-icono"
                aria-hidden="true"
              >
                <FiAlertCircle />
              </div>

              <h2 id="duplicado-titulo">
                Registro existente
              </h2>

              <p className="duplicado-modal-subtitulo">
                Este estudiante ya tiene un ingreso
                registrado.
              </p>

              <p
                id="duplicado-descripcion"
                className="duplicado-modal-descripcion"
              >
                {nombreEstudiante ||
                  `El estudiante ${idEstudiante}`}{" "}
                ya registró su ingreso
                {nombreExamen
                  ? ` en el examen ${nombreExamen}`
                  : " para este examen"}.
              </p>

              <div className="duplicado-modal-datos">
                <div>
                  <span>Código</span>

                  <strong>
                    {ingresoActual.detalle
                      ?.codigoUniversitario ||
                      codigoEstudiante ||
                      "—"}
                  </strong>
                </div>

                <div>
                  <span>Examen</span>

                  <strong>
                    {ingresoActual.detalle
                      ?.nombreExamen ||
                      nombreExamen ||
                      `Examen ${idExamen}`}
                  </strong>
                </div>

                <div>
                  <span>Estado del ingreso</span>

                  <strong className="duplicado-modal-estado">
                    {ingresoActual.detalle?.estado ||
                      "Registrado"}
                  </strong>
                </div>
              </div>

              <div className="duplicado-modal-nota">
                <FiInfo aria-hidden="true" />

                <p>
                  El intento actual fue rechazado y la asistencia original se conserva.
                </p>
              </div>

              {errorRegistroIntento && (
                <p className="duplicado-modal-error-historial" role="alert">
                  {errorRegistroIntento}
                </p>
              )}

              <div className="duplicado-modal-acciones">
                <button
                  type="button"
                  className="duplicado-modal-boton-secundario"
                  onClick={() =>
                    setModalIncidenciaAbierto(true)
                  }
                >
                  Registrar incidencia
                </button>

                <button
                  type="button"
                  className="duplicado-modal-boton-secundario"
                  onClick={() =>
                    setModalDuplicadoAbierto(false)
                  }
                >
                  Cerrar
                </button>

                <button
                  type="button"
                  className="duplicado-modal-boton-principal"
                  onClick={() =>
                    navigate(
                      "/ingreso/historial",
                      {
                        state: {
                          idIngreso:
                            idIngresoExistente,
                          idExamen,
                        },
                      }
                    )
                  }
                  disabled={!idIngresoExistente}
                >
                  <FiFileText aria-hidden="true" />

                  Ver registro existente
                </button>
              </div>
            </section>
          </div>
        )}

      {ingresoActual?.registrado && ingresoActual?.duplicado && modalIncidenciaAbierto && (
        <div
          className="duplicado-modal-overlay"
          onMouseDown={(evento) => {
            if (evento.target === evento.currentTarget) {
              cerrarModalIncidencia();
            }
          }}
        >
          <section
            className="duplicado-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="incidencia-titulo"
            aria-describedby="incidencia-descripcion"
          >
            <button
              type="button"
              className="duplicado-modal-cerrar-icono"
              onClick={() => cerrarModalIncidencia()}
              aria-label="Cerrar incidencia"
            >
              <FiX aria-hidden="true" />
            </button>

            <div className="duplicado-modal-icono" aria-hidden="true">
              <FiCamera />
            </div>

            <h2 id="incidencia-titulo">Registrar incidencia</h2>

            <p className="duplicado-modal-subtitulo">
              Evidencia fotografica del intento duplicado
            </p>

            <p
              id="incidencia-descripcion"
              className="duplicado-modal-descripcion"
            >
              Registre la fotografia del intento duplicado de{" "}
              {nombreEstudiante || `el estudiante ${idEstudiante}`}{" "}
              para {nombreExamen || "este examen"}.
            </p>

            <div className="duplicado-modal-datos">
              <div>
                <span>Estudiante</span>
                <strong>
                  {nombreEstudiante || `Estudiante ${idEstudiante}`}
                </strong>
              </div>
              <div>
                <span>CodSiS</span>
                <strong>
                  {codigoEstudiante ||
                    ingresoActual?.detalle?.codigoUniversitario ||
                    "—"}
                </strong>
                <span>CI</span>
                <strong>
                  {ingresoActual?.detalle?.carnetIdentidad ||
                    "—"}
                </strong>
              </div>
              <div>
                <span>Examen</span>
                <strong>
                  {ingresoActual?.detalle?.nombreExamen ||
                    nombreExamen ||
                    `Examen ${idExamen}`}
                </strong>
              </div>
            </div>

            {errorIncidencia && (
              <p className="duplicado-modal-error-historial" role="alert">
                {errorIncidencia}
              </p>
            )}

            <video
              ref={videoRef}
              className="duplicado-modal-video"
              autoPlay
              playsInline
              muted
            />

            <div className="duplicado-modal-acciones">
              <button
                type="button"
                className="duplicado-modal-boton-secundario"
                onClick={() => void iniciarCaptura()}
              >
                Tomar fotografia
              </button>
            </div>

            {fotografia && (
              <div className="duplicado-modal-foto">
                <img
                  src={fotografiaUrl}
                  alt="Evidencia del intento duplicado"
                />
              </div>
            )}

            <div className="duplicado-modal-acciones duplicado-modal-acciones-final">
              <button
                type="button"
                className="duplicado-modal-boton-secundario"
                onClick={() => cerrarModalIncidencia()}
              >
                Cancelar
              </button>

              <button
                type="button"
                className="duplicado-modal-boton-principal"
                onClick={() => void guardarIncidencia()}
                disabled={guardandoIncidencia}
              >
                {guardandoIncidencia ? "Guardando..." : "Guardar incidencia"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default ResultadoHabilitacion;
