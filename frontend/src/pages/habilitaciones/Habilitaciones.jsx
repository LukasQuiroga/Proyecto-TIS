import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { obtenerExamenes } from '../../services/examenService'
import {
  FiAlertCircle,
  FiCheckCircle,
  FiClipboard,
  FiEdit2,
  FiRefreshCw,
  FiSearch,
  FiX
} from 'react-icons/fi'
import {
  actualizarHabilitacion,
  consultarHabilitacion,
  consultarHistorialHabilitacion,
  listarHabilitaciones,
  listarHabilitacionesPaginadas,
  listarMotivos,
  mensajeErrorHabilitacion
} from '../../services/habilitacionService'
import './Habilitaciones.css'
import HabilitacionesMasivas from './HabilitacionesExtras'

const POR_PAGINA = 30
const fecha = (valor) => (valor ? new Date(valor).toLocaleString('es-BO') : 'Sin modificaciones')

function ModalHabilitacion({
  estudiante,
  modo,
  motivosDisponibles,
  onCerrar,
  onGuardar,
  guardando
}) {
  const [estado, setEstado] = useState(estudiante.estado)
  const [titulo, setTitulo] = useState(estudiante.tituloMotivo || '')
  const [motivo, setMotivo] = useState(estudiante.motivo || '')
  const [tipoMotivo, setTipoMotivo] = useState('PERSONALIZADO')
  const [idMotivo, setIdMotivo] = useState('')
  const [error, setError] = useState('')
  const editable = modo === 'editar'
  const hayCambiosSinGuardar =
    editable &&
    (estado !== estudiante.estado ||
      titulo !== (estudiante.tituloMotivo || '') ||
      motivo !== (estudiante.motivo || '') ||
      tipoMotivo !== 'PERSONALIZADO' ||
      idMotivo !== '')

  const solicitarCierre = useCallback(() => {
    if (guardando) return
    if (
      hayCambiosSinGuardar &&
      !window.confirm('Tienes cambios sin guardar. ¿Deseas descartarlos?')
    ) {
      return
    }
    onCerrar()
  }, [guardando, hayCambiosSinGuardar, onCerrar])

  useEffect(() => {
    const cerrarConEscape = (e) => {
      if (e.key === 'Escape') solicitarCierre()
    }
    document.addEventListener('keydown', cerrarConEscape)
    return () => document.removeEventListener('keydown', cerrarConEscape)
  }, [solicitarCierre])

  const guardar = async (event) => {
    event.preventDefault()

    if (estado === 'INHABILITADO') {
      if (tipoMotivo === 'PREDEFINIDO' && !idMotivo) {
        setError('Selecciona un motivo predefinido.')
        return
      }

      if (tipoMotivo === 'PERSONALIZADO' && (!titulo.trim() || !motivo.trim())) {
        setError('Debes escribir el título y el motivo de inhabilitación.')
        return
      }
    }

    if (estado === 'INHABILITADO' && tipoMotivo === 'PERSONALIZADO') {
      if (titulo.trim().length >= 30) {
        setError('El título de la inhabilitación debe contener menos de 30 caracteres.')
        return
      }
      if (motivo.trim().length >= 50) {
        setError('El motivo de inhabilitación debe contener menos de 50 caracteres.')
        return
      }
    }

    setError('')

    try {
      await onGuardar({
        idEstudiante: estudiante.idEstudiante,
        estado,
        idMotivo:
          estado === 'INHABILITADO' && tipoMotivo === 'PREDEFINIDO' ? Number(idMotivo) : null,
        titulo: estado === 'INHABILITADO' && tipoMotivo === 'PERSONALIZADO' ? titulo.trim() : null,
        motivo: estado === 'INHABILITADO' && tipoMotivo === 'PERSONALIZADO' ? motivo.trim() : null,
        numeroCambios: estudiante.numeroCambios ?? 0
      })
    } catch (err) {
      setError(mensajeErrorHabilitacion(err))
    }
  }

  return (
    <div
      className="hab-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) solicitarCierre()
      }}
    >
      <section
        className="hab-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hab-modal-titulo"
      >
        <header className="hab-modal-header">
          <div>
            <h2 id="hab-modal-titulo">
              {editable ? 'Modificar habilitación' : 'Detalle de habilitación'}
            </h2>
            <p>{estudiante.nombreEstudiante}</p>
          </div>
          <button
            type="button"
            className="hab-icono"
            onClick={solicitarCierre}
            disabled={guardando}
            aria-label="Cerrar"
          >
            <FiX />
          </button>
        </header>

        <form onSubmit={guardar}>
          <div className="hab-modal-body">
            <dl className="hab-detalles">
              <div>
                <dt>Código universitario</dt>
                <dd>{estudiante.codigoUniversitario || '—'}</dd>
              </div>
              <div>
                <dt>Examen</dt>
                <dd>{estudiante.nombreExamen || `#${estudiante.idExamen}`}</dd>
              </div>
              <div>
                <dt>Última modificación</dt>
                <dd>{fecha(estudiante.fechaActualizacion)}</dd>
              </div>
              <div>
                <dt>ID del responsable</dt>
                <dd>{estudiante.idUsuarioResponsable ?? 'Sin modificaciones'}</dd>
              </div>
              <div>
                <dt># Cambios</dt>
                <dd>{estudiante.numeroCambios ?? 0}</dd>
              </div>
            </dl>

            <label className="hab-campo">
              Estado
              <select
                disabled={!editable || guardando}
                value={estado}
                onChange={(e) => {
                  setEstado(e.target.value)
                  setTitulo('')
                  setMotivo('')
                }}
              >
                <option value="HABILITADO">Habilitado</option>
                <option value="INHABILITADO">Inhabilitado</option>
              </select>
            </label>

            {estado === 'INHABILITADO' && (
              <>
                {editable && (
                  <label className="hab-campo">
                    Tipo de motivo
                    <select
                      value={tipoMotivo}
                      disabled={guardando}
                      onChange={(e) => {
                        setTipoMotivo(e.target.value)
                        setIdMotivo('')
                        setError('')
                      }}
                    >
                      <option value="PERSONALIZADO">Motivo personalizado</option>
                      <option value="PREDEFINIDO">Motivo predefinido</option>
                    </select>
                  </label>
                )}

                {editable && tipoMotivo === 'PREDEFINIDO' && (
                  <label className="hab-campo">
                    Seleccionar motivo
                    <select
                      value={idMotivo}
                      disabled={guardando}
                      required
                      onChange={(e) => {
                        const valor = e.target.value
                        setIdMotivo(valor)
                        setError('')

                        const seleccionado = motivosDisponibles.find(
                          (item) => String(item.idMotivo) === valor
                        )

                        if (seleccionado) {
                          setTitulo(seleccionado.titulo)
                          setMotivo(seleccionado.motivo)
                        }
                      }}
                    >
                      <option value="">Selecciona un motivo</option>
                      {motivosDisponibles.map((item) => (
                        <option key={item.idMotivo} value={item.idMotivo}>
                          {item.titulo}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {(!editable || tipoMotivo === 'PERSONALIZADO') && (
                  <>
                    <label className="hab-campo">
                      Título de la inhabilitación
                      <input
                        type="text"
                        value={titulo}
                        onChange={(e) => setTitulo(e.target.value)}
                        placeholder="Escribe el título"
                        maxLength={29}
                        required={editable}
                        readOnly={!editable}
                        disabled={guardando}
                      />
                      <small>{titulo.length}/29 caracteres (máximo 29)</small>
                    </label>
                    <label className="hab-campo">
                      Motivo
                      <textarea
                        value={motivo}
                        onChange={(e) => setMotivo(e.target.value)}
                        placeholder="Escribe el motivo"
                        rows={3}
                        maxLength={49}
                        required={editable}
                        readOnly={!editable}
                        disabled={guardando}
                      />
                      <small>{motivo.length}/49 caracteres (máximo 49)</small>
                    </label>
                  </>
                )}
              </>
            )}

            {error && (
              <p className="hab-error" role="alert">
                <FiAlertCircle /> {error}
              </p>
            )}
          </div>

          <footer className="hab-modal-footer">
            <button
              type="button"
              className="hab-btn hab-btn-sec"
              onClick={solicitarCierre}
              disabled={guardando}
            >
              {editable ? 'Cancelar' : 'Cerrar'}
            </button>
            {editable && (
              <button
                type="submit"
                className="hab-btn hab-btn-pri"
                disabled={
                  guardando ||
                  (estado === estudiante.estado &&
                    (estado === 'HABILITADO' ||
                      (tipoMotivo === 'PERSONALIZADO'
                        ? titulo.trim() === (estudiante.tituloMotivo || '') &&
                          motivo.trim() === (estudiante.motivo || '')
                        : Number(idMotivo) === estudiante.idMotivo &&
                          titulo === (estudiante.tituloMotivo || '') &&
                          motivo === (estudiante.motivo || ''))))
                }
              >
                {guardando ? 'Guardando…' : 'Guardar cambios'}
              </button>
            )}
          </footer>
        </form>
      </section>
    </div>
  )
}

function HistorialEstudiante({ idExamen, estudiante, cerrar }) {
  const dialogo = useRef(null)
  const [historial, setHistorial] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const elemento = dialogo.current
    elemento.showModal()
    let vigente = true
    consultarHistorialHabilitacion(idExamen, estudiante.idEstudiante)
      .then((datos) => {
        if (vigente) setHistorial(datos)
      })
      .catch((err) => {
        if (vigente) setError(mensajeErrorHabilitacion(err))
      })
    return () => {
      vigente = false
      elemento.close()
    }
  }, [idExamen, estudiante.idEstudiante])

  return (
    <dialog ref={dialogo} className="hab-modal" aria-labelledby="hab-historial" onCancel={cerrar}>
      <header className="hab-modal-header">
        <div>
          <h2 id="hab-historial">Historial de habilitaciones</h2>
          <p>{estudiante.nombreEstudiante} · {estudiante.codigoUniversitario}</p>
        </div>
      </header>
      <div className="hab-modal-body" aria-live="polite">
        {error ? (
          <p className="hab-error" role="alert">{error}</p>
        ) : historial === null ? (
          <p>Cargando historial…</p>
        ) : !historial.length ? (
          <p>No existen modificaciones registradas.</p>
        ) : (
          <div className="hab-extra-historial">
            {historial.map((registro) => (
              <article key={registro.idLog}>
                <div className="hab-extra-historial-encabezado">
                  <strong>{registro.nombreResponsable}</strong>
                  <time>
                    {new Date(registro.fecha).toLocaleString("es-BO")}
                  </time>
                </div>
                <p>{registro.descripcion}</p>
              </article>
            ))}
          </div>
        )}
      </div>
      <footer className="hab-modal-footer">
        <button type="button" className="hab-btn hab-btn-sec" onClick={cerrar}>Cerrar</button>
      </footer>
    </dialog>
  )
}

export default function Habilitaciones({ masiva = false }) {
  const [params, setParams] = useSearchParams()
  const codigoInicial = params.get('codigo') || ''
  const [examenes, setExamenes] = useState([])
  const [asignatura, setAsignatura] = useState('')
  const [grupo, setGrupo] = useState('')
  const [idExamen, setIdExamen] = useState('')
  const [datos, setDatos] = useState(null)
  const [cargando, setCargando] = useState(false)
  const [cargandoExamenes, setCargandoExamenes] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState('')
  const [pagina, setPagina] = useState(1)
  const [revision, setRevision] = useState(0)
  const [modal, setModal] = useState(null)
  const [resultadoExitoso, setResultadoExitoso] = useState(null)
  const [motivosDisponibles, setMotivosDisponibles] = useState([])
  const [estudianteHistorial, setEstudianteHistorial] = useState(null)
  const [revisionExamenes, setRevisionExamenes] = useState(0)

  useEffect(() => {
    let vigente = true
    obtenerExamenes()
      .then(({ data }) => {
        if (!vigente) return
        const lista = Array.isArray(data) ? data : []
        setExamenes(lista)
        const inicial = lista.find((e) => e.codigo === codigoInicial)
        if (inicial) {
          setAsignatura(String(inicial.idAsignatura))
          setGrupo(String(inicial.grupo))
          setIdExamen(String(inicial.idExamen))
        }
      })
      .catch((err) => {
        if (vigente) setError(mensajeErrorHabilitacion(err))
      })
      .finally(() => {
        if (vigente) setCargandoExamenes(false)
      })
    return () => {
      vigente = false
    }
  }, [codigoInicial, revisionExamenes])

  const asignaturas = useMemo(
    () => [
      ...new Map(
        examenes
          .filter((e) => e.idAsignatura != null)
          .map((e) => [String(e.idAsignatura), e.nombreAsignatura])
      ).entries()
    ],
    [examenes]
  )
  const grupos = [
    ...new Set(
      examenes
        .filter((e) => String(e.idAsignatura) === asignatura && e.grupo != null)
        .map((e) => String(e.grupo))
    )
  ]
  const disponibles = examenes.filter(
    (e) => String(e.idAsignatura) === asignatura && String(e.grupo) === grupo
  )
  const seleccionado = disponibles.find((e) => String(e.idExamen) === idExamen)

  const reiniciar = () => {
    setDatos(null)
    setCargando(false)
    setEstudianteHistorial(null)
    setBusqueda('')
    setFiltro('')
    setPagina(1)
    setError('')
    setModal(null)
  }
  const cargar = () => setRevision((v) => v + 1)
  useEffect(() => {
    if (!idExamen) return
    let vigente = true
    const timer = setTimeout(async () => {
      setCargando(true)
      setError('')
      try {
        const respuesta = masiva
          ? await listarHabilitaciones(idExamen)
          : await listarHabilitacionesPaginadas(
          idExamen,
          pagina - 1,
          busqueda,
          filtro || 'TODOS'
        )
        if (vigente) setDatos(respuesta)
      } catch (err) {
        if (vigente) {
          setDatos(null)
          setError(mensajeErrorHabilitacion(err))
        }
      } finally {
        if (vigente) setCargando(false)
      }
    }, masiva ? 0 : 250)
    return () => {
      vigente = false
      clearTimeout(timer)
    }
  }, [idExamen, pagina, busqueda, filtro, revision, masiva])

  const cargarMotivos = async () => {
    try {
      const motivos = await listarMotivos()
      setMotivosDisponibles(Array.isArray(motivos) ? motivos : [])
    } catch {
      setMotivosDisponibles([])
    }
  }
  const vista = datos?.estudiantes ?? []
  const totalFiltrados = datos?.totalFiltrados ?? 0
  const paginas = Math.max(1, datos?.totalPaginas ?? 1)
  const paginaActual = (datos?.pagina ?? 0) + 1

  const abrir = async (estudiante, modo) => {
    setError('')
    try {
      const detalle = await consultarHabilitacion(idExamen, estudiante.idEstudiante)

      if (modo === 'editar') {
        await cargarMotivos()
      }

      setModal({ estudiante: detalle, modo })
    } catch (err) {
      setError(mensajeErrorHabilitacion(err))
    }
  }

  const guardar = async (payload) => {
    setGuardando(true)

    try {
      await actualizarHabilitacion(idExamen, payload)

      setModal(null)

      setResultadoExitoso({
        estado: payload.estado,
        nombre: modal.estudiante.nombreEstudiante,
        titulo:
          payload.estado === 'INHABILITADO'
            ? payload.titulo ||
              motivosDisponibles.find((item) => Number(item.idMotivo) === payload.idMotivo)?.titulo
            : null
      })

      cargar()
    } finally {
      setGuardando(false)
    }
  }

  return (
    <main className="hab-pagina">
      <header className="hab-encabezado">
        <div>
          <h1>{masiva ? "Gestión masiva de habilitaciones" : "Habilitaciones de estudiantes"}</h1>
          <p>{masiva ? 'Aplica un mismo cambio a varios estudiantes del examen.' : 'Consulta el historial y modifica la habilitación de cada estudiante.'}</p>
        </div>
      </header>

      <section className="hab-panel hab-seleccion">
        <div className="hab-selectores">
          <label className="hab-campo">
            Asignatura
            <select
              value={asignatura}
              disabled={cargandoExamenes || guardando}
              onChange={(e) => {
                setAsignatura(e.target.value)
                setGrupo('')
                setIdExamen('')
                setParams({})
                reiniciar()
              }}
            >
              <option value="">Seleccionar asignatura</option>
              {asignaturas.map(([id, nombre]) => (
                <option key={id} value={id}>
                  {nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="hab-campo">
            Grupo
            <select
              value={grupo}
              disabled={!asignatura || guardando}
              onChange={(e) => {
                setGrupo(e.target.value)
                setIdExamen('')
                reiniciar()
              }}
            >
              <option value="">Seleccionar grupo</option>
              {grupos.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>
          <label className="hab-campo">
            Examen
            <select
              value={idExamen}
              disabled={!grupo || !disponibles.length || guardando}
              onChange={(e) => {
                setIdExamen(e.target.value)
                reiniciar()
              }}
            >
              <option value="">Seleccionar examen</option>
              {disponibles.map((e) => (
                <option key={e.idExamen} value={e.idExamen}>
                  {e.nombreExamen} — {e.fechaExamen}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="hab-ayuda">
          {cargandoExamenes
            ? 'Cargando exámenes…'
            : grupo
              ? `${disponibles.length} exámenes encontrados`
              : 'Selecciona una asignatura y un grupo.'}
        </p>
        <div className="hab-selector-acciones">
          <button
            className="hab-btn hab-btn-sec"
            type="button"
            disabled={cargando || cargandoExamenes || guardando}
            onClick={() => {
              if (idExamen) {
                cargar()
              } else {
                setCargandoExamenes(true)
                setRevisionExamenes((v) => v + 1)
              }
            }}
          >
            <FiRefreshCw /> Actualizar
          </button>
          <button
            className="hab-btn hab-btn-sec"
            type="button"
            disabled={guardando}
            onClick={() => {
              setAsignatura('')
              setGrupo('')
              setIdExamen('')
              setParams({})
              reiniciar()
            }}
          >
            Limpiar filtros
          </button>
        </div>
        {seleccionado && (
          <p className="hab-ayuda">
            {seleccionado.nombreAsignatura} · Grupo {seleccionado.grupo} ·{' '}
            {seleccionado.nombreExamen} · {seleccionado.fechaExamen}
          </p>
        )}
      </section>

      {error && (
        <p className="hab-error" role="alert">
          <FiAlertCircle /> {error}
        </p>
      )}

      {idExamen && !masiva && (
        <section className="hab-panel">
          <div className="hab-resumen">
            <div>
              <strong>{datos?.totalEstudiantes ?? 0}</strong>
              <span>Estudiantes</span>
            </div>
            <div>
              <strong>{datos?.habilitados ?? 0}</strong>
              <span>Habilitados</span>
            </div>
            <div>
              <strong>{datos?.inhabilitados ?? 0}</strong>
              <span>Inhabilitados</span>
            </div>
          </div>

          <div className="hab-filtros">
            <label className="hab-buscador">
              <FiSearch />
              <input
                type="search"
                placeholder="Buscar por nombre, CodSiS o CI..."
                aria-label="Buscar estudiante"
                maxLength={70}
                value={busqueda}
                onChange={(e) => {
                  setCargando(true)
                  setBusqueda(
                    e.target.value.replace(/[^a-zA-ZáéíóúÁÉÍÓÚüÜñÑ0-9 ]/g, '').slice(0, 70)
                  )
                  setPagina(1)
                }}
              />
            </label>
            <small>{busqueda.length}/70</small>
            <select
              aria-label="Filtrar estado"
              value={filtro}
              onChange={(e) => {
                setCargando(true)
                setFiltro(e.target.value)
                setPagina(1)
              }}
            >
              <option value="">Todos los estados</option>
              <option value="HABILITADO">Habilitados</option>
              <option value="INHABILITADO">Inhabilitados</option>
            </select>
          </div>

          <div className="hab-tabla-scroll">
            <table className="hab-tabla">
              <thead>
                <tr>
                  <th>Estudiante</th>
                  <th>Código</th>
                  <th>Estado</th>
                  <th>Motivo</th>
                  <th># Cambios</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {cargando ? (
                  <tr>
                    <td colSpan="6" className="hab-vacio">
                      Cargando estudiantes…
                    </td>
                  </tr>
                ) : vista.length ? (
                  vista.map((e) => (
                    <tr key={e.idEstudiante}>
                      <td>{e.nombreEstudiante}</td>
                      <td>{e.codigoUniversitario || '—'}</td>
                      <td>
                        <span
                          className={`hab-estado ${
                            e.estado === 'HABILITADO' ? 'hab-habilitado' : 'hab-inhabilitado'
                          }`}
                        >
                          {e.estado === 'HABILITADO' ? 'Habilitado' : 'Inhabilitado'}
                        </span>
                      </td>
                      <td>{e.tituloMotivo || '—'}</td>
                      <td>{e.numeroCambios ?? 0}</td>
                      <td>
                        <div className="hab-acciones">
                          <button
                            className="hab-ver-historial"
                            type="button"
                            aria-label={`Ver historial de ${e.nombreEstudiante}`}
                            onClick={() => setEstudianteHistorial(e)}
                          >
                            Historial
                          </button>
                          <button
                            type="button"
                            title="Modificar habilitación"
                            aria-label={`Editar ${e.nombreEstudiante}`}
                            onClick={() => abrir(e, 'editar')}
                          >
                            <FiEdit2 />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="6" className="hab-vacio">
                      No se encontraron estudiantes con estos filtros.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <footer className="hab-paginacion">
            <span>
              Mostrando {totalFiltrados ? (paginaActual - 1) * POR_PAGINA + 1 : 0}
              {'–'}
              {Math.min(paginaActual * POR_PAGINA, totalFiltrados)}
              {' de '}
              {totalFiltrados}
            </span>
            <div>
              <button
                type="button"
                disabled={cargando || paginaActual <= 1}
                onClick={() => setPagina(1)}
              >
                Primera
              </button>
              <button
                type="button"
                disabled={cargando || paginaActual <= 1}
                onClick={() => setPagina(paginaActual - 1)}
              >
                Anterior
              </button>
              <span>
                {paginaActual} / {paginas} · 30 por página
              </span>
              <button
                type="button"
                disabled={cargando || paginaActual >= paginas}
                onClick={() => setPagina(paginaActual + 1)}
              >
                Siguiente
              </button>
              <button
                type="button"
                disabled={cargando || paginaActual >= paginas}
                onClick={() => setPagina(paginas)}
              >
                Última
              </button>
            </div>
          </footer>
        </section>
      )}

      {estudianteHistorial && (
        <HistorialEstudiante
          estudiante={estudianteHistorial}
          idExamen={idExamen}
          cerrar={() => setEstudianteHistorial(null)}
        />
      )}

      {masiva && idExamen && cargando && <p role="status">Cargando estudiantes…</p>}
      {masiva && idExamen && datos && (
        <HabilitacionesMasivas
          key={idExamen}
          idExamen={idExamen}
          estudiantes={datos}
          onActualizar={cargar}
          onGuardando={setGuardando}
        />
      )}

      {!idExamen && (
        <div className="hab-inicial">
          <FiClipboard />
          <p>Selecciona un examen para consultar las habilitaciones de sus estudiantes.</p>
        </div>
      )}

      {modal && (
        <ModalHabilitacion
          key={`${modal.estudiante.idEstudiante}-${modal.modo}`}
          estudiante={modal.estudiante}
          modo={modal.modo}
          motivosDisponibles={motivosDisponibles}
          guardando={guardando}
          onCerrar={() => setModal(null)}
          onGuardar={guardar}
        />
      )}

      {resultadoExitoso && (
        <div className="hab-overlay">
          <section
            className="hab-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="hab-exito-titulo"
          >
            <header className="hab-modal-header">
              <h2 id="hab-exito-titulo">
                <FiCheckCircle /> Operación exitosa
              </h2>
            </header>

            <div className="hab-modal-body">
              <p>
                La habilitación de <strong>{resultadoExitoso.nombre}</strong> se actualizó
                correctamente.
              </p>

              <p>
                <strong>Estado:</strong>{' '}
                {resultadoExitoso.estado === 'HABILITADO' ? 'Habilitado' : 'Inhabilitado'}
              </p>

              {resultadoExitoso.titulo && (
                <p>
                  <strong>Motivo:</strong> {resultadoExitoso.titulo}
                </p>
              )}

              <p>El cambio quedó registrado en el historial.</p>
            </div>

            <footer className="hab-modal-footer">
              <button
                type="button"
                className="hab-btn hab-btn-pri"
                onClick={() => setResultadoExitoso(null)}
              >
                Aceptar
              </button>
            </footer>
          </section>
        </div>
      )}
    </main>
  )
}
