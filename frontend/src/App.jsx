import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import { AuthProvider } from "./context/AuthContext.jsx";

import ProtectedRoute from "./routes/ProtectedRoute.jsx";
import ProtectedPermission from "./routes/ProtectedPermission.jsx";

import PlantillaPrincipal from "./components/Layout/PlantillaPrincipal.jsx";

import Inicio from "./pages/Inicio/Inicio.jsx";

import RecuperarContrasena from "./pages/auth/RecuperarContrasena.jsx";
import VerificarCodigo from "./pages/auth/VerificarCodigo.jsx";
import NuevaContrasena from "./pages/auth/NuevaContrasena.jsx";

import Usuarios from "./pages/usuarios/Usuarios.jsx";
import EditarUsuario from "./pages/usuarios/EditarUsuario.jsx";
import RolesPermisos from "./pages/usuarios/RolesPermisos.jsx";
import VerUsuario from "./pages/usuarios/VerUsuario.jsx";
import RegistroUsuario from "./pages/usuarios/RegistroUsuario.jsx";
import ImportarUsuarios from "./pages/usuarios/ImportarUsuarios.jsx";
import PermisosActualizadosModal from "./components/Modal/PermisosActualizadosModal";
import Asignaturas from "./pages/asignaturas/Asignaturas.jsx";
import InscripcionQr from "./pages/asignaturas/InscripcionQr.jsx";
import InscripcionEstudianteQr from "./pages/asignaturas/InscripcionEstudianteQr.jsx";
import MisMaterias from "./pages/asignaturas/MisMaterias.jsx";

import Examenes from "./pages/examenes/Examenes.jsx";
import MisExamenes from "./pages/examenes/MisExamenes.jsx";
import RegistrarExamen from "./pages/examenes/RegistrarExamen.jsx";
import RegistrarSituacionExcepcional from "./pages/situaciones/RegistrarSituacionExcepcional.jsx";
import HistorialSituacionesExcepcionales from "./pages/situaciones/HistorialSituacionesExcepcionales.jsx";
import AccesoNoAutorizadoExamenes from "./pages/examenes/AccesoNoAutorizadoExamenes.jsx";
import IdentificarDocumento from "./pages/ingreso/IdentificarDocumento.jsx";
import ComprobarExamenCorrespondiente from "./pages/ingreso/ComprobarExamenCorrespondiente";
import IdentificarCodigo from "./pages/ingreso/IdentificarCodigo.jsx";
import IdentificarQr from "./pages/ingreso/IdentificarQr.jsx";
import IngresosRegistrados from "./pages/ingreso/IngresosRegistrados.jsx";
import EstudiantesPendientes from "./pages/ingreso/EstudiantesPendientes.jsx";
import Expulsiones from "./pages/expulsiones/Expulsiones.jsx";
import IntentosNoAutorizados from "./pages/ingreso/IntentosNoAutorizados.jsx";
import AccesoDenegado from "./routes/AccesoDenegado.jsx";
import { useAuth } from "./context/useAuth";

import Auditoria from "./pages/auditoria/Auditoria.jsx";
import ReportesAsistencia from "./pages/reportes/ReportesAsistencia.jsx";

import Perfil from "./pages/perfil/Perfil.jsx";
import EditarPerfil from "./pages/perfil/EditarPerfil.jsx";
import Habilitaciones from "./pages/habilitaciones/Habilitaciones.jsx";

function AccesoSoloDocenteHabilitaciones({ children }) {
  const { usuario } = useAuth();

  if (!usuario) {
    return <Navigate to="/?iniciar-sesion=1" replace />;
  }

  const rolActual = usuario.nombreRol?.trim().toUpperCase();

  const rolesPredefinidos = [
    "ADMINISTRADOR",
    "DOCENTE",
    "ESTUDIANTE",
    "AUXILIAR",
    "PERSONAL DE INGRESO",
  ];

  const esRolPersonalizado =
    Boolean(rolActual) && !rolesPredefinidos.includes(rolActual);

  const rolPermitido = rolActual === "DOCENTE" || esRolPersonalizado;

  const tienePermiso =
    usuario.permisos?.includes("GESTIONAR_HABILITACIONES") ?? false;

  if (!rolPermitido || !tienePermiso) {
    return <AccesoDenegado />;
  }

  return children;
}

function AccesoSoloEstudiante({ children }) {
  const { usuario } = useAuth();

  if (!usuario) {
    return <Navigate to="/?iniciar-sesion=1" replace />;
  }

  if (usuario.nombreRol?.trim().toUpperCase() !== "ESTUDIANTE") {
    return <AccesoDenegado />;
  }

  return children;
}

function AccesoSoloAdministrador({ children }) {
  const { usuario } = useAuth();

  if (!usuario) {
    return <Navigate to="/?iniciar-sesion=1" replace />;
  }

  if (usuario.nombreRol?.trim().toUpperCase() !== "ADMINISTRADOR") {
    return <AccesoDenegado />;
  }

  return children;
}

