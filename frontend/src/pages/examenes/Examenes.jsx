import { invalidarCacheExamen } from "../../offline/cacheApi";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  FiChevronLeft,
  FiChevronRight,
  FiClipboard,
  FiEdit2,
  FiEye,
  FiPlus,
  FiTrash2,
  FiSearch,
} from "react-icons/fi";

import {
  eliminarExamen,
  obtenerExamenes,
  obtenerMensajeErrorExamen,
} from "../../services/examenService";
import { useAuth } from "../../context/useAuth";
import DetalleExamen from "./DetalleExamen.jsx";
import {
  formatearFechaExamen,
  formatearTipoEvaluacion,
  obtenerEstadoConfiguracion,
  obtenerEstadoExamen,
  obtenerEstadoRecurso,
  obtenerNombreAsignatura,
} from "./utilsExamen.js";

import "./Examenes.css";
import "./EstadoConfiguracionExamen.css";

const TAMANO_PAGINA = 10;

const ESTADOS_FILTRO = [
  { valor: "", etiqueta: "Todos los estados" },
  { valor: "ACTIVO", etiqueta: "Activo" },
  { valor: "PROGRAMADO", etiqueta: "Programado" },
  { valor: "EN_PREPARACION", etiqueta: "En preparación" },
  { valor: "INACTIVO", etiqueta: "Inactivo" },
];

