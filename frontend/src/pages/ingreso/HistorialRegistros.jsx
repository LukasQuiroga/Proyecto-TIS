import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { FiAlertTriangle, FiCheckCircle, FiFilter, FiUserX, FiCalendar } from 'react-icons/fi'
import { useAuth } from '../../context/useAuth'
import api from '../../services/api'
import { obtenerIngresoRegistrado } from '../../services/validacionHabilitacionService'
import useHistorialEnVivo from './useHistorialEnVivo'
import DetalleHistorial from './DetalleHistorial'
import { fechaHistorial } from './fechaHistorial'
import './HistorialRegistros.css'

const etiquetaTipo = (tipo) => tipo === 'Licencia' ? 'Justificado' : tipo

const metodos = {
  QR: 'Código QR',
  CODIGO: 'Código universitario',
  DOCUMENTO: 'Carnet de identidad'
}

export default function HistorialRegistros() {
  const { usuario, token } = useAuth()
  const { state } = useLocation()
  const [opciones, setOpciones] = useState([])
  const [filtros, setFiltros] = useState(null)
  const [examen, setExamen] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [pagina, setPagina] = useState(1)
  const [detalle, setDetalle] = useState(null)
  const [errorInicio, setErrorInicio] = useState('')
  const [intento, setIntento] = useState(0)
  const docente = usuario?.nombreRol === 'DOCENTE'
  const { datos, aviso, actualizar } = useHistorialEnVivo(filtros, pagina, token, docente)
  const verIncidentes = docente || usuario?.nombreRol === 'ADMINISTRADOR'
  const tipos = verIncidentes ? ['Todos', 'Asistencia', 'Incidente'] : ['Asistencia']
  if (docente) tipos.push('Faltante', 'Licencia')
  const accesoIncidencias = docente && usuario?.permisos?.includes('CONTROL_INGRESO')
  const idIngreso = state?.idIngreso
  const examenEnlace = state?.idExamen
  const avisoIncidente = state?.avisoIncidente

  useEffect(() => {
    const control = new AbortController()
    let vigente = true
    async function iniciar() {
      try {
        const { data } = await api.get('/ingresos/historial/examenes', {
          signal: control.signal,
          cacheEnSegundoPlano: true
        })
        let id = examenEnlace
        if (idIngreso && !id) id = (await obtenerIngresoRegistrado(idIngreso)).idExamen
        if (!vigente) return
        const sugerido = id || (docente && data.find((e) => e.sugerido)?.id) || ''
        setExamen(String(sugerido))
        setOpciones(data)
        setBusqueda('')
        setFiltros({ idExamen: sugerido || undefined, q: '', tipo: avisoIncidente ? 'Incidente' : 'Todos' })
        setPagina(1)
        setDetalle(idIngreso ? { tipo: 'Asistencia', id: idIngreso } : null)
        setErrorInicio('')
      } catch {
        if (vigente) setErrorInicio('No se pudo abrir el historial. Comprueba la conexión.')
      }
    }
    void iniciar()
    return () => {
      vigente = false
      control.abort()
    }
  }, [docente, idIngreso, examenEnlace, intento, avisoIncidente])

  function aplicar(tipo) {
    setPagina(1)
    setFiltros({ idExamen: examen || undefined, q: busqueda.trim(), tipo })
  }

  return (
    <main className="historial-registros">
      <h1>Historial de Asistencia</h1>
      <section className="hr-tarjetas" aria-label="Resumen del examen">
        <article>
          <FiCheckCircle />
          <div>
            Asistencias<strong>{datos?.asistencias ?? '—'}</strong>
          </div>
        </article>
        {verIncidentes && (
          <article>
            <FiAlertTriangle />
            <div>
              Incidentes<strong>{datos?.incidentes ?? '—'}</strong>
            </div>
          </article>
        )}
        {docente && (
          <>
            <article className="hr-faltantes">
              <FiUserX />
              <div>Faltantes<strong>{datos?.faltantes ?? '—'}</strong></div>
            </article>
            <article className="hr-licencias">
              <FiCalendar />
              <div>Justificados<strong>{datos?.licencias ?? '—'}</strong></div>
            </article>
          </>
        )}
      </section>
      <form
        className="hr-filtros"
        onSubmit={(e) => {
          e.preventDefault()
          aplicar(filtros?.tipo || 'Todos')
        }}
      >
        <fieldset>
          <legend>Tipo de registro</legend>
          <div className="hr-segmentos">
            {tipos.map((t) => (
              <button
                type="button"
                key={t}
                disabled={!filtros}
                aria-pressed={filtros?.tipo === t || !verIncidentes}
                onClick={() => aplicar(t)}
              >
                {etiquetaTipo(t)}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          Estudiante
          <input
            type="search"
            maxLength={160}
            placeholder="Buscar por código o nombre"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </label>
        <label>
          Examen
          <select
            value={examen}
            disabled={!filtros}
            onChange={(e) => {
              const id = e.target.value
              setExamen(id)
              setPagina(1)
              setFiltros((f) => ({ ...f, idExamen: id || undefined }))
            }}
          >
            <option value="">Todos los exámenes</option>
            {opciones.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nombre}
                {e.codigo ? ' · ' + e.codigo : ''}
              </option>
            ))}
          </select>
        </label>
        <button className="hr-primario" disabled={!filtros}>
          <FiFilter /> Filtrar
        </button>
      </form>
      {errorInicio && (
        <p role="alert">
          {errorInicio} <button onClick={() => setIntento((n) => n + 1)}>Reintentar</button>
        </p>
      )}
      {aviso && <p role="status">{aviso}</p>}
      <section className="hr-lista" aria-label="Registros">
        <div className="hr-scroll">
          <table className="tabla-fichas">
            <thead>
              <tr>
                {[
                  'Fecha y hora',
                  'Estudiante',
                  'Examen',
                  'Tipo de registro',
                  'Detalle',
                  'Acción'
                ].map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {datos?.registros.map((r) => {
                const asistencia = r.tipo === 'Asistencia'
                const duplicadoResuelto = r.detalle === 'Ingreso duplicado' && r.estado === 'RESUELTA'
                const resolver =
                  accesoIncidencias &&
                  r.tipo === 'Incidente' &&
                  r.estado === 'PENDIENTE' &&
                  r.detalle === 'Ingreso duplicado'
                return (
                  <tr key={[r.tipo, r.idExamen, r.id].join('-')}>
                    <td data-campo="Fecha y hora">{fechaHistorial(r.fecha)}</td>
                    <td data-campo="Estudiante">
                      {r.estudiante}
                      <small>{r.codigo}</small>
                    </td>
                    <td data-campo="Examen">{r.examen}</td>
                    <td data-campo="Tipo de registro">
                      <span className={'hr-' + r.tipo.toLowerCase()}>
                        {etiquetaTipo(r.tipo)}
                      </span>
                    </td>
                    <td data-campo="Detalle">
                      {asistencia
                        ? metodos[r.detalle] || r.detalle || 'Ingreso registrado'
                        : r.detalle}
                      {!duplicadoResuelto && r.estado && !['REGISTRADO', 'PENDIENTE'].includes(r.estado) && (
                        <small>{r.estado}</small>
                      )}
                    </td>
                    <td className="ficha-acciones">
                      <button className="hr-accion" onClick={() => setDetalle(r)}>
                        {resolver ? 'Resolver' : 'Ver'}
                      </button>
                    </td>
                  </tr>
                )
              })}
              {!datos?.registros?.length && (
                <tr>
                  <td colSpan={6}>
                    {datos
                      ? 'Sin registros para estos filtros.'
                      : aviso || errorInicio
                        ? 'Sin datos disponibles.'
                        : 'Cargando registros…'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {datos && (
          <footer>
            <span>
              {datos.total} {datos.total === 1 ? 'registro' : 'registros'}
            </span>
            <div>
              <button disabled={datos.pagina <= 1} onClick={() => setPagina(datos.pagina - 1)}>
                Anterior
              </button>
              <span>
                {datos.pagina} / {datos.paginas}
              </span>
              <button
                disabled={datos.pagina >= datos.paginas}
                onClick={() => setPagina(datos.pagina + 1)}
              >
                Siguiente
              </button>
            </div>
          </footer>
        )}
      </section>
      {detalle && (
        <DetalleHistorial
          key={detalle.tipo + detalle.id}
          fila={detalle}
          accesoIncidencias={accesoIncidencias}
          cerrar={() => setDetalle(null)}
          actualizado={actualizar}
        />
      )}
    </main>
  )
}
