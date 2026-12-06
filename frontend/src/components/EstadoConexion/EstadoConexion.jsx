import { useEffect, useState } from 'react'
import { FiRefreshCw, FiTrash2 } from 'react-icons/fi'
import api from '../../services/api.js'
import { descartarOperacion, obtenerEstadoCola, reintentarOperacion } from '../../offline/outbox.js'
import './EstadoConexion.css'

export default function EstadoConexion() {
  const [enLinea, setEnLinea] = useState(() => navigator.onLine)
  const [cola, setCola] = useState({ pendientes: 0, revision: 0, rechazadas: 0, operaciones: [] })
  const [mostrarCola, setMostrarCola] = useState(false)

  useEffect(() => {
    let activo = true
    const actualizarCola = () => {
      void obtenerEstadoCola().then((estado) => {
        if (activo) setCola(estado)
      })
    }
    const actualizarConexion = () => setEnLinea(navigator.onLine)
    const temporizador = setTimeout(actualizarCola, 0)

    window.addEventListener('online', actualizarConexion)
    window.addEventListener('offline', actualizarConexion)
    window.addEventListener('exampass:outbox-updated', actualizarCola)
    window.addEventListener('exampass:offline-operation-queued', actualizarCola)
    window.addEventListener('exampass:offline-operation-review', actualizarCola)
    window.addEventListener('exampass:offline-sync-complete', actualizarCola)

    return () => {
      activo = false
      clearTimeout(temporizador)
      window.removeEventListener('online', actualizarConexion)
      window.removeEventListener('offline', actualizarConexion)
      window.removeEventListener('exampass:outbox-updated', actualizarCola)
      window.removeEventListener('exampass:offline-operation-queued', actualizarCola)
      window.removeEventListener('exampass:offline-operation-review', actualizarCola)
      window.removeEventListener('exampass:offline-sync-complete', actualizarCola)
    }
  }, [])

  const totalCola = cola.pendientes + cola.revision + cola.rechazadas
  const primeraOperacion = cola.operaciones[0]
  if (totalCola === 0) return null

  return (
    <aside className="estado-conexion-offline" aria-label="Cambios pendientes">
      <button
        type="button"
        className="estado-conexion-ver-cola"
        onClick={() => setMostrarCola((abierta) => !abierta)}
        aria-expanded={mostrarCola}
      >
        Cambios pendientes ({totalCola})
      </button>
      {mostrarCola && (
        <div className="estado-conexion-contenido">
          <ul className="estado-conexion-lista">
            {cola.operaciones.map((operacion) => (
              <li key={operacion.id}>
                <div>
                  <strong>
                    {operacion.method} {operacion.url}
                  </strong>
                  <span>{operacion.mensaje || `Estado: ${operacion.estado}`}</span>
                </div>
                <div className="estado-conexion-acciones">
                  {operacion.estado === 'revision' ? (
                    <button
                      type="button"
                      onClick={() => void reintentarOperacion(operacion.id, api)}
                      disabled={!enLinea || primeraOperacion?.id !== operacion.id}
                      title={
                        primeraOperacion?.id === operacion.id
                          ? 'Reintentar cambio'
                          : 'Resuelve primero las operaciones anteriores'
                      }
                    >
                      <FiRefreshCw aria-hidden="true" /> Reintentar
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void descartarOperacion(operacion.id, api)}
                    disabled={operacion.estado === 'sincronizando'}
                    title="Descartar cambio"
                  >
                    <FiTrash2 aria-hidden="true" /> Descartar
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {cola.revision > 0 && (
            <small>
              Reintentar un cambio con resultado incierto puede duplicarlo si el servidor ya lo
              procesó.
            </small>
          )}
          {(cola.revision > 0 || cola.rechazadas > 0) && cola.pendientes > 0 && (
            <small>
              La sincronización conserva el orden. Las operaciones pendientes esperan a que
              resuelvas la primera operación con problemas.
            </small>
          )}
        </div>
      )}
    </aside>
  )
}
