import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiAlertTriangle } from "react-icons/fi";
import { useAuth } from "../../context/useAuth";
import { useEventosHistorial } from "../../pages/ingreso/useHistorialEnVivo";
import "./AvisoIncidente.css";

function AvisosDocente({ token }) {
  const navigate = useNavigate();
  const [pendientes, setPendientes] = useState([]);
  const recibir = useCallback((id) => {
    setPendientes((lista) => lista.includes(id) ? lista : [...lista, id]);
  }, []);
  useEventosHistorial(token, undefined, recibir);
  const idExamen = pendientes[0];
  if (!idExamen) return null;

  function cerrar() {
    setPendientes((lista) => lista.slice(1));
  }

  function verHistorial() {
    cerrar();
    navigate("/ingreso/historial", { state: { idExamen, avisoIncidente: Date.now() } });
  }

  return (
    <aside className="aviso-incidente" aria-label="Aviso de incidente">
      <div role="alert">
        <FiAlertTriangle aria-hidden="true" />
        <strong>Incidente de ingreso</strong>
        <p>Se registró un incidente en uno de tus exámenes.</p>
      </div>
      <div className="aviso-incidente-acciones">
        <button type="button" onClick={cerrar}>Cerrar</button>
        <button type="button" onClick={verHistorial}>Ver historial de asistencia</button>
      </div>
    </aside>
  );
}

export default function AvisoIncidente() {
  const { usuario, token } = useAuth();
  return token && usuario?.nombreRol === "DOCENTE" ? (
    <AvisosDocente key={usuario.idUsuario} token={token} />
  ) : null;
}
