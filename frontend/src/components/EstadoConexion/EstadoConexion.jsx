import { useEffect, useState } from 'react'
import { FiRefreshCw, FiTrash2 } from 'react-icons/fi'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../../context/useAuth'
import { leerEstadoPreparacionIngreso, prepararDatosOfflineUsuario } from '../../offline/prepararDatosIngreso.js'
import api from '../../services/api.js'
import { descartarOperacion, obtenerEstadoCola, reintentarOperacion } from '../../offline/outbox.js'
import './EstadoConexion.css'

export default function EstadoConexion() {
  const { usuario } = useAuth()
  const { pathname } = useLocation()
  const ingreso = pathname.startsWith('/ingreso/identificar-')
  const [avance, setAvance] = useState(() => {
    const guardado = leerEstadoPreparacionIngreso()
    return guardado?.fase === 'control-ingreso' && guardado.estado === 'preparando' && !navigator.onLine
      ? { ...guardado, estado: 'parcial', fallosIngreso: 1 } : guardado
  })
  const actual = avance?.idUsuario === String(usuario?.idUsuario) ? avance : null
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
    const actualizarConexion = () => {
      setEnLinea(navigator.onLine)
      if (!navigator.onLine) setAvance((a) => a?.fase === 'control-ingreso' && a.estado === 'preparando'
        ? { ...a, estado: 'parcial', fallosIngreso: 1 } : a)
    }
    const actualizarAvance = (evento) => setAvance(evento.detail)
    window.addEventListener('exampass:offline-admission-sync', actualizarAvance)
    const temporizador = setTimeout(actualizarCola, 0)

    window.addEventListener('online', actualizarConexion)
    window.addEventListener('offline', actualizarConexion)
    window.addEventListener('exampass:outbox-updated', actualizarCola)
    window.addEventListener('exampass:offline-operation-queued', actualizarCola)
    window.addEventListener('exampass:offline-operation-review', actualizarCola)
    window.addEventListener('exampass:offline-sync-complete', actualizarCola)

    return () => {
      activo = false
      window.removeEventListener('exampass:offline-admission-sync', actualizarAvance)
      clearTimeout(temporizador)
      window.removeEventListener('online', actualizarConexion)
      window.removeEventListener('offline', actualizarConexion)
      window.removeEventListener('exampass:outbox-updated', actualizarCola)
      window.removeEventListener('exampass:offline-operation-queued', actualizarCola)
      window.removeEventListener('exampass:offline-operation-review', actualizarCola)
      window.removeEventListener('exampass:offline-sync-complete', actualizarCola)
    }
  }, [])

  useEffect(() => {
    if (!ingreso || !actual?.finIngreso || actual.estado === 'preparando') return
    const timer = setTimeout(() => setAvance(null), Math.max(0, actual.finIngreso - Date.now()))
    return () => clearTimeout(timer)
  }, [ingreso, actual])

  const totalCola = cola.pendientes + cola.revision + cola.rechazadas
  if (!usuario || (!ingreso && enLinea && totalCola === 0)) return null
  const preparando = actual?.estado === 'preparando' && actual?.fase === 'control-ingreso'
  const estado = preparando ? 'Preparando ingreso sin conexión ' + actual.completados + '/' + actual.total
    : actual?.fallosIngreso || actual?.estado === 'error' ? 'Descarga incompleta. Algunos ingresos podrían no estar disponibles.'
    : actual?.fallosIngreso === 0 && actual?.examenes ? 'Ingreso preparado · ' + actual.examenes + ' examen(es) · ' + actual.estudiantes + ' estudiante(s)'
    : 'Sin exámenes preparados para ingreso'


  return (
    <>
      {(ingreso || !enLinea) && (
        <div className="estado-conexion-resumen">
          <span>{!enLinea && <strong>Sin conexión · </strong>}{ingreso ? estado : 'Mostrando datos guardados en este dispositivo'}</span>
          {ingreso && enLinea && (
            <button type="button" className="estado-conexion-ver-cola"
              disabled={preparando && actual?.total > 0}
              onClick={() => void prepararDatosOfflineUsuario(usuario, usuario.permisos || [], true)}>
              <FiRefreshCw aria-hidden="true" /> Actualizar ingreso sin conexión
            </button>
          )}
        </div>
      )}
      {totalCola > 0 && <aside className="estado-conexion-offline" aria-label="Cambios pendientes">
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
                      disabled={!enLinea}
                      title="Reintentar cambio"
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
        </div>
      )}
    </aside>}
    </>
  )
}
