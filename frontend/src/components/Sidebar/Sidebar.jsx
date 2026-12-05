import { useState } from "react";
import { NavLink } from "react-router-dom";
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
  const [usuariosAbierto, setUsuariosAbierto] = useState(false);
  const [ingresoAbierto, setIngresoAbierto] = useState(false);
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

            {rolActual === "ADMINISTRADOR" && (
              <Opcion
                to="/situaciones-excepcionales/registro"
                icono={<FiAlertTriangle />}
              >
                Situaciones excepcionales
              </Opcion>
            )}

            {rolActual === "ADMINISTRADOR" && (
              <Opcion
                to="/situaciones-excepcionales/historial"
                icono={<FiClock />}
              >
                Historial de situaciones
              </Opcion>
            )}

            {rolActual === "ADMINISTRADOR" && (
              <Opcion to="/expulsiones" icono={<FiAlertTriangle />}>
                Registrar expulsiones
              </Opcion>
            )}

            {(rolActual === "DOCENTE" || esRolPersonalizado) &&
              tienePermiso("GESTIONAR_HABILITACIONES") && (
                <Opcion to="/habilitaciones" icono={<FiGrid />}>
                  Habilitaciones
                </Opcion>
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
                        to="/ingreso/ingresos-registrados"
                        className={({ isActive }) =>
                          `sidebar-subopcion ${
                            isActive ? "sidebar-subopcion-activa" : ""
                          }`
                        }
                      >
                        Ingresos registrados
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

            {rolActual === "DOCENTE" && tienePermiso("CONTROL_INGRESO") && (
              <Opcion
                to="/ingreso/intentos-no-autorizados"
                icono={<FiAlertTriangle />}
              >
                Incidencias
              </Opcion>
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
