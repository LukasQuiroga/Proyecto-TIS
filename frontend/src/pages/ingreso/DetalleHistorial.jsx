import { useEffect, useRef, useState } from 'react'
import {
  obtenerDetalleIntento,
  obtenerFotoIntento,
  obtenerIngresoRegistrado,
  resolverIncidencia
} from '../../services/validacionHabilitacionService'

import { obtenerDetalleSituacion } from '../../services/situacionExcepcionalService'
import { fechaHistorial } from './fechaHistorial'

export default function DetalleHistorial({ fila, accesoIncidencias, cerrar, actualizado }) {
  const dialogo = useRef(null)
  const [detalle, setDetalle] = useState(null)
  const [foto, setFoto] = useState('')
  const [error, setError] = useState('')
  const [texto, setTexto] = useState('')
  const [guardando, setGuardando] = useState(false)
  const asistencia = fila.tipo === 'Asistencia'
  useEffect(() => {
    dialogo.current.showModal()
    const nodo = dialogo.current
    return () => nodo.close()
  }, [])
  useEffect(() => {
    let vigente = true
    let url
    async function cargar() {
      try {
        if (fila.tipo === 'Licencia') {
          const { data } = await obtenerDetalleSituacion(fila.id)
          if (vigente) setDetalle(data)
          return
        }
        if (fila.tipo === 'Faltante' || (!asistencia && !accesoIncidencias)) {
          setDetalle(fila)
          return
        }
        const datos = await (asistencia
          ? obtenerIngresoRegistrado(fila.id)
          : obtenerDetalleIntento(fila.id))
        if (!vigente) return
        setDetalle(datos)
        if (!asistencia && datos.fotoReferencia) {
          const blob = await obtenerFotoIntento(fila.id)
          if (vigente) {
            url = URL.createObjectURL(blob)
            setFoto(url)
          }
        }
      } catch {
        if (vigente) setError('No se pudo cargar el detalle completo.')
      }
    }
    void cargar()
    return () => {
      vigente = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [fila, asistencia, accesoIncidencias])
  function salir() {
    if (
      !guardando &&
      (!texto.trim() || window.confirm('¿Descartar el veredicto que estás redactando?'))
    )
      cerrar()
  }
  const resolver =
    accesoIncidencias &&
    detalle?.motivoRechazo === 'Ingreso duplicado' &&
    detalle.estado === 'PENDIENTE'
  async function guardar(e) {
    e.preventDefault()
    if (!/^[\p{L}\p{N} ]{1,200}$/u.test(texto.trim())) {
      setError('Escribe un veredicto de hasta 200 caracteres con letras, números y espacios.')
      return
    }
    setGuardando(true)
    try {
      await resolverIncidencia(fila.id, texto.trim())
      actualizado()
      cerrar()
    } catch (err) {
      setError(err.response?.data?.mensaje || 'No se pudo guardar el veredicto.')
      if (err.response?.status === 409) {
        actualizado()
        try {
          setDetalle(await obtenerDetalleIntento(fila.id))
        } catch {
          /* conservar borrador */
        }
      }
    } finally {
      setGuardando(false)
    }
  }
  const campos = detalle && [
    ['Estudiante', detalle.nombreEstudiante || fila.estudiante],
    ['Código', detalle.codigoUniversitario || fila.codigo],
    ['Carnet de identidad', detalle.carnetIdentidad],
    ['Examen', detalle.nombreExamen || fila.examen],
    [fila.tipo === 'Faltante' ? 'Inicio del examen' : 'Fecha y hora', fechaHistorial(detalle.fechaHoraIngreso || detalle.fechaHora || fila.fecha)],
    ['Estado', detalle.estado],
    ['Ambiente', detalle.ambiente],
    ['Salida', detalle.fechaHoraSalida && fechaHistorial(detalle.fechaHoraSalida)],
    ['Suspensión', detalle.motivoSuspension],
    ['Reincorporación', detalle.motivoReincorporacion],
    [fila.tipo === 'Licencia' ? 'Situación excepcional' : 'Motivo', detalle.motivoRechazo || (!asistencia && fila.detalle)],
    ['Razón de inhabilitación', detalle.tituloMotivo],
    ['Descripción', detalle.descripcionMotivo || detalle.descripcion],
    ['Identificador', detalle.identificadorIntentado],
    ['Método', detalle.metodoIdentificacion],
    ['Responsable', detalle.responsable || detalle.registradoPor],
    ['Veredicto', detalle.veredicto]
  ]
  return (
    <dialog
      className="hr-dialogo"
      ref={dialogo}
      aria-labelledby="hr-detalle"
      onCancel={(e) => {
        e.preventDefault()
        salir()
      }}
    >
      <header>
        <h2 id="hr-detalle">
          {resolver ? 'Resolver incidente' : fila.tipo === 'Licencia' ? 'Detalle del registro justificado' : 'Detalle de ' + fila.tipo.toLowerCase()}{fila.tipo !== 'Faltante' && ' #' + fila.id}
        </h2>
        <button onClick={salir} disabled={guardando} aria-label="Cerrar">
          ×
        </button>
      </header>
      {!detalle && !error && <p>Cargando detalle…</p>}
      {campos && (
        <dl>
          {campos
            .filter(([, valor]) => valor)
            .map(([nombre, valor]) => (
              <div key={nombre}>
                <dt>{nombre}</dt>
                <dd>{valor}</dd>
              </div>
            ))}
        </dl>
      )}
      {foto && <img src={foto} alt="Evidencia fotográfica del intento" />}
      {error && <p role="alert">{error}</p>}
      {resolver && (
        <form onSubmit={guardar}>
          <label>
            Veredicto
            <textarea
              required
              maxLength={200}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
            />
          </label>
          <button className="hr-primario" disabled={guardando}>
            {guardando ? 'Guardando…' : 'Marcar como resuelto'}
          </button>
        </form>
      )}
    </dialog>
  )
}
