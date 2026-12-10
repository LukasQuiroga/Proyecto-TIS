import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { FiAlertTriangle, FiCheckCircle, FiCopy, FiFilter } from 'react-icons/fi'
import { useAuth } from '../../context/useAuth'
import api from '../../services/api'
import { obtenerIngresoRegistrado } from '../../services/validacionHabilitacionService'
import useHistorialEnVivo from './useHistorialEnVivo'
import DetalleHistorial from './DetalleHistorial'
import { fechaHistorial } from './fechaHistorial'
import './HistorialRegistros.css'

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
  const { datos, aviso, actualizar } = useHistorialEnVivo(filtros, pagina, token)
  const docente = usuario?.nombreRol === 'DOCENTE'
  const verIncidentes = docente || usuario?.nombreRol === 'ADMINISTRADOR'
  const accesoIncidencias = docente && usuario?.permisos?.includes('CONTROL_INGRESO')
  const idIngreso = state?.idIngreso
  const examenEnlace = state?.idExamen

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
        setFiltros({ idExamen: sugerido || undefined, q: '', tipo: 'Todos', duplicados: false })
        setPagina(1)
        if (idIngreso) setDetalle({ tipo: 'Asistencia', id: idIngreso })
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
  }, [docente, idIngreso, examenEnlace, intento])

  function aplicar(tipo, duplicados = false) {
    setPagina(1)
    setFiltros({ idExamen: examen || undefined, q: busqueda.trim(), tipo, duplicados })
  }

  return (
    <main className="historial-registros">
      <h1>Historial de Registros</h1>
      <section className="hr-tarjetas" aria-label="Resumen del examen">
        <article>
          <FiCheckCircle />
          <div>
            Asistencias<strong>{datos?.asistencias ?? '—'}</strong>
          </div>
        </article>
        {verIncidentes && (
          <>
            <article>
              <FiAlertTriangle />
              <div>
                Incidentes<strong>{datos?.incidentes ?? '—'}</strong>
              </div>
            </article>
            <article>
              <FiCopy />
              <div>
                Ingresos duplicados<strong>{datos?.duplicados ?? '—'}</strong>
              </div>
              <button
                className="hr-enlace"
                disabled={!filtros}
                onClick={() => aplicar('Incidente', true)}
              >
                Ver duplicados →
              </button>
            </article>
          </>
        )}
      </section>
      <form
        className="hr-filtros"
        onSubmit={(e) => {
          e.preventDefault()
          aplicar(filtros?.tipo || 'Todos', filtros?.duplicados)
        }}
      >
        <fieldset>
          <legend>Tipo de registro</legend>
          <div className="hr-segmentos">
            {(verIncidentes ? ['Todos', 'Asistencia', 'Incidente'] : ['Asistencia']).map((t) => (
              <button
                type="button"
                key={t}
                disabled={!filtros}
                aria-pressed={filtros?.tipo === t || !verIncidentes}
                onClick={() => aplicar(t)}
              >
                {t}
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
      {filtros?.duplicados && (
        <button className="hr-enlace" onClick={() => aplicar('Incidente')}>
          Quitar filtro de ingresos duplicados ×
        </button>
      )}
      {errorInicio && (
        <p role="alert">
          {errorInicio} <button onClick={() => setIntento((n) => n + 1)}>Reintentar</button>
        </p>
      )}
      {aviso && <p role="status">{aviso}</p>}
      <section className="hr-lista" aria-label="Registros">
        <div className="hr-scroll">
          <table>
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
                const resolver =
                  accesoIncidencias &&
                  !asistencia &&
                  r.estado === 'PENDIENTE' &&
                  r.detalle === 'Ingreso duplicado'
                return (
                  <tr key={r.tipo + r.id}>
                    <td>{fechaHistorial(r.fecha)}</td>
                    <td>
                      {r.estudiante}
                      <small>{r.codigo}</small>
                    </td>
                    <td>{r.examen}</td>
                    <td>
                      <span className={asistencia ? 'hr-asistencia' : 'hr-incidente'}>
                        {r.tipo}
                      </span>
                    </td>
                    <td>
                      {asistencia
                        ? metodos[r.detalle] || r.detalle || 'Ingreso registrado'
                        : r.detalle}
                      {r.estado && !['REGISTRADO', 'PENDIENTE'].includes(r.estado) && (
                        <small>{r.estado}</small>
                      )}
                    </td>
                    <td>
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
