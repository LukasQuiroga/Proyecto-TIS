import { useCallback, useEffect, useRef, useState } from "react";
import { FiCheckCircle } from "react-icons/fi";
import { LuScanLine, LuScanQrCode } from "react-icons/lu";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";

import {
  identificarEstudiantePorQr,
  obtenerFotoEstudianteIdentificado,
} from "../../services/validacionHabilitacionService";

import "./IdentificarDocumento.css";
import "./IdentificarQr.css";
import ResultadoHabilitacion from "./ResultadoHabilitacion";

const LONGITUD_MAXIMA_TOKEN = 8192;

function obtenerMensajeError(error) {
  const estado = error.response?.status;

  if (!error.response) {
    return "Error de conexión. No se pudo consultar al estudiante.";
  }

  if (estado === 400) {
    return "El código QR es inválido, está dañado o tiene un formato incorrecto.";
  }

  if (estado === 403) {
    return "No tiene permisos para identificar estudiantes en este examen.";
  }

  if (estado === 404) {
    return "No se encontró un código QR de examen con esa información.";
  }

  if (estado === 409) {
    return (
      error.response?.data?.mensaje ||
      error.response?.data?.message ||
      error.response?.data?.detail ||
      "El código QR no puede utilizarse. Puede estar revocado o no corresponder al examen."
    );
  }

  return (
    error.response?.data?.mensaje ||
    error.response?.data?.message ||
    error.response?.data?.detail ||
    "No se pudo identificar al estudiante."
  );
}