function AccesoReportes({ children }) {
  const { usuario } = useAuth();

  const tienePermiso = usuario?.permisos?.includes("GENERAR_REPORTES") ?? false;

  if (!tienePermiso) {
    return <AccesoDenegado />;
  }

  return children;
}

function AccesoConsultasIngreso({ children }) {
  const { usuario } = useAuth();
  const rolActual = usuario?.nombreRol?.trim().toUpperCase();
  const puedeConsultar =
    rolActual === "DOCENTE" ||
    (usuario?.permisos?.includes("GENERAR_REPORTES") ?? false);

  if (!puedeConsultar) {
    return <AccesoDenegado />;
  }

  return children;
}

function RedirigirInicioSesion() {
  const { usuario, token } = useAuth();

  return (
    <Navigate
      to={usuario && token ? "/" : "/?iniciar-sesion=1"}
      replace
    />
  );
}

function AccesoControlIngreso({ children }) {
  const { usuario } = useAuth();

  if (!usuario) {
    return <Navigate to="/?iniciar-sesion=1" replace />;
  }

  const rolActual = usuario.nombreRol?.trim().toUpperCase();

  const rolesPredefinidos = [
    "ADMINISTRADOR",
    "DOCENTE",
    "ESTUDIANTE",
    "AUXILIAR",
    "PERSONAL DE INGRESO",
  ];

  const esRolPersonalizado = !rolesPredefinidos.includes(rolActual);

  const esAuxiliarIngreso =
    usuario.permisos?.includes("CONTROL_INGRESO_AUXILIAR") ?? false;

  const rolPermitido =
    ["DOCENTE", "PERSONAL DE INGRESO"].includes(rolActual) ||
    (rolActual === "ESTUDIANTE" && esAuxiliarIngreso) ||
    esRolPersonalizado;

  const tienePermiso =
    (usuario.permisos?.includes("CONTROL_INGRESO") ??
      false) ||
    esAuxiliarIngreso;

  if (!rolPermitido || !tienePermiso) {
    return <AccesoDenegado />;
  }

  return children;
}

function AccesoSoloAdministradorExpulsiones({ children }) {
  const { usuario } = useAuth();

  if (!usuario) {
    return <Navigate to="/?iniciar-sesion=1" replace />;
  }

  if (usuario.nombreRol?.trim().toUpperCase() !== "ADMINISTRADOR") {
    return <AccesoDenegado />;
  }

  return children;
}