function Examenes() {
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const [eliminando, setEliminando] = useState(null);
  const [errorEliminar, setErrorEliminar] = useState("");
  async function eliminar(examen) {
    if (
      !window.confirm(
        `¿Eliminar «${examen.nombreExamen}»? Dejará de aparecer en el sistema y sus códigos QR dejarán de funcionar. Los datos se conservarán para auditoría.`,
      )
    )
      return;
    setEliminando(examen.idExamen);
    setErrorEliminar("");
    try {
      await eliminarExamen(examen.idExamen);
      await invalidarCacheExamen(examen.idExamen);
      setExamenes((lista) =>
        lista.filter((e) => e.idExamen !== examen.idExamen),
      );
    } catch (err) {
      setErrorEliminar(
        obtenerMensajeErrorExamen(err, "No se pudo eliminar el examen."),
      );
    } finally {
      setEliminando(null);
    }
  }

  const [examenes, setExamenes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  const [buscar, setBuscar] = useState("");
  const [estado, setEstado] = useState("");
  const [ordenFecha, setOrdenFecha] = useState("ASC");
  const [pagina, setPagina] = useState(1);

  const [examenDetalle, setExamenDetalle] = useState(null);

  const examenDetalleActual = useMemo(() => {
    if (!examenDetalle) return null;

    return (
      examenes.find(
        (examen) =>
          (examen.idExamen ?? examen.id) ===
          (examenDetalle.idExamen ?? examenDetalle.id),
      ) ?? examenDetalle
    );
  }, [examenes, examenDetalle]);

  const extraerLista = (datos) => {
    if (Array.isArray(datos)) {
      return datos;
    }

    if (Array.isArray(datos?.content)) {
      return datos.content;
    }

    return [];
  };

  useEffect(() => {
    let activo = true;
    let consultando = false;
    const cargar = async (inicial = false) => {
      if (consultando) return;
      consultando = true;
      try {
        const respuesta = await obtenerExamenes();
        const lista = extraerLista(respuesta.data);

        if (activo) {
          setExamenes(lista);
          setError("");
        }
      } catch (err) {
        console.error("Error cargando exámenes:", err);

        if (activo && inicial) {
          setExamenes([]);
          setError(obtenerMensajeErrorExamen(err));
        }
      } finally {
        consultando = false;

        if (activo && inicial) {
          setCargando(false);
        }
      }
    };

    cargar(true);

    const intervalo = setInterval(() => {
      if (document.visibilityState === "visible") {
        cargar();
      }
    }, 60000);

    return () => {
      activo = false;
      clearInterval(intervalo);
    };
  }, []);

  const examenesFiltrados = useMemo(() => {
    const termino = buscar.trim().toLocaleLowerCase("es");

    return examenes
      .filter((examen) => {
        const nombre = String(examen.nombreExamen ?? "").toLocaleLowerCase(
          "es",
        );

        const asignatura = String(
          obtenerNombreAsignatura(examen),
        ).toLocaleLowerCase("es");

        const coincideBusqueda =
          !termino || nombre.includes(termino) || asignatura.includes(termino);

        const coincideEstado =
          !estado || obtenerEstadoExamen(examen.estado).clave === estado;

        return coincideBusqueda && coincideEstado;
      })
      .sort((a, b) => {
        if (!a.fechaExamen && b.fechaExamen) return 1;
        if (a.fechaExamen && !b.fechaExamen) return -1;
        if (!a.fechaExamen && !b.fechaExamen) {
          return (
            Number(b.idExamen ?? b.id ?? 0) - Number(a.idExamen ?? a.id ?? 0)
          );
        }
        const fechaA = a.fechaExamen;
        const fechaB = b.fechaExamen;
        const horarioA = `${fechaA}T${a.horaInicio || "23:59:59"}`;
        const horarioB = `${fechaB}T${b.horaInicio || "23:59:59"}`;
        const comparacion =
          horarioA.localeCompare(horarioB) ||
          Number(b.idExamen ?? b.id ?? 0) - Number(a.idExamen ?? a.id ?? 0);
        return ordenFecha === "ASC" ? comparacion : -comparacion;
      });
  }, [examenes, buscar, estado, ordenFecha]);

  const totalPaginas = Math.max(
    1,
    Math.ceil(examenesFiltrados.length / TAMANO_PAGINA),
  );

  const paginaActual = Math.min(pagina, totalPaginas);

  const examenesPagina = examenesFiltrados.slice(
    (paginaActual - 1) * TAMANO_PAGINA,
    paginaActual * TAMANO_PAGINA,
  );

  const actualizarBusqueda = (valor) => {
    setBuscar(valor);
    setPagina(1);
  };

  const actualizarEstado = (valor) => {
    setEstado(valor);
    setPagina(1);
  };

  return (
    <div className="examenes-pagina">
      <header className="examenes-encabezado">
        <div>
          <h1>Exámenes</h1>

          <p>Consulta y administra los exámenes registrados en el sistema.</p>
        </div>

        <button
          type="button"
          className="examenes-boton-principal"
          onClick={() => navigate("/examenes/registro")}
        >
          <FiPlus />
          Nuevo examen
        </button>
      </header>

      <section className="examenes-filtros">
        <div className="examenes-buscador">
          <FiSearch />

          <input
            type="search"
            placeholder="Buscar examen por nombre o asignatura..."
            aria-label="Buscar exámenes"
            value={buscar}
            onChange={(e) => actualizarBusqueda(e.target.value)}
          />
        </div>

        <select
          aria-label="Filtrar por estado"
          value={estado}
          onChange={(e) => actualizarEstado(e.target.value)}
        >
          {ESTADOS_FILTRO.map((opcion) => (
            <option key={opcion.valor} value={opcion.valor}>
              {opcion.etiqueta}
            </option>
          ))}
        </select>

        <select
          aria-label="Ordenar exámenes por fecha"
          value={ordenFecha}
          onChange={(e) => {
            setOrdenFecha(e.target.value);
            setPagina(1);
          }}
        >
          <option value="ASC">Fecha: más cercana a más lejana</option>
          <option value="DESC">Fecha: más lejana a más cercana</option>
        </select>
      </section>

      {(errorEliminar || error) && (
        <div className="examenes-error" role="alert">
          {errorEliminar || error}
        </div>
      )}

      <section className="examenes-panel">
        <div className="examenes-tabla-contenedor">
          <table className="examenes-tabla">
            <thead>
              <tr>
                <th>ID</th>
                <th>Código</th>
                <th>Nombre</th>
                <th>Asignatura</th>
                <th>Tipo</th>
                <th>Gestión</th>
                <th>Fecha del examen</th>
                <th>Estado</th>
                <th>Configuración</th>
                <th>Habilitaciones</th>
                <th>Ambientes</th>
                <th>Acciones</th>
              </tr>
            </thead>

            <tbody>
              {cargando ? (
                <tr>
                  <td colSpan={12} className="examenes-mensaje-tabla">
                    Cargando exámenes...
                  </td>
                </tr>
              ) : examenesPagina.length === 0 ? (
                <tr>
                  <td colSpan={12} className="examenes-mensaje-tabla">
                    <FiClipboard size={26} />

                    <span>
                      {error
                        ? "No se pudo consultar la lista de exámenes."
                        : examenes.length === 0
                          ? "No hay exámenes registrados."
                          : "No se encontraron exámenes con los filtros aplicados."}
                    </span>
                  </td>
                </tr>
              ) : (
                examenesPagina.map((examen) => {
                  const estadoVisual = obtenerEstadoExamen(examen.estado);

                  const configuracionVisual =
                    obtenerEstadoConfiguracion(examen);

                  const habilitaciones = obtenerEstadoRecurso(
                    examen.habilitaciones ?? examen.estadoHabilitaciones,
                  );

                  const ambientes = obtenerEstadoRecurso(
                    examen.ambientes ?? examen.estadoAmbientes,
                  );

                  return (
                    <tr key={examen.idExamen ?? examen.id}>
                      <td className="examenes-id">
                        {examen.idExamen ?? examen.id}
                      </td>

                      <td className="examenes-codigo">
                        {examen.codigo || "—"}
                      </td>

                      <td>{examen.nombreExamen || "—"}</td>

                      <td>{obtenerNombreAsignatura(examen)}</td>

                      <td>{formatearTipoEvaluacion(examen.tipoEvaluacion)}</td>

                      <td>{examen.gestion || "—"}</td>

                      <td>{formatearFechaExamen(examen.fechaExamen)}</td>

                      <td>
                        <span
                          className={`examenes-estado ${estadoVisual.clase}`}
                        >
                          {estadoVisual.etiqueta}
                        </span>
                      </td>

                      <td>
                        <span
                          className={`examenes-configuracion ${configuracionVisual.clase}`}
                        >
                          {configuracionVisual.etiqueta}
                        </span>
                      </td>

                      <td>
                        <span
                          className={`examenes-recurso ${habilitaciones.clase}`}
                        >
                          {habilitaciones.etiqueta}
                        </span>
                      </td>

                      <td>
                        <span className={`examenes-recurso ${ambientes.clase}`}>
                          {ambientes.etiqueta}
                        </span>
                      </td>

                      <td>
                        <div className="examenes-acciones">
                          <button
                            type="button"
                            className="examenes-boton-accion"
                            title="Ver detalle"
                            aria-label="Ver detalle del examen"
                            onClick={() => setExamenDetalle(examen)}
                          >
                            <FiEye />
                          </button>

                          <button
                            type="button"
                            className="examenes-boton-accion"
                            title="Editar examen"
                            aria-label="Editar examen"
                            onClick={() =>
                              navigate(
                                `/examenes/${examen.idExamen ?? examen.id}/editar`,
                              )
                            }
                          >
                            <FiEdit2 />
                          </button>
                          {usuario?.nombreRol === "DOCENTE" &&
                            Number(usuario.idUsuario) ===
                              Number(examen.idDocente) && (
                              <button
                                type="button"
                                className="examenes-boton-accion"
                                title="Eliminar examen"
                                aria-label={`Eliminar ${examen.nombreExamen}`}
                                disabled={eliminando !== null}
                                onClick={() => eliminar(examen)}
                              >
                                <FiTrash2 />
                              </button>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <footer className="examenes-pie">
          <span>
            Mostrando {examenesPagina.length} de {examenesFiltrados.length}{" "}
            exámenes
          </span>

          <div className="examenes-paginacion">
            <button
              type="button"
              aria-label="Página anterior"
              disabled={paginaActual <= 1}
              onClick={() => setPagina(paginaActual - 1)}
            >
              <FiChevronLeft />
            </button>

            <span>
              {paginaActual} / {totalPaginas}
            </span>

            <button
              type="button"
              aria-label="Página siguiente"
              disabled={paginaActual >= totalPaginas}
              onClick={() => setPagina(paginaActual + 1)}
            >
              <FiChevronRight />
            </button>
          </div>
        </footer>
      </section>

      {examenDetalleActual && (
        <DetalleExamen
          examen={examenDetalleActual}
          onCerrar={() => setExamenDetalle(null)}
        />
      )}
    </div>
  );
}

export default Examenes;