function IdentificarQr() {
  const [camaraAbierta, setCamaraAbierta] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [identificado, setIdentificado] = useState(null);
  const [error, setError] = useState("");
  const [fotoUrl, setFotoUrl] = useState("");

  const solicitudActual = useRef(0);
  const lecturaRealizada = useRef(false);
  const fotoUrlActual = useRef("");
  useEffect(() => {
    return () => {
      solicitudActual.current += 1;

      if (fotoUrlActual.current) {
        URL.revokeObjectURL(fotoUrlActual.current);
        fotoUrlActual.current = "";
      }
    };
  }, []);

  const limpiarIdentificacion = () => {
    solicitudActual.current += 1;

    if (fotoUrlActual.current) {
      URL.revokeObjectURL(fotoUrlActual.current);
      fotoUrlActual.current = "";
    }

    setFotoUrl("");
    setIdentificado(null);
    setError("");
    setBuscando(false);
  };

  const procesarToken = useCallback(async (contenido) => {
    const token = typeof contenido === "string" ? contenido.trim() : "";
    const solicitud = ++solicitudActual.current;

    setIdentificado(null);
    setError("");
    setFotoUrl("");

    if (fotoUrlActual.current) {
      URL.revokeObjectURL(fotoUrlActual.current);
      fotoUrlActual.current = "";
    }

    if (!token || token.length > LONGITUD_MAXIMA_TOKEN) {
      setError("El código QR está vacío o supera la longitud permitida.");
      return;
    }

    setBuscando(true);

    try {
      const datos = await identificarEstudiantePorQr(token);

      if (solicitud !== solicitudActual.current) {
        return;
      }

      if (
        !datos ||
        !Number.isSafeInteger(datos.idExamen) ||
        datos.idExamen <= 0 ||
        !Number.isSafeInteger(Number(datos.idEstudiante)) ||
        Number(datos.idEstudiante) <= 0 ||
        !String(datos.nombreEstudiante ?? "").trim() ||
        typeof datos.asociadoAlExamen !== "boolean"
      ) {
        setError(
          "El servidor devolvió información incompleta o inconsistente.",
        );
        return;
      }

      setIdentificado({ ...datos, codigoQr: token });

      if (datos.tieneFoto && datos.asociadoAlExamen) {
        try {
          const foto = await obtenerFotoEstudianteIdentificado(
            datos.idExamen,
            datos.idEstudiante,
          );

          if (solicitud !== solicitudActual.current) {
            return;
          }

          const url = URL.createObjectURL(foto);
          fotoUrlActual.current = url;
          setFotoUrl(url);
        } catch {
          if (solicitud === solicitudActual.current) {
            setFotoUrl("");
          }
        }
      }
    } catch (errorSolicitud) {
      if (solicitud !== solicitudActual.current) {
        return;
      }

      setError(obtenerMensajeError(errorSolicitud));
    } finally {
      if (solicitud === solicitudActual.current) {
        setBuscando(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!camaraAbierta) {
      return;
    }

    let cancelado = false;
    let scanner = null;
    let iniciado = false;

    const iniciarCamara = async () => {
      try {
        scanner = new Html5Qrcode("identificacion-lector-qr", {
          verbose: false,
          formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        });

        await scanner.start(
          { facingMode: "environment" },
          { fps: 15 },
          (textoEscaneado) => {
            if (cancelado || lecturaRealizada.current) {
              return;
            }

            lecturaRealizada.current = true;
            setCamaraAbierta(false);
            void procesarToken(textoEscaneado);
          },
          () => {},
        );

        iniciado = true;

        if (cancelado) {
          await scanner.stop();
          iniciado = false;
          await scanner.clear();
        }
      } catch {
        if (!cancelado) {
          setCamaraAbierta(false);
          setError(
            "No se pudo iniciar la cámara. Verifique los permisos del navegador y utilice HTTPS o localhost.",
          );
        }
      }
    };

    void iniciarCamara();

    return () => {
      cancelado = true;

      if (scanner && iniciado) {
        void scanner
          .stop()
          .catch(() => {})
          .finally(() => {
            void scanner.clear().catch(() => {});
          });
      }
    };
  }, [camaraAbierta, procesarToken]);

  const abrirCamara = () => {
    if (buscando || camaraAbierta) {
      return;
    }

    limpiarIdentificacion();
    lecturaRealizada.current = false;
    setCamaraAbierta(true);
    document.querySelector(".qr-panel-lector")?.scrollIntoView({ block: "center" });
  };

  const cerrarCamara = () => {
    setCamaraAbierta(false);
  };

  useEffect(() => {
    if (!identificado?.fin) return;
    const timer = setTimeout(
      () => {
        setIdentificado(null);
        setError("Terminó el horario de asistencia de este examen.");
      },
      Math.max(0, Date.parse(identificado.fin) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [identificado]);

  const buscarOtro = () => {
    setCamaraAbierta(false);
    limpiarIdentificacion();
    lecturaRealizada.current = false;
  };

  return (
    <main className="identificacion-pagina">
      <header className="identificacion-encabezado">
        <h1>Identificación de estudiante mediante QR</h1>
        <p>
          Escanee el QR enviado al estudiante. El examen se identifica
          automáticamente.
        </p>
      </header>

      <div className="qr-distribucion">
        <section className="identificacion-panel qr-panel-lector">
          <h2>Escanear código QR</h2>

          <div className="qr-visor">
            {camaraAbierta ? (
              <div
                id="identificacion-lector-qr"
                aria-label="Lector de códigos QR"
              />
            ) : (
              <div className="qr-espera">
                <LuScanLine aria-hidden="true" />
                <span>Cámara / Escáner</span>
              </div>
            )}
          </div>
          <div className="identificacion-formulario">
            <div className="identificacion-botones">
              <button
                type="button"
                className="identificacion-boton identificacion-primario"
                onClick={abrirCamara}
                disabled={buscando || camaraAbierta}
              >
                {camaraAbierta ? "Cámara activa" : "Escanear QR"}
              </button>

              {camaraAbierta && (
                <button
                  type="button"
                  className="identificacion-boton identificacion-secundario"
                  onClick={cerrarCamara}
                >
                  Cerrar cámara
                </button>
              )}

              <button
                type="button"
                className="identificacion-boton identificacion-secundario"
                onClick={buscarOtro}
              >
                Limpiar
              </button>
            </div>
          </div>
        </section>

        <div className="qr-resultados">
          {!identificado && !buscando && !error && (
            <section className="qr-sin-datos" role="status">
              <LuScanQrCode aria-hidden="true" />
              <h2>Esperando lectura de código QR</h2>
              <p>
                Los datos del estudiante y el estado de asistencia aparecerán
                aquí automáticamente.
              </p>
            </section>
          )}
          {buscando && (
            <div className="identificacion-nota" role="status">
              Consultando la información del estudiante...
            </div>
          )}

          {error && (
            <div
              className="identificacion-alerta identificacion-error"
              role="alert"
            >
              <strong>No se pudo identificar al estudiante.</strong>
              <p>{error}</p>
            </div>
          )}

          {identificado && (
            <>
              <div
                className="identificacion-alerta identificacion-exito"
                role="status"
              >
                <FiCheckCircle aria-hidden="true" />
                <strong>Estudiante identificado correctamente.</strong>
                <p>
                  Se encontró la información asociada al código QR escaneado.
                </p>
              </div>

              <section className="identificacion-perfil identificacion-qr-perfil">
                <div className="identificacion-qr-fotografia">
                  {fotoUrl ? (
                    <img
                      src={fotoUrl}
                      alt="Fotografía del estudiante identificado"
                    />
                  ) : (
                    <span>
                      {identificado.tieneFoto
                        ? "Foto no disponible"
                        : "Sin fotografía"}
                    </span>
                  )}
                </div>

                <div className="identificacion-qr-informacion">
                  <h2>Información del estudiante</h2>

                  <div className="identificacion-detalle">
                    <strong>Nombre:</strong>
                    <span>{identificado.nombreEstudiante}</span>
                  </div>

                  <div className="identificacion-detalle">
                    <strong>Documento de identidad:</strong>
                    <span>
                      {identificado.documentoIdentidad || "No registrado"}
                    </span>
                  </div>

                  <div className="identificacion-detalle">
                    <strong>Código universitario:</strong>
                    <span>
                      {identificado.codigoUniversitario || "No registrado"}
                    </span>
                  </div>

                  <div className="identificacion-detalle">
                    <strong>Examen:</strong>
                    <span>
                      {identificado.nombreExamen ||
                        "Examen " + identificado.idExamen}
                    </span>
                  </div>
                </div>
              </section>

              {identificado.asociadoAlExamen ? (
                <ResultadoHabilitacion
                  key={identificado.codigoQr}
                  idExamen={identificado.idExamen}
                  idEstudiante={identificado.idEstudiante}
                  nombreEstudiante={identificado.nombreEstudiante}
                  codigoEstudiante={identificado.codigoUniversitario || ""}
                  nombreExamen={
                    identificado.nombreExamen ||
                    "Examen " + identificado.idExamen
                  }
                  metodoRegistro="QR"
                  codigoQr={identificado.codigoQr}
                />
              ) : (
                <p role="alert">
                  El estudiante no está inscrito en el examen de este QR.
                </p>
              )}

              <div className="identificacion-acciones">
                <button
                  type="button"
                  className="identificacion-boton identificacion-primario"
                  onClick={abrirCamara}
                  disabled={buscando || camaraAbierta}
                >
                  Registrar nuevo estudiante
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

export default IdentificarQr;