function AccesoInscripcionQrDocente({ children }) {
  const { usuario } = useAuth();

  if (!usuario) {
    return <Navigate to="/?iniciar-sesion=1" replace />;
  }

  const rolActual = usuario.nombreRol?.trim().toUpperCase();

  const rolesPredefinidos = [
    "ADMINISTRADOR",
    "DOCENTE",
    "ESTUDIANTE",
    "AUXILIAR",
    "PERSONAL DE INGRESO",
  ];

  const esRolPersonalizado =
    Boolean(rolActual) && !rolesPredefinidos.includes(rolActual);

  const autorizado =
    rolActual === "DOCENTE" ||
    (esRolPersonalizado &&
      usuario.permisos?.includes("GESTIONAR_MATERIAS"));

  if (!autorizado) {
    return <AccesoDenegado />;
  }

  return children;
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <PermisosActualizadosModal />
        <Routes>
          {/* RUTAS PUBLICAS */}

          <Route
            path="/login"
            element={<RedirigirInicioSesion />}
          />

          <Route
            path="/recuperar-contrasena"
            element={<RecuperarContrasena />}
          />

          <Route path="/verificar-codigo" element={<VerificarCodigo />} />

          <Route path="/nueva-contrasena" element={<NuevaContrasena />} />

          {/* PAGINA PRINCIPAL PUBLICA */}

          <Route element={<PlantillaPrincipal />}>
            <Route path="/" element={<Inicio />} />
          </Route>

          {/* RUTAS PROTEGIDAS */}

          <Route
            element={
              <ProtectedRoute>
                <PlantillaPrincipal />
              </ProtectedRoute>
            }
          >
            {/* PERFIL */}

            <Route path="/perfil" element={<Perfil />} />
            <Route path="/perfil/editar" element={<EditarPerfil />} />

            {/* USUARIOS */}

            <Route
              path="/usuarios"
              element={
                <ProtectedPermission permiso="CONSULTAR_USUARIOS">
                  <Usuarios />
                </ProtectedPermission>
              }
            />

            <Route
              path="/usuarios/:id"
              element={
                <ProtectedPermission permiso="CONSULTAR_USUARIOS">
                  <VerUsuario />
                </ProtectedPermission>
              }
            />

            <Route
              path="/usuarios/:id/editar"
              element={
                <ProtectedPermission permiso="EDITAR_USUARIOS">
                  <EditarUsuario />
                </ProtectedPermission>
              }
            />

            <Route
              path="/usuarios/registro"
              element={
                <ProtectedPermission permiso="REGISTRAR_USUARIOS">
                  <RegistroUsuario />
                </ProtectedPermission>
              }
            />

            <Route
              path="/usuarios/importar"
              element={
                <ProtectedPermission permiso="IMPORTAR_USUARIOS">
                  <ImportarUsuarios />
                </ProtectedPermission>
              }
            />

            <Route
              path="/usuarios/roles-permisos"
              element={
                <ProtectedPermission permiso="GESTIONAR_ROLES">
                  <RolesPermisos />
                </ProtectedPermission>
              }
            />

            {/* ASIGNATURAS */}

            <Route
              path="/asignaturas"
              element={
                <ProtectedPermission permiso="GESTIONAR_MATERIAS">
                  <Asignaturas />
                </ProtectedPermission>
              }
            />

            {/* HU12 - Inscripción de estudiantes mediante QR */}
            <Route
              path="/asignaturas/inscripcion-qr"
              element={
                <AccesoInscripcionQrDocente>
                  <InscripcionQr />
                </AccesoInscripcionQrDocente>
              }
            />

            {/* HU12 - Confirmación de inscripción del estudiante */}
            <Route
              path="/inscripcion-qr/inscribir"
              element={<InscripcionEstudianteQr />}
            />

            {/* Materias inscritas del estudiante */}
            <Route path="/mis-materias" element={<MisMaterias />} />

            {/* EXÁMENES */}

            <Route
              path="/mis-examenes"
              element={
                <AccesoSoloEstudiante>
                  <MisExamenes />
                </AccesoSoloEstudiante>
              }
            />

            <Route
              path="/examenes"
              element={
                <ProtectedPermission
                  permiso="GESTIONAR_EXAMENES"
                  accesoDenegado={<AccesoNoAutorizadoExamenes />}
                >
                  <Examenes />
                </ProtectedPermission>
              }
            />

            <Route
              path="/examenes/registro"
              element={
                <ProtectedPermission
                  permiso="GESTIONAR_EXAMENES"
                  accesoDenegado={<AccesoNoAutorizadoExamenes />}
                >
                  <RegistrarExamen />
                </ProtectedPermission>
              }
            />

            <Route
              path="/examenes/:id/editar"
              element={
                <ProtectedPermission
                  permiso="GESTIONAR_EXAMENES"
                  accesoDenegado={<AccesoNoAutorizadoExamenes />}
                >
                  <RegistrarExamen />
                </ProtectedPermission>
              }
            />

            <Route
              path="/situaciones-excepcionales/registro"
              element={
                <AccesoSoloAdministrador>
                  <RegistrarSituacionExcepcional />
                </AccesoSoloAdministrador>
              }
            />

            <Route
              path="/situaciones-excepcionales/historial"
              element={
                <AccesoSoloAdministrador>
                  <HistorialSituacionesExcepcionales />
                </AccesoSoloAdministrador>
              }
            />

            {/* HABILITACIONES */}
            <Route
              path="/habilitaciones"
              element={
                <AccesoSoloDocenteHabilitaciones>
                  <Habilitaciones />
                </AccesoSoloDocenteHabilitaciones>
              }
            />

            {/* Identificacion por documento de identidad */}
            <Route
              path="/ingreso/identificar-documento"
              element={
                <AccesoControlIngreso>
                  <IdentificarDocumento />
                </AccesoControlIngreso>
              }
            />

            <Route
              path="/ingreso/comprobar-examen"
              element={
                <AccesoControlIngreso>
                  <ComprobarExamenCorrespondiente />
                </AccesoControlIngreso>
              }
            />

            <Route
              path="/ingreso/identificar-codigo"
              element={
                <AccesoControlIngreso>
                  <IdentificarCodigo />
                </AccesoControlIngreso>
              }
            />

            <Route
              path="/ingreso/identificar-qr"
              element={
                <AccesoControlIngreso>
                  <IdentificarQr />
                </AccesoControlIngreso>
              }
            />

            <Route
              path="/ingreso/ingresos-registrados"
              element={
                <AccesoConsultasIngreso>
                  <IngresosRegistrados />
                </AccesoConsultasIngreso>
              }
            />

            <Route
              path="/ingreso/estudiantes-pendientes"
              element={
                <AccesoConsultasIngreso>
                  <EstudiantesPendientes />
                </AccesoConsultasIngreso>
              }
            />

            <Route
              path="/ingreso/intentos-no-autorizados"
              element={
                <AccesoControlIngreso>
                  <IntentosNoAutorizados />
                </AccesoControlIngreso>
              }
            />

            <Route
              path="/expulsiones"
              element={
                <AccesoSoloAdministradorExpulsiones>
                  <Expulsiones />
                </AccesoSoloAdministradorExpulsiones>
              }
            />

            {/* AUDITORIA */}

            <Route
              path="/reportes"
              element={
                <AccesoReportes>
                  <ReportesAsistencia />
                </AccesoReportes>
              }
            />

            <Route
              path="/auditoria"
              element={
                <ProtectedPermission permiso="VER_AUDITORIA">
                  <Auditoria />
                </ProtectedPermission>
              }
            />
          </Route>

          {/* RUTA NO EXISTENTE */}

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
