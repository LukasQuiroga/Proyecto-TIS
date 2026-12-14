import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  FiBarChart2,
  FiBookOpen,
  FiChevronDown,
  FiChevronUp,
  FiClipboard,
  FiClock,
  FiGrid,
  FiHome,
  FiMaximize,
  FiMenu,
  FiTarget,
  FiAlertTriangle,
  FiUsers,
  FiCalendar,
} from "react-icons/fi";
import { FaGraduationCap } from "react-icons/fa";
import { useAuth } from "../../context/useAuth";
import "./Sidebar.css";
function Opcion({ to, icono, children, exacta = false }) {
  return (
    <NavLink
      to={to}
      end={exacta}
      className={({ isActive }) =>
        `sidebar-opcion sidebar-opcion-enlace ${
          isActive ? "sidebar-activa" : ""
        }`
      }
    >
      <span className="sidebar-icono">{icono}</span>
      <span className="sidebar-texto">{children}</span>
    </NavLink>
  );
}
function Sidebar({ sidebarAbierto, cambiarSidebar }) {
  const { pathname } = useLocation();
  const [habilitacionesAbierto, setHabilitacionesAbierto] = useState(
    pathname.startsWith("/habilitaciones")
  );
  const [usuariosAbierto, setUsuariosAbierto] = useState(false);
  const [ingresoAbierto, setIngresoAbierto] = useState(false);
  const [situacionesAbierto, setSituacionesAbierto] = useState(false);
  const { usuario } = useAuth();
  const tienePermiso = (permiso) => {
    return usuario?.permisos?.includes(permiso) ?? false;
  };
  const rolActual = usuario?.nombreRol?.trim().toUpperCase();

  const rolesPredefinidos = [
    "ADMINISTRADOR",
    "DOCENTE",
    "ESTUDIANTE",
    "AUXILIAR",
    "PERSONAL DE INGRESO",
  ];

  const esRolPersonalizado =
    Boolean(rolActual) && !rolesPredefinidos.includes(rolActual);

  // Estas dos consultas también están disponibles para docentes, sin darles
  // acceso al resto de reportes.
  const puedeConsultarIngresos =
    rolActual === "DOCENTE" || tienePermiso("GENERAR_REPORTES");
  const esAuxiliarIngreso = tienePermiso("CONTROL_INGRESO_AUXILIAR");
  const puedeIdentificarDocumento =
    (["DOCENTE", "AUXILIAR", "PERSONAL DE INGRESO"].includes(rolActual) ||
      (rolActual === "ESTUDIANTE" && esAuxiliarIngreso) ||
      esRolPersonalizado) &&
    (tienePermiso("CONTROL_INGRESO") || esAuxiliarIngreso);
  return (
    <aside className={sidebarAbierto ? "sidebar abierto" : "sidebar cerrado"}>
      <button
        type="button"
        className="sidebar-boton-menu"
        aria-expanded={sidebarAbierto}
        aria-label={sidebarAbierto ? "Cerrar navegación" : "Abrir navegación"}
        onClick={cambiarSidebar}
      >
        <FiMenu />
      </button>
      {sidebarAbierto && (
        <>
          <NavLink to="/" className="sidebar-logo">
            <div className="sidebar-logo-icono">
              <FaGraduationCap />
            </div>
            <div className="sidebar-logo-texto">
              <strong>ExamPass</strong>
              <span>Gestion de ingreso a examenes</span>
            </div>
          </NavLink>
          <nav className="sidebar-menu">
            <Opcion to="/" exacta icono={<FiHome />}>
              Inicio
            </Opcion>

            {(tienePermiso("CONSULTAR_USUARIOS") ||
              tienePermiso("IMPORTAR_USUARIOS") ||
              tienePermiso("GESTIONAR_ROLES") ||
              tienePermiso("REGISTRAR_USUARIOS")) && (
              <>
                <button
                  type="button"
                  className="sidebar-opcion sidebar-desplegable"
                  onClick={() => setUsuariosAbierto(!usuariosAbierto)}
                >
                  <span className="sidebar-icono">
                    <FiUsers />
                  </span>
                  <span className="sidebar-texto">Usuarios</span>
                  <span className="sidebar-flecha">
                    {usuariosAbierto ? <FiChevronUp /> : <FiChevronDown />}
                  </span>
                </button>
                {usuariosAbierto && (
                  <div className="sidebar-submenu">
                    {tienePermiso("CONSULTAR_USUARIOS") && (
                      <NavLink
                        to="/usuarios"
                        end
                        className={({ isActive }) =>
                          `sidebar-subopcion ${
                            isActive ? "sidebar-subactiva" : ""
                          }`
                        }
                      >
                        Listado de usuarios
                      </NavLink>
                    )}
                    {tienePermiso("IMPORTAR_USUARIOS") && (
                      <NavLink
                        to="/usuarios/importar"
                        className="sidebar-subopcion"
                      >
                        Importar usuarios
                      </NavLink>
                    )}
                    {tienePermiso("GESTIONAR_ROLES") && (
                      <NavLink
                        to="/usuarios/roles-permisos"
                        className={({ isActive }) =>
                          `sidebar-subopcion ${
                            isActive ? "sidebar-subopcion-activa" : ""
                          }`
                        }
                      >
                        Roles y permisos
                      </NavLink>
                    )}
                    {tienePermiso("REGISTRAR_USUARIOS") && (
                      <NavLink
                        to="/usuarios/registro"
                        className="sidebar-subopcion"
                      >
                        Registro manual
                      </NavLink>
                    )}
                  </div>
                )}
              </>
            )}

            {tienePermiso("GESTIONAR_MATERIAS") && (
              <Opcion to="/asignaturas" exacta icono={<FiBookOpen />}>
                Asignaturas
              </Opcion>
            )}

            {(rolActual === "DOCENTE" ||
              (esRolPersonalizado && tienePermiso("GESTIONAR_MATERIAS"))) && (
              <Opcion to="/asignaturas/inscripcion-qr" icono={<FiMaximize />}>
                Inscripción QR
              </Opcion>
            )}

            {tienePermiso("GESTIONAR_EXAMENES") && (
              <Opcion to="/examenes" icono={<FiClipboard />}>
                Exámenes
              </Opcion>
            )}

            {rolActual === "DOCENTE" && (
              <Opcion to="/expulsiones" icono={<FiAlertTriangle />}>
                Registrar expulsiones
              </Opcion>
            )}

            {(rolActual === "DOCENTE" || esRolPersonalizado) &&
              tienePermiso("GESTIONAR_HABILITACIONES") && (
                <>
                  <button
                    type="button"
                    className="sidebar-opcion sidebar-desplegable"
                    aria-expanded={habilitacionesAbierto}
                    onClick={() => setHabilitacionesAbierto((abierto) => !abierto)}
                  >
                    <span className="sidebar-icono"><FiGrid /></span>
                    <span className="sidebar-texto">Habilitaciones</span>
                    <span className="sidebar-flecha">
                      {habilitacionesAbierto ? <FiChevronUp /> : <FiChevronDown />}
                    </span>
                  </button>
                  {habilitacionesAbierto && (
                    <div className="sidebar-submenu">
                      {[
                        ["/habilitaciones", "Habilitaciones de estudiantes"],
                        ["/habilitaciones/masivas", "Gestión masiva"],
                      ].map(([ruta, texto]) => (
                        <NavLink
                          key={ruta}
                          to={ruta}
                          end
                          className={({ isActive }) =>
                            isActive ? "sidebar-subopcion sidebar-subopcion-activa" : "sidebar-subopcion"
                          }
                        >
                          {texto}
                        </NavLink>
                      ))}
                    </div>
                  )}
                </>
              )}

            {(puedeIdentificarDocumento || puedeConsultarIngresos) && (
              <>
                <button
                  type="button"
                  className="sidebar-opcion sidebar-desplegable"
                  onClick={() => setIngresoAbierto(!ingresoAbierto)}
                  aria-expanded={ingresoAbierto}
                >
                  <span className="sidebar-icono">
                    <FiTarget />
                  </span>
                  <span className="sidebar-texto">Control de ingreso</span>
                  <span className="sidebar-flecha">
                    {ingresoAbierto ? <FiChevronUp /> : <FiChevronDown />}
                  </span>
                </button>
                {ingresoAbierto && (
                  <div className="sidebar-submenu">
                    {puedeIdentificarDocumento && (
                      <>
                        <NavLink
                          to="/ingreso/identificar-qr"
                          className={({ isActive }) =>
                            `sidebar-subopcion ${
                              isActive ? "sidebar-subopcion-activa" : ""
                            }`
                          }
                        >
                          Por código QR
                        </NavLink>
                        <NavLink
                          to="/ingreso/identificar-codigo"
                          className={({ isActive }) =>
                            `sidebar-subopcion ${
                              isActive ? "sidebar-subopcion-activa" : ""
                            }`
                          }
                        >
                          Por código universitario
                        </NavLink>
                      </>
                    )}
                    {puedeIdentificarDocumento && (
                      <NavLink
                        to="/ingreso/identificar-documento"
                        className={({ isActive }) =>
                          `sidebar-subopcion ${
                            isActive ? "sidebar-subopcion-activa" : ""
                          }`
                        }
                      >
                        Por documento de identidad
                      </NavLink>
                    )}
                    {puedeConsultarIngresos && (
                      <NavLink
                        to="/ingreso/estudiantes-pendientes"
                        className={({ isActive }) =>
                          `sidebar-subopcion ${
                            isActive ? "sidebar-subopcion-activa" : ""
                          }`
                        }
                      >
                        Estudiantes pendientes
                      </NavLink>
                    )}
                  </div>
                )}
              </>
            )}

            {puedeConsultarIngresos && (
              <Opcion to="/ingreso/historial" icono={<FiClipboard />}>
                Historial de Asistencia
              </Opcion>
            )}

            {rolActual === "DOCENTE" && (
              <>
                <button
                  type="button"
                  className="sidebar-opcion sidebar-desplegable"
                  onClick={() =>
                    setSituacionesAbierto(!situacionesAbierto)
                  }
                  aria-expanded={situacionesAbierto}
                >
                  <span className="sidebar-icono">
                    <FiAlertTriangle />
                  </span>
                  <span className="sidebar-texto">
                    Situaciones excepcionales
                  </span>
                  <span className="sidebar-flecha">
                    {situacionesAbierto ? (
                      <FiChevronUp />
                    ) : (
                      <FiChevronDown />
                    )}
                  </span>
                </button>

                {situacionesAbierto && (
                  <div className="sidebar-submenu">
                    <NavLink
                      to="/situaciones-excepcionales/registro"
                      className={({ isActive }) =>
                        `sidebar-subopcion ${
                          isActive ? "sidebar-subopcion-activa" : ""
                        }`
                      }
                    >
                      Registrar situación
                    </NavLink>

                    <NavLink
                      to="/situaciones-excepcionales/historial"
                      className={({ isActive }) =>
                        `sidebar-subopcion ${
                          isActive ? "sidebar-subopcion-activa" : ""
                        }`
                      }
                    >
                      Historial de situaciones
                    </NavLink>
                  </div>
                )}
              </>
            )}


            {usuario?.nombreRol === "ESTUDIANTE" && (
              <Opcion to="/inscripcion-qr/inscribir" icono={<FiMaximize />}>
                Inscripción QR
              </Opcion>
            )}

            {usuario?.nombreRol === "ESTUDIANTE" && (
              <Opcion to="/mis-materias" icono={<FiBookOpen />}>
                Mis materias
              </Opcion>
            )}

            {usuario?.nombreRol?.trim().toUpperCase() === "ESTUDIANTE" && (
              <Opcion to="/mis-examenes" icono={<FiCalendar />}>
                Mis exámenes
              </Opcion>
            )}

            {tienePermiso("GENERAR_REPORTES") && (
              <Opcion to="/reportes" icono={<FiBarChart2 />}>
                Reportes
              </Opcion>
            )}

            {tienePermiso("VER_AUDITORIA") && (
              <Opcion to="/auditoria" icono={<FiClock />}>
                Auditoría
              </Opcion>
            )}
          </nav>
        </>
      )}
    </aside>
  );
}
export default Sidebar;
