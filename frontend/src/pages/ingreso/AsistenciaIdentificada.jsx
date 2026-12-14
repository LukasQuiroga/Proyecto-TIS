import { useEffect, useState } from "react";
import { useAuth } from "../../context/useAuth";
import {
  comprobarCorrespondencia,
  obtenerExamenesIdentificacionDocumento,
} from "../../services/validacionHabilitacionService";
import ResultadoHabilitacion from "./ResultadoHabilitacion";

function VerificarEstudiante({ examen, estudiante, metodo, onSiguiente }) {
  const [estado, setEstado] = useState("Verificando inscripción…");
  const [intento, setIntento] = useState(0);
  const id = Number(estudiante.idEstudiante);
  const idExamen = Number(examen.idExamen);
  useEffect(() => {
    let vigente = true;
    async function verificar() {
      try {
        const datos = await comprobarCorrespondencia(idExamen, id);
        if (!vigente) return;
        if (
          Number(datos?.idExamen) !== idExamen ||
          Number(datos?.idEstudiante) !== id ||
          typeof datos.corresponde !== "boolean" ||
          datos.corresponde !== datos.puedeContinuar
        ) {
          throw new Error("Respuesta de inscripción inválida");
        }
        setEstado(
          datos.corresponde
            ? "inscrito"
            : "El estudiante no está inscrito en este examen.",
        );
      } catch {
        if (vigente) setEstado("error");
      }
    }
    void verificar();
    return () => {
      vigente = false;
    };
  }, [idExamen, id, intento]);
  if (estado === "error")
    return (
      <p role="alert">
        No se pudo comprobar la inscripción.{" "}
        <button
          type="button"
          onClick={() => {
            setEstado("Verificando inscripción…");
            setIntento((n) => n + 1);
          }}
        >
          Reintentar
        </button>
      </p>
    );
  if (estado !== "inscrito") return <p role="status">{estado}</p>;
  return (
    <ResultadoHabilitacion
      idExamen={idExamen}
      idEstudiante={id}
      onSiguiente={onSiguiente}
      metodoRegistro={metodo}
      nombreExamen={examen.nombreExamen}
      nombreEstudiante={estudiante.nombreEstudiante}
      codigoEstudiante={estudiante.codigoUniversitario || ""}
    />
  );
}

export default function AsistenciaIdentificada({
  estudiante,
  metodo,
  onSiguiente,
  children,
}) {
  const { usuario } = useAuth();
  const docente = usuario?.nombreRol === "DOCENTE";
  const [examenes, setExamenes] = useState(null);
  const [id, setId] = useState("");
  const [error, setError] = useState(false);
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    let vigente = true;
    async function cargar() {
      try {
        const lista = await obtenerExamenesIdentificacionDocumento();
        if (!vigente) return;
        setError(false);
        setId((actual) =>
          lista.some((e) => String(e.idExamen) === actual)
            ? actual
            : String(
                (docente || lista.length === 1 ? lista[0]?.idExamen : "") ?? "",
              ),
        );
        setExamenes(lista);
      } catch {
        if (vigente) {
          setError(true);
          setExamenes([]);
        }
      }
    }
    void cargar();
    const intervalo = setInterval(cargar, 30000);
    return () => {
      clearInterval(intervalo);
      vigente = false;
    };
  }, [docente, intento]);
  useEffect(() => {
    if (!examenes?.length) return;
    const fin = Math.min(...examenes.map((e) => Date.parse(e.fin)));
    const timer = setTimeout(
      () => {
        setExamenes((lista) =>
          lista.filter((e) => Date.parse(e.fin) > Date.now()),
        );
        setIntento((n) => n + 1);
      },
      Math.max(0, fin - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [examenes]);
  const seleccionado = examenes?.find((e) => String(e.idExamen) === id);
  return (
    <>
      <section className="identificacion-panel asistencia-selector">
        <label htmlFor="asistencia-examen">Examen para tomar asistencia</label>
        <div className="asistencia-opcion">
        <select
          id="asistencia-examen"
          value={id}
          onChange={(e) => setId(e.target.value)}
          disabled={!examenes?.length}
        >
          <option value="">
            {error
              ? "Exámenes no disponibles"
              : !examenes
                ? "Cargando exámenes…"
                : examenes.length
                  ? "Seleccione un examen"
                  : "Sin exámenes disponibles"}
          </option>
          {examenes?.map((e) => (
            <option key={e.idExamen} value={e.idExamen}>
              {e.nombreExamen} · {e.materia} · {e.codigo}
            </option>
          ))}
        </select>
        {seleccionado && (
          <div className="asistencia-examen-completo" aria-hidden="true">
            <strong>{seleccionado.nombreExamen}</strong>
            <span>{[seleccionado.materia, seleccionado.codigo].filter(Boolean).join(" · ")}</span>
          </div>
        )}
        </div>
        {error && (
          <button
            type="button"
            onClick={() => {
              setError(false);
              setIntento((n) => n + 1);
            }}
          >
            Reintentar
          </button>
        )}
      </section>
      {children}
      {estudiante && seleccionado && (
        <VerificarEstudiante
          key={id + ":" + estudiante.idEstudiante}
          examen={seleccionado}
          estudiante={estudiante}
          onSiguiente={onSiguiente}
          metodo={metodo}
        />
      )}
    </>
  );
}
