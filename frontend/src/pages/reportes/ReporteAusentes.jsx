import { useMemo, useState } from 'react'
import { FiAlertCircle, FiCheckCircle, FiSearch } from 'react-icons/fi'
import './ReporteAusentes.css'

export default function ReporteAusentes({ reporte }) {
  const [busquedaAusente, setBusquedaAusente] = useState('')
  const ausentesVisibles = useMemo(() => {
    if (!reporte) return []
    const termino = busquedaAusente.trim().toLocaleLowerCase('es')
    return reporte.estudiantesAusentes.filter((estudiante) =>
      `${estudiante.nombreCompleto} ${estudiante.codigoEstudiante || ''}`
        .toLocaleLowerCase('es')
        .includes(termino)
    )
  }, [reporte, busquedaAusente])

  return (
    <>
      <div className="ra-lista-cabecera">
        <div>
          <h3>Lista de estudiantes ausentes</h3>
          <p>Ordenados por apellido y nombre.</p>
        </div>
        <label className="ra-busqueda ra-ausentes-busqueda">
          <FiSearch />
          <input
            value={busquedaAusente}
            onChange={(event) => setBusquedaAusente(event.target.value)}
            placeholder="Buscar estudiante por nombre o código..."
          />
        </label>
      </div>
      {reporte.totalPadron === 0 ? (
        <div className="ra-vacio-grande">
          <FiAlertCircle />
          <h3>No hay estudiantes asociados al examen</h3>
          <p>No se puede determinar la asistencia hasta que se asocien estudiantes.</p>
        </div>
      ) : reporte.totalAusentes === 0 ? (
        <div className="ra-vacio-grande ra-ausentes-vacio">
          <FiCheckCircle />
          <h3>No hay estudiantes ausentes</h3>
          <p>Todos los estudiantes asociados al examen registraron su ingreso.</p>
        </div>
      ) : (
        <div className="ra-tabla-contenedor">
          <table className="ra-tabla">
            <thead>
              <tr>
                <th>#</th>
                <th>Código</th>
                <th>Nombre completo</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {ausentesVisibles.map((estudiante, indice) => (
                <tr key={estudiante.idEstudiante}>
                  <td>{indice + 1}</td>
                  <td>{estudiante.codigoEstudiante || '—'}</td>
                  <td className="ra-texto-fuerte">{estudiante.nombreCompleto}</td>
                  <td>
                    <span className="ra-estado ra-estado-ausente">Ausente</span>
                  </td>
                </tr>
              ))}
              {ausentesVisibles.length === 0 && (
                <tr>
                  <td colSpan="4" className="ra-vacio">
                    No hay coincidencias para la búsqueda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      <p className="ra-conteo">
        Mostrando {ausentesVisibles.length} de {reporte.totalAusentes} ausentes
      </p>
    </>
  )
}
