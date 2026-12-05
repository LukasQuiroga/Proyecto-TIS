import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import {
  actualizarExamen,
  buscarEstudiantesExamen,
  obtenerAsignaturasParaExamen,
  obtenerExamenPorId,
  obtenerHorariosDisponibles,
  obtenerPlanEstudiosMateria,
  registrarExamen,
} from "../../services/examenService";
import FotoEstudiante from "../../components/examenes/FotoEstudiante.jsx";
import ModalExito from "../../components/Modal/ModalExito.jsx";
import ModalError from "../../components/Modal/ModalError.jsx";

import "./RegistrarExamen.css";

const TIPOS_EXAMEN = [
  { valor: "PRIMER_PARCIAL", etiqueta: "Primer parcial" },
  { valor: "SEGUNDO_PARCIAL", etiqueta: "Segundo Parcial" },
  { valor: "FINAL", etiqueta: "Final" },
  { valor: "PRACTICO", etiqueta: "Práctico" },
  { valor: "ESTANCIA", etiqueta: "Estancia" },
];

const ESTADOS_EXAMEN = [
  { valor: "ACTIVO", etiqueta: "Activo" },
  { valor: "PROGRAMADO", etiqueta: "Programado" },
  { valor: "EN_PREPARACION", etiqueta: "En preparación" },
  { valor: "INACTIVO", etiqueta: "Inactivo" },
];

const DATOS_INICIALES = {
  codigoExamen: "",
  nombreExamen: "",
  idMateria: "",
  tipoEvaluacion: "",
  gestion: "",
  estado: "ACTIVO",
  descripcion: "",
  fechaExamen: "",
  horaInicio: "",
  horaFin: "",
};

const MENSAJE_VALIDACION =
  "Complete la información obligatoria antes de guardar.";

const ANIO_ACTUAL = new Date().getFullYear();

const PERIODOS_POR_PLAN = {
  SEMESTRAL: [1, 2, 3, 4],
  ANUAL: [1, 2, 3],
};

const generarCodigoExamen = () => {
  const letras = Array.from({ length: 3 }, () =>
    String.fromCharCode(65 + Math.floor(Math.random() * 26)),
  ).join("");
  const numeros = String(Math.floor(Math.random() * 1000)).padStart(3, "0");

  return `${letras}-${numeros}`;
};

const construirNombreExamen = (tipoEvaluacion, idMateria, asignaturas) => {
  const tipo = TIPOS_EXAMEN.find((t) => t.valor === tipoEvaluacion);
  const materia = asignaturas.find(
    (m) => String(m.idMateria) === String(idMateria),
  );

  if (!tipo || !materia) {
    return null;
  }

  return `${tipo.etiqueta} ${materia.nombreAsignatura}`;
};

function Campo({ id, etiqueta, requerido = false, error, children }) {
  return (
    <div className="registrar-examen-campo">
      <label htmlFor={id}>
        {etiqueta}

        {requerido && <span className="registrar-examen-asterisco"> *</span>}
      </label>

      {children}

      {error && (
        <span className="registrar-examen-error-campo" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

function RegistrarExamen() {
  const navigate = useNavigate();
  const { id } = useParams();

  const modoEdicion = Boolean(id);

  const [datos, setDatos] = useState(() => ({
    ...DATOS_INICIALES,
    codigoExamen: modoEdicion ? "" : generarCodigoExamen(),
  }));
  const [errores, setErrores] = useState({});
  const [alerta, setAlerta] = useState("");
  const [errorModal, setErrorModal] = useState(null);

  const [asignaturas, setAsignaturas] = useState([]);
  const [cargandoAsignaturas, setCargandoAsignaturas] = useState(true);
  const [errorAsignaturas, setErrorAsignaturas] = useState("");

  const [cargandoExamen, setCargandoExamen] = useState(modoEdicion);
  const [datosOriginales, setDatosOriginales] = useState(null);
  const [auxiliaresOriginales, setAuxiliaresOriginales] = useState([]);
  const [guardando, setGuardando] = useState(false);
  const [mostrarExito, setMostrarExito] = useState(false);

  const [auxiliares, setAuxiliares] = useState([]);
  const [seleccionados, setSeleccionados] = useState(() => new Set());
  const [modalAñadirAbierto, setModalAñadirAbierto] = useState(false);
  const [tipoBusqueda, setTipoBusqueda] = useState("Nombre");
  const [terminoBusqueda, setTerminoBusqueda] = useState("");
  const [resultadosBusqueda, setResultadosBusqueda] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [busquedaRealizada, setBusquedaRealizada] = useState(false);
  const [estudianteSeleccionado, setEstudianteSeleccionado] = useState(null);
  const [modalConfirmarCancelar, setModalConfirmarCancelar] = useState(false);
  const [modalNoEncontrado, setModalNoEncontrado] = useState(false);

  const [planCargado, setPlanCargado] = useState(null);
  const [cargandoPlan, setCargandoPlan] = useState(false);
  const materiaAnteriorRef = useRef(datos.idMateria);
  const [horariosDisponibles, setHorariosDisponibles] = useState([]);
  const [cargandoHorarios, setCargandoHorarios] = useState(false);
  const [errorHorarios, setErrorHorarios] = useState("");
  const [horarioOriginal, setHorarioOriginal] = useState(null);
  const [recargaHorarios, setRecargaHorarios] = useState(0);
  const [horarioAbierto, setHorarioAbierto] = useState(false);
  const horarioContenedorRef = useRef(null);
  const [consultaHorarios, setConsultaHorarios] = useState(null);

  useEffect(() => {
    let activo = true;

    const cargarAsignaturas = async () => {
      setCargandoAsignaturas(true);

      try {
        const respuesta = await obtenerAsignaturasParaExamen();
        const lista = Array.isArray(respuesta.data) ? respuesta.data : [];

        if (activo) {
          setAsignaturas(lista);
          setErrorAsignaturas("");
        }
      } catch (error) {
        console.error("Error cargando asignaturas:", error);

        if (activo) {
          setAsignaturas([]);
          setErrorAsignaturas(
            "No se pudieron cargar las asignaturas disponibles.",
          );
        }
      } finally {
        if (activo) {
          setCargandoAsignaturas(false);
        }
      }
    };

    cargarAsignaturas();

    return () => {
      activo = false;
    };
  }, []);

  useEffect(() => {
    if (!modoEdicion) {
      return undefined;
    }

    let activo = true;

    const cargarExamen = async () => {
      setCargandoExamen(true);

      try {
        const respuesta = await obtenerExamenPorId(id);
        const examen = respuesta.data;

        if (activo && examen) {
          const datosCargados = {
            codigoExamen: examen.codigo ?? "",
            nombreExamen: examen.nombreExamen ?? "",
            idMateria: examen.idMateria ? String(examen.idMateria) : "",
            tipoEvaluacion: examen.tipoEvaluacion ?? "",
            gestion: examen.gestion ?? "",
            estado: examen.estado ?? "ACTIVO",
            descripcion: examen.descripcion ?? "",
            fechaExamen: examen.fechaExamen ?? "",
            horaInicio: examen.horaInicio?.slice(0, 5) ?? "",
            horaFin: examen.horaFin?.slice(0, 5) ?? "",
          };

          materiaAnteriorRef.current = datosCargados.idMateria;

          setDatos(datosCargados);
          setDatosOriginales({ ...datosCargados });

          setAuxiliares(
            Array.isArray(examen.auxiliares) ? examen.auxiliares : [],
          );

          setAuxiliaresOriginales(
            Array.isArray(examen.auxiliares)
              ? [...examen.auxiliares]
              : [],
          );

          setHorarioOriginal({
            fechaExamen: examen.fechaExamen ?? "",
            horaInicio: examen.horaInicio?.slice(0, 5) ?? "",
            horaFin: examen.horaFin?.slice(0, 5) ?? "",
          });
        }
      } catch (error) {
        console.error("Error cargando el examen:", error);

        if (activo) {
          setErrorModal({
            titulo: "No se pudo cargar el examen",
            mensaje: "No se pudo cargar la información del examen.",
          });
        }
      } finally {
        if (activo) {
          setCargandoExamen(false);
        }
      }
    };

    cargarExamen();

    return () => {
      activo = false;
    };
  }, [id, modoEdicion]);

  useEffect(() => {
    if (
      !datos.fechaExamen ||
      !datos.idMateria ||
      (modoEdicion && cargandoExamen)
    ) {
      return undefined;
    }

    let activo = true;

    const cargarHorarios = async () => {
      setCargandoHorarios(true);
      setErrorHorarios("");
      setHorariosDisponibles([]);

      try {
        const respuesta = await obtenerHorariosDisponibles(
          datos.fechaExamen,
          Number(datos.idMateria),
          modoEdicion ? Number(id) : null,
        );

        if (!activo) {
          return;
        }

        const horarios = Array.isArray(respuesta.data)
          ? respuesta.data.map((horario) => ({
              horaInicio: horario.horaInicio.slice(0, 5),
              horaFin: horario.horaFin.slice(0, 5),
            }))
          : [];

        setHorariosDisponibles(horarios);
        setConsultaHorarios({
          fecha: datos.fechaExamen,
          idMateria: datos.idMateria,
        });
      } catch (error) {
        if (!activo) {
          return;
        }

        console.error("Error cargando horarios:", error);
        setHorariosDisponibles([]);
        setErrorHorarios(
          "No se pudieron consultar los horarios disponibles.",
        );
      } finally {
        if (activo) {
          setCargandoHorarios(false);
        }
      }
    };

    cargarHorarios();

    return () => {
      activo = false;
    };
  }, [
    datos.fechaExamen,
    datos.idMateria,
    modoEdicion,
    cargandoExamen,
    id,
    recargaHorarios,
  ]);

  useEffect(() => {
    const materiaAnterior = materiaAnteriorRef.current;
    const materiaActual = datos.idMateria;

    if (materiaAnterior !== materiaActual && !cargandoExamen) {
      setDatos((anterior) =>
        anterior.gestion ? { ...anterior, gestion: "" } : anterior,
      );
    }

    materiaAnteriorRef.current = materiaActual;
  }, [datos.idMateria, cargandoExamen]);

  useEffect(() => {
    if (!datos.idMateria) {
      return undefined;
    }

    let activo = true;

    const cargarPlan = async () => {
      setCargandoPlan(true);

      try {
        const respuesta = await obtenerPlanEstudiosMateria(datos.idMateria);

        if (activo) {
          setPlanCargado({
            idMateria: datos.idMateria,
            plan: respuesta.data?.plan ?? "SEMESTRAL",
          });
        }
      } catch (error) {
        console.error("Error cargando plan de estudios:", error);

        if (activo) {
          setPlanCargado({
            idMateria: datos.idMateria,
            plan: "SEMESTRAL",
          });
        }
      } finally {
        if (activo) {
          setCargandoPlan(false);
        }
      }
    };

    cargarPlan();

    return () => {
      activo = false;
    };
  }, [datos.idMateria]);

  useEffect(() => {
    const cerrarAlHacerClickFuera = (evento) => {
      if (
        horarioContenedorRef.current &&
        !horarioContenedorRef.current.contains(evento.target)
      ) {
        setHorarioAbierto(false);
      }
    };

    const cerrarConEscape = (evento) => {
      if (evento.key === "Escape") {
        setHorarioAbierto(false);
      }
    };

    document.addEventListener("pointerdown", cerrarAlHacerClickFuera);
    document.addEventListener("keydown", cerrarConEscape);

    return () => {
      document.removeEventListener("pointerdown", cerrarAlHacerClickFuera);
      document.removeEventListener("keydown", cerrarConEscape);
    };
  }, []);

  const planEstudios =
    planCargado?.idMateria === datos.idMateria ? planCargado.plan : null;

  const opcionesGestion = (() => {
    const periodos =
      PERIODOS_POR_PLAN[planEstudios] ?? PERIODOS_POR_PLAN.SEMESTRAL;

    return periodos.map((periodo) => ({
      valor: `${periodo}/${ANIO_ACTUAL}`,
      etiqueta: `${periodo}/${ANIO_ACTUAL}`,
    }));
  })();

  const nombreExamen = (() => {
    if (!datos.tipoEvaluacion || !datos.idMateria) {
      return "";
    }

    return (
      construirNombreExamen(
        datos.tipoEvaluacion,
        datos.idMateria,
        asignaturas,
      ) ?? datos.nombreExamen
    );
  })();

  const horarioOriginalEnFecha =
    horarioOriginal &&
    horarioOriginal.fechaExamen === datos.fechaExamen &&
    horarioOriginal.horaInicio &&
    horarioOriginal.horaFin
      ? {
          horaInicio: horarioOriginal.horaInicio,
          horaFin: horarioOriginal.horaFin,
          esOriginal: true,
        }
      : null;

  const opcionesHorarios =
    datos.fechaExamen &&
    datos.idMateria &&
    consultaHorarios?.fecha === datos.fechaExamen &&
    consultaHorarios?.idMateria === datos.idMateria
      ? [...horariosDisponibles]
      : [];
  if (
    horarioOriginalEnFecha &&
    !opcionesHorarios.some(
      (horario) =>
        horario.horaInicio === horarioOriginalEnFecha.horaInicio &&
        horario.horaFin === horarioOriginalEnFecha.horaFin,
    )
  ) {
    opcionesHorarios.unshift(horarioOriginalEnFecha);
  }

  const horarioSeleccionado =
    datos.horaInicio && datos.horaFin
      ? `${datos.horaInicio}|${datos.horaFin}`
      : "";

  const datosModificados =
    modoEdicion &&
    datosOriginales !== null &&
    Object.keys(DATOS_INICIALES).some(
      (campo) => datos[campo] !== datosOriginales[campo],
    );

  const idsAuxiliaresActuales = auxiliares
    .map((auxiliar) => auxiliar.idUsuario)
    .sort((a, b) => a - b);

  const idsAuxiliaresOriginales = auxiliaresOriginales
    .map((auxiliar) => auxiliar.idUsuario)
    .sort((a, b) => a - b);

  const auxiliaresModificados =
    modoEdicion &&
    JSON.stringify(idsAuxiliaresActuales) !==
      JSON.stringify(idsAuxiliaresOriginales);

  const hayCambios = datosModificados || auxiliaresModificados;

  const seleccionarHorario = (horario) => {
    setDatos((anterior) => ({
      ...anterior,
      horaInicio: horario.horaInicio,
      horaFin: horario.horaFin,
    }));

    setErrores((anterior) => {
      const siguientes = { ...anterior };
      delete siguientes.horaInicio;
      delete siguientes.horaFin;
      return siguientes;
    });

    setHorarioAbierto(false);
  };

  const actualizarCampo = (campo, valor) => {
    setDatos((anterior) => ({
      ...anterior,
      [campo]: valor,
    }));

    if (errores[campo]) {
      const siguientes = { ...errores };
      delete siguientes[campo];

      setErrores(siguientes);

      if (
        Object.keys(siguientes).length === 0 &&
        alerta === MENSAJE_VALIDACION
      ) {
        setAlerta("");
      }
    }
  };

  const validar = () => {
    const nuevos = {};

    if (auxiliares.length === 0) {
      nuevos.auxiliares =
        "Debe registrar al menos un personal de ingreso.";
    }

    if (!datos.codigoExamen.trim()) {
      nuevos.codigoExamen = "Este campo es obligatorio.";
    } else if (
      datos.codigoExamen.trim().length > 30 ||
      !/^[A-Za-z0-9_-]+$/.test(datos.codigoExamen.trim())
    ) {
      nuevos.codigoExamen =
        "Usa solo letras, números, guion o guion bajo (máx. 30).";
    }

    if (!datos.idMateria) {
      nuevos.idMateria = "Seleccione una asignatura.";
    }

    if (!datos.tipoEvaluacion) {
      nuevos.tipoEvaluacion = "Seleccione un tipo.";
    }

    if (!datos.gestion.trim()) {
      nuevos.gestion = "Este campo es obligatorio.";
    } else if (
      !opcionesGestion.some((opcion) => opcion.valor === datos.gestion)
    ) {
      nuevos.gestion = `Seleccione una gestión válida del año ${ANIO_ACTUAL}.`;
    }

    if (!datos.estado) {
      nuevos.estado = "Seleccione un estado.";
    }

    const tieneFecha = datos.fechaExamen.trim().length > 0;

    if (!tieneFecha) {
      nuevos.fechaExamen = "La fecha del examen es obligatoria.";
    } else {
      const fechaSeleccionada = new Date(`${datos.fechaExamen}T00:00:00`);

      const ahora = new Date();
      ahora.setHours(0, 0, 0, 0);

      if (Number.isNaN(fechaSeleccionada.getTime())) {
        nuevos.fechaExamen = "Ingrese una fecha válida.";
      } else if (fechaSeleccionada < ahora) {
        nuevos.fechaExamen =
          "La fecha del examen no puede ser anterior a la fecha actual.";
      }
    }

    if (!datos.horaInicio || !datos.horaFin) {
      nuevos.horaInicio = "Seleccione un horario para el examen.";
    } else if (
      !opcionesHorarios.some(
        (horario) =>
          horario.horaInicio === datos.horaInicio &&
          horario.horaFin === datos.horaFin,
      )
    ) {
      nuevos.horaInicio = "Seleccione un horario disponible.";
    }

    if (cargandoHorarios) {
      nuevos.horaInicio = "Espere mientras se consultan los horarios.";
    }

    if (errorHorarios) {
      nuevos.horaInicio = errorHorarios;
    }
    return nuevos;
  };

  const abrirModalAñadir = () => {
    setTipoBusqueda("Nombre");
    setTerminoBusqueda("");
    setResultadosBusqueda([]);
    setBusquedaRealizada(false);
    setEstudianteSeleccionado(null);
    setModalNoEncontrado(false);
    setModalConfirmarCancelar(false);
    setModalAñadirAbierto(true);
  };

  const cerrarModalAñadir = () => {
    setModalAñadirAbierto(false);
    setTerminoBusqueda("");
    setResultadosBusqueda([]);
    setBusquedaRealizada(false);
    setEstudianteSeleccionado(null);
    setModalNoEncontrado(false);
    setModalConfirmarCancelar(false);
  };

  const realizarBusqueda = async () => {
    if (!terminoBusqueda.trim()) return;
    setBuscando(true);
    try {
      const respuesta = await buscarEstudiantesExamen(terminoBusqueda.trim());
      const lista = Array.isArray(respuesta.data) ? respuesta.data : [];
      setResultadosBusqueda(lista);
      setBusquedaRealizada(true);
      setEstudianteSeleccionado(null);
      if (lista.length === 0) {
        setModalNoEncontrado(true);
      }
    } catch (error) {
      console.error("Error buscando estudiantes:", error);
      setResultadosBusqueda([]);
      setBusquedaRealizada(true);
      setModalNoEncontrado(true);
    } finally {
      setBuscando(false);
    }
  };

  const seleccionarEstudiante = (estudiante) => {
    setEstudianteSeleccionado(estudiante);
  };

  const confirmarAñadir = () => {
    if (!estudianteSeleccionado) return;
    setAuxiliares((anterior) => {
      if (
        anterior.some(
          (a) => a.idUsuario === estudianteSeleccionado.idUsuario,
        )
      ) {
        return anterior;
      }
      return [...anterior, estudianteSeleccionado];
    });
    cerrarModalAñadir();
  };

  const solicitarCancelarAñadir = () => {
    setModalConfirmarCancelar(true);
  };

  const confirmarCancelarAñadir = () => {
    setModalConfirmarCancelar(false);
    cerrarModalAñadir();
  };

  const toggleSeleccionado = (idUsuario) => {
    setSeleccionados((anterior) => {
      const siguiente = new Set(anterior);
      if (siguiente.has(idUsuario)) {
        siguiente.delete(idUsuario);
      } else {
        siguiente.add(idUsuario);
      }
      return siguiente;
    });
  };

  const eliminarSeleccionados = () => {
    setAuxiliares((anterior) =>
      anterior.filter((a) => !seleccionados.has(a.idUsuario)),
    );
    setSeleccionados(new Set());
  };

  const manejarEnvio = async (evento) => {
    evento.preventDefault();
    if (modoEdicion && !hayCambios) {
      return;
    }

    if (guardando) {
      return;
    }

    const nuevosErrores = validar();

    if (Object.keys(nuevosErrores).length > 0) {
      setErrores(nuevosErrores);
      setErrorModal({
        titulo: "Falta información obligatoria",
        mensaje: MENSAJE_VALIDACION,
      });
      return;
    }

    setErrores({});
    setAlerta("");
    setGuardando(true);

    const cuerpo = {
      codigoExamen: datos.codigoExamen.trim(),
      nombreExamen: nombreExamen.trim(),
      idMateria: Number(datos.idMateria),
      tipoEvaluacion: datos.tipoEvaluacion,
      gestion: datos.gestion.trim(),
      estado: datos.estado,
      descripcion: datos.descripcion.trim() || null,
      fechaExamen: datos.fechaExamen.trim() || null,
      horaInicio: datos.horaInicio.trim() || null,
      horaFin: datos.horaFin.trim() || null,
      idsAuxiliares: auxiliares.map((a) => a.idUsuario),
    };

    try {
      if (modoEdicion) {
        await actualizarExamen(id, cuerpo);
      } else {
        await registrarExamen(cuerpo);
      }

      setMostrarExito(true);
    } catch (error) {
      console.error("Error guardando el examen:", error);

      const status = error?.response?.status;
      const datosError = error?.response?.data;

      const mensajeBackend =
        datosError?.mensaje ||
        datosError?.detail ||
        datosError?.message ||
        "";

      if (status === 409 && !modoEdicion && /c[oó]digo/i.test(mensajeBackend)
      ) {
        const codigoAnterior = datos.codigoExamen;
        const codigoNuevo = generarCodigoExamen();

        setDatos((anterior) => ({
          ...anterior,
          codigoExamen: codigoNuevo,
        }));

        setAlerta(
          `El código ${codigoAnterior} ya está en uso. Se generó el código ${codigoNuevo}; revisa los datos y vuelve a guardar.`,
        );
      } else {
        if (status === 409) {
          setRecargaHorarios((anterior) => anterior + 1);
        }
        setErrorModal({
          titulo: modoEdicion
            ? "No se pudo guardar el examen"
            : "No se pudo registrar el examen",
          mensaje:
            typeof mensajeBackend === "string" && mensajeBackend.trim()
              ? mensajeBackend
              : "No se pudo guardar el examen. Intenta nuevamente.",
        });
      }

      setGuardando(false);
    }
  };

  const claseControl = (campo) =>
    errores[campo]
      ? "registrar-examen-control registrar-examen-control-error"
      : "registrar-examen-control";

  return (
    <div className="registrar-examen-pagina">
      <header className="registrar-examen-encabezado">
        <h1>{modoEdicion ? "Editar examen" : "Registrar examen"}</h1>

        <p>
          Complete la información del examen para utilizarlo en la organización
          de las evaluaciones masivas.
        </p>
      </header>

      {alerta && (
        <div className="registrar-examen-alerta" role="alert">
          <div className="registrar-examen-alerta-icono">!</div>

          <div className="registrar-examen-alerta-texto">
            <strong>
              {modoEdicion
                ? "No se pudo guardar el examen."
                : "No se pudo registrar el examen."}
            </strong>

            <span>{alerta}</span>
          </div>
        </div>
      )}

      <section className="registrar-examen-tarjeta">
        <h2 className="registrar-examen-seccion">Información del examen</h2>

        {modoEdicion && cargandoExamen ? (
          <p className="registrar-examen-cargando">
            Cargando información del examen...
          </p>
        ) : (
          <form onSubmit={manejarEnvio} noValidate>
            <div className="registrar-examen-grid">
              <Campo
                id="examen-codigo"
                etiqueta="Código de examen"
                requerido
                error={errores.codigoExamen}
              >
                <input
                  id="examen-codigo"
                  className={claseControl("codigoExamen")}
                  value={datos.codigoExamen}
                  placeholder="ABC-123"
                  maxLength={7}
                  disabled
                />
              </Campo>

              <Campo
                id="examen-nombre"
                etiqueta="Nombre del examen"
                requerido
                error={errores.nombreExamen}
              >
                <input
                  id="examen-nombre"
                  className={claseControl("nombreExamen")}
                  value={nombreExamen}
                  placeholder="Se genera al seleccionar el tipo y la asignatura"
                  maxLength={120}
                  disabled
                />
              </Campo>

              <Campo
                id="examen-asignatura"
                etiqueta="Asignatura"
                requerido
                error={errores.idMateria}
              >
                <select
                  id="examen-asignatura"
                  className={claseControl("idMateria")}
                  value={datos.idMateria}
                  onChange={(e) => actualizarCampo("idMateria", e.target.value)}
                  disabled={guardando || cargandoAsignaturas || modoEdicion}
                >
                  <option value="">
                    {cargandoAsignaturas
                      ? "Cargando asignaturas..."
                      : "Seleccione una asignatura"}
                  </option>

                  {asignaturas.map((materia) => (
                    <option key={materia.idMateria} value={materia.idMateria}>
                      {materia.nombreAsignatura}
                      {materia.grupo ? ` — ${materia.grupo}` : ""}
                    </option>
                  ))}
                </select>
              </Campo>

              <Campo
                id="examen-tipo"
                etiqueta="Tipo de examen"
                requerido
                error={errores.tipoEvaluacion}
              >
                <select
                  id="examen-tipo"
                  className={claseControl("tipoEvaluacion")}
                  value={datos.tipoEvaluacion}
                  onChange={(e) =>
                    actualizarCampo("tipoEvaluacion", e.target.value)
                  }
                  disabled={guardando}
                >
                  <option value="">Seleccione un tipo</option>

                  {TIPOS_EXAMEN.map((tipo) => (
                    <option key={tipo.valor} value={tipo.valor}>
                      {tipo.etiqueta}
                    </option>
                  ))}
                </select>
              </Campo>

              <Campo
                id="examen-gestion"
                etiqueta="Gestión / periodo"
                requerido
                error={errores.gestion}
              >
                <select
                  id="examen-gestion"
                  className={claseControl("gestion")}
                  value={datos.gestion}
                  onChange={(e) => actualizarCampo("gestion", e.target.value)}
                  disabled={guardando || !datos.idMateria || cargandoPlan}
                >
                  <option value="">
                    {datos.idMateria
                      ? cargandoPlan
                        ? "Cargando..."
                        : "Seleccione un periodo"
                      : "Seleccione primero una asignatura"}
                  </option>

                  {opcionesGestion.map((opcion) => (
                    <option key={opcion.valor} value={opcion.valor}>
                      {opcion.etiqueta}
                    </option>
                  ))}
                </select>
              </Campo>

              <Campo
                id="examen-estado"
                etiqueta="Estado"
                requerido
                error={errores.estado}
              >
                <select
                  id="examen-estado"
                  className={claseControl("estado")}
                  value={datos.estado}
                  onChange={(e) => actualizarCampo("estado", e.target.value)}
                  disabled={guardando}
                >
                  {ESTADOS_EXAMEN.map((estado) => (
                    <option key={estado.valor} value={estado.valor}>
                      {estado.etiqueta}
                    </option>
                  ))}
                </select>
              </Campo>

              <Campo
                id="examen-fecha"
                etiqueta="Fecha del examen"
                requerido
                error={errores.fechaExamen}
              >
                <input
                  id="examen-fecha"
                  type="date"
                  className={claseControl("fechaExamen")}
                  value={datos.fechaExamen}
                  onChange={(e) => {
                    actualizarCampo("fechaExamen", e.target.value);

                    setDatos((anterior) => ({
                      ...anterior,
                      horaInicio: "",
                      horaFin: "",
                    }));

                    setErrores((anterior) => {
                      const siguientes = { ...anterior };
                      delete siguientes.horaInicio;
                      delete siguientes.horaFin;
                      return siguientes;
                    });
                  }}
                  disabled={guardando}
                />
              </Campo>

              <Campo
                id="examen-horario"
                etiqueta="Horario del examen"
                requerido
                error={errores.horaInicio}
              >
                <div
                  className="registrar-examen-horario-contenedor"
                  ref={horarioContenedorRef}
                >
                  <button
                    id="examen-horario"
                    type="button"
                    className={`${claseControl("horaInicio")} registrar-examen-horario-boton`}
                    aria-expanded={horarioAbierto}
                    aria-controls="examen-horario-opciones"
                    onClick={() => setHorarioAbierto((anterior) => !anterior)}
                    disabled={
                      guardando ||
                      !datos.fechaExamen ||
                      cargandoHorarios ||
                      Boolean(errorHorarios) ||
                      opcionesHorarios.length === 0
                    }
                  >
                    <span>
                      {!datos.fechaExamen
                        ? "Seleccione primero una fecha"
                        : cargandoHorarios
                          ? "Consultando horarios..."
                          : errorHorarios
                            ? "No se pudieron cargar los horarios"
                            : opcionesHorarios.length === 0
                              ? "No hay horarios disponibles"
                              : horarioSeleccionado
                                ? `${datos.horaInicio} - ${datos.horaFin}`
                                : "Seleccione un horario"}
                    </span>
                    <span className="registrar-examen-horario-flecha" aria-hidden="true" />
                  </button>

                  {horarioAbierto && (
                    <div
                      id="examen-horario-opciones"
                      className="registrar-examen-horario-lista"
                    >
                      {opcionesHorarios.map((horario) => {
                        const seleccionado =
                          datos.horaInicio === horario.horaInicio &&
                          datos.horaFin === horario.horaFin;

                        return (
                          <button
                            key={`${horario.horaInicio}-${horario.horaFin}`}
                            type="button"
                            className={`registrar-examen-horario-opcion ${
                              seleccionado ? "seleccionado" : ""
                            }`}
                            aria-pressed={seleccionado}
                            onClick={() => seleccionarHorario(horario)}
                          >
                            {horario.horaInicio} - {horario.horaFin}
                            {horario.esOriginal ? " (horario actual)" : ""}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </Campo>

              <div className="registrar-examen-campo registrar-examen-campo-ancho">
                <label htmlFor="examen-descripcion">Descripción</label>

                <textarea
                  id="examen-descripcion"
                  className="registrar-examen-control registrar-examen-textarea"
                  value={datos.descripcion}
                  onChange={(e) =>
                    actualizarCampo("descripcion", e.target.value)
                  }
                  placeholder="Ingrese una breve descripción del examen..."
                  maxLength={500}
                  disabled={guardando}
                />
              </div>
            </div>

            {errorAsignaturas && (
              <p className="registrar-examen-aviso">{errorAsignaturas}</p>
            )}

            <div className="registrar-examen-auxiliares">
                <h2 className="registrar-examen-seccion">
                  Personal de ingreso
                  <span className="registrar-examen-asterisco"> *</span>
                </h2>
              <p className="registrar-examen-auxiliares-descripcion">
                Lista de estudiantes que apoyarán el control de ingreso.
              </p>

              {auxiliares.length === 0 ? (
                <p className="registrar-examen-auxiliares-vacio">
                  No hay personal de ingreso asignado.
                </p>
              ) : (
                <ul className="registrar-examen-auxiliares-lista">
                  {auxiliares.map((auxiliar) => (
                    <li
                      key={auxiliar.idUsuario}
                      className="registrar-examen-auxiliar-item"
                    >
                      <label className="registrar-examen-auxiliar-seleccion">
                        <input
                          type="checkbox"
                          checked={seleccionados.has(auxiliar.idUsuario)}
                          onChange={() => toggleSeleccionado(auxiliar.idUsuario)}
                          disabled={guardando}
                        />
                      </label>
                      <FotoEstudiante
                        idUsuario={auxiliar.idUsuario}
                        tieneFoto={auxiliar.tieneFoto}
                        className="registrar-examen-auxiliar-foto"
                      />
                      <div className="registrar-examen-auxiliar-datos">
                        <span className="registrar-examen-auxiliar-nombre">
                          {auxiliar.nombreCompleto}
                        </span>
                        <span className="registrar-examen-auxiliar-codigo">
                          {auxiliar.codigoSis}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {errores.auxiliares && (
                <p className="registrar-examen-error-campo" role="alert">
                  {errores.auxiliares}
                </p>
              )}

              <div className="registrar-examen-auxiliares-acciones">
                <button
                  type="button"
                  className="registrar-examen-auxiliar-boton"
                  onClick={abrirModalAñadir}
                  disabled={guardando}
                >
                  Añadir
                </button>
                <button
                  type="button"
                  className="registrar-examen-auxiliar-boton registrar-examen-auxiliar-boton-eliminar"
                  onClick={eliminarSeleccionados}
                  disabled={guardando || seleccionados.size === 0}
                >
                  Eliminar
                </button>
              </div>
            </div>

            <div className="registrar-examen-pie">
              <span className="registrar-examen-obligatorios">
                Los campos marcados con{" "}
                <span className="registrar-examen-asterisco">*</span> son
                obligatorios.
              </span>

              <div className="registrar-examen-acciones">
                <button
                  type="button"
                  className="registrar-examen-cancelar"
                  onClick={() => navigate("/examenes")}
                  disabled={guardando}
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  className="registrar-examen-guardar"
                  disabled={
                    guardando ||
                    (modoEdicion && (datosOriginales === null || !hayCambios))
                  }
                >
                  {guardando ? "Guardando..." : "Guardar examen"}
                </button>
              </div>
            </div>
          </form>
        )}
      </section>

      {modalAñadirAbierto && (
        <div
          className="registrar-examen-modal-fondo"
          role="dialog"
          aria-modal="true"
        >
          <div className="registrar-examen-modal">
            <h3 className="registrar-examen-modal-titulo">
              Añadir auxiliar
            </h3>

            <div className="registrar-examen-modal-buscar-por">
              <span className="registrar-examen-modal-etiqueta">
                Buscar por:
              </span>
              <select
                className="registrar-examen-modal-select"
                value={tipoBusqueda}
                onChange={(e) => {
                  setTipoBusqueda(e.target.value);
                  setTerminoBusqueda("");
                  setResultadosBusqueda([]);
                  setBusquedaRealizada(false);
                  setEstudianteSeleccionado(null);
                }}
              >
                <option value="Nombre">Nombre</option>
                <option value="Codigo">Código universitario</option>
              </select>
            </div>

            <div className="registrar-examen-modal-campo">
              <input
                type="text"
                className="registrar-examen-modal-input"
                value={terminoBusqueda}
                maxLength={tipoBusqueda === "Nombre" ? 40 : 12}
                onChange={(e) => {
                  const valor = e.target.value;
                  if (tipoBusqueda === "Nombre") {
                    setTerminoBusqueda(
                      valor
                        .replace(/[^A-Za-zÁÉÍÓÚáéíóúÜüÑñ\s]/g, "")
                        .slice(0, 40),
                    );
                  } else {
                    setTerminoBusqueda(
                      valor.replace(/\D/g, "").slice(0, 12),
                    );
                  }
                }}
                placeholder={
                  tipoBusqueda === "Nombre"
                    ? "Ingrese el nombre del estudiante"
                    : "Ingrese el código universitario"
                }
                disabled={buscando}
              />
            </div>

            <div className="registrar-examen-modal-acciones-busqueda">
              <button
                type="button"
                className="registrar-examen-modal-boton"
                onClick={realizarBusqueda}
                disabled={buscando || !terminoBusqueda.trim()}
              >
                {buscando ? "Buscando..." : "Buscar"}
              </button>
            </div>

            {busquedaRealizada && resultadosBusqueda.length > 0 && (
              <ul className="registrar-examen-modal-resultados">
                {resultadosBusqueda.map((estudiante) => (
                  <li key={estudiante.idUsuario}>
                    <button
                      type="button"
                      className={
                        estudianteSeleccionado?.idUsuario ===
                        estudiante.idUsuario
                          ? "resultado-seleccionado"
                          : ""
                      }
                      onClick={() => seleccionarEstudiante(estudiante)}
                    >
                      <FotoEstudiante
                        idUsuario={estudiante.idUsuario}
                        tieneFoto={estudiante.tieneFoto}
                        className="registrar-examen-resultado-foto"
                      />
                      <span>{estudiante.nombreCompleto}</span>
                      <span>{estudiante.codigoSis}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {estudianteSeleccionado && (
              <div className="registrar-examen-modal-info">
                <FotoEstudiante
                  idUsuario={estudianteSeleccionado.idUsuario}
                  tieneFoto={estudianteSeleccionado.tieneFoto}
                  className="registrar-examen-info-foto"
                />
                <div>
                  <p>{estudianteSeleccionado.nombreCompleto}</p>
                  <p>{estudianteSeleccionado.codigoSis}</p>
                </div>
                <div className="registrar-examen-modal-acciones">
                  <button
                    type="button"
                    className="registrar-examen-modal-boton registrar-examen-modal-boton-secundario"
                    onClick={solicitarCancelarAñadir}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="registrar-examen-modal-boton"
                    onClick={confirmarAñadir}
                  >
                    Registrar
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              className="registrar-examen-modal-boton registrar-examen-modal-cerrar"
              onClick={cerrarModalAñadir}
            >
              Cerrar
            </button>
          </div>
        </div>
      )}

      {modalNoEncontrado && (
        <div
          className="registrar-examen-modal-fondo"
          role="dialog"
          aria-modal="true"
        >
          <div className="registrar-examen-modal">
            <h3>Estudiante no encontrado</h3>
            <p>
              No se encontró un estudiante con ese nombre o código
              universitario.
            </p>
            <button
              type="button"
              className="registrar-examen-modal-boton"
              onClick={() => setModalNoEncontrado(false)}
            >
              Aceptar
            </button>
          </div>
        </div>
      )}

      {modalConfirmarCancelar && (
        <div
          className="registrar-examen-modal-fondo"
          role="dialog"
          aria-modal="true"
        >
          <div className="registrar-examen-modal">
            <h3>¿Cancelar registro?</h3>
            <p>Se descartará el estudiante seleccionado.</p>
            <div className="registrar-examen-modal-acciones">
              <button
                type="button"
                className="registrar-examen-modal-boton registrar-examen-modal-boton-secundario"
                onClick={() => setModalConfirmarCancelar(false)}
              >
                No
              </button>
              <button
                type="button"
                className="registrar-examen-modal-boton"
                onClick={confirmarCancelarAñadir}
              >
                Sí, cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      <ModalError
        abierto={Boolean(errorModal)}
        titulo={errorModal?.titulo}
        mensaje={errorModal?.mensaje}
        onCerrar={() => setErrorModal(null)}
      />

      <ModalExito
        abierto={mostrarExito}
        titulo={modoEdicion ? "Examen actualizado" : "Examen registrado"}
        mensaje={
          modoEdicion
            ? "El examen se actualizó correctamente."
            : "El examen se registró correctamente."
        }
        onCerrar={() => navigate("/examenes")}
      />
    </div>
  );
}

export default RegistrarExamen;
