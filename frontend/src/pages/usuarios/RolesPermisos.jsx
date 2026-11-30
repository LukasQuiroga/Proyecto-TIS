import { useEffect, useState } from "react";
import "./RolesPermisos.css";
import { obtenerRoles, obtenerPermisos, actualizarPermisosRol,
  crearRol as crearRolServicio,
  eliminarRol as eliminarRolServicio,
  obtenerUsoRol
} from "../../services/rolService";

const ROLES_SISTEMA = new Set([
  "ADMINISTRADOR",
  "DOCENTE",
  "ESTUDIANTE",
]);
const PERMISO_ADMINISTRAR_ROLES = "GESTIONAR_ROLES";
const PERMISO_CONTROL_INGRESO = "CONTROL_INGRESO";

function idsPermisosDelRol(rol) {
    return (rol?.permisos || [])
        .filter((permiso) => !(
            rol?.nombre?.trim().toUpperCase() === "ADMINISTRADOR" &&
            permiso.nombrePermiso === PERMISO_CONTROL_INGRESO
        ))
        .map((permiso) => permiso.idPermiso);
}

function RolesPermisos() {

    const [roles, setRoles] = useState([]);
    const [rolSeleccionado, setRolSeleccionado] = useState(null);
    const nombreRol = rolSeleccionado?.nombre?.trim().toUpperCase();
    const esAdministrador = nombreRol === "ADMINISTRADOR";
    const [permisos, setPermisos] = useState([]);
    const [permisosSeleccionados, setPermisosSeleccionados] = useState([]);
    const permisosPermitidos = rolSeleccionado ? permisos : [];

    useEffect(() => {
        const cargarDatos = async () => {
            try {
                const [
                    respuestaRoles,
                    respuestaPermisos
                ] = await Promise.all([
                    obtenerRoles(),
                    obtenerPermisos()
                ]);


                const rolesAdaptados = respuestaRoles.data.map((rol) => ({
                    id: rol.idRol,
                    nombre: rol.nombreRol,
                    descripcion: rol.descripcionRol,
                    permisos: rol.permisos || []
                }));

                const permisosPorId = new Map();
                const permisosCatalogo = Array.isArray(respuestaPermisos.data)
                    ? respuestaPermisos.data
                    : [];
                const permisosAsignados = rolesAdaptados.flatMap((rol) => rol.permisos);

                [...permisosCatalogo, ...permisosAsignados].forEach((permiso) => {
                    if (permiso?.idPermiso != null) {
                        permisosPorId.set(permiso.idPermiso, permiso);
                    }
                });

                setPermisos(
                    [...permisosPorId.values()].sort((a, b) =>
                        (a.descripcion || a.nombrePermiso || "").localeCompare(
                            b.descripcion || b.nombrePermiso || "",
                            "es"
                        )
                    )
                );
                setRoles(rolesAdaptados);
            } catch(error) {
                console.error(
                    "Error al cargar roles:",
                    error
                );
            }
        };
        cargarDatos();

    }, []);


    const [modalNuevoRol, setModalNuevoRol] = useState(false);

    const [nuevoRol, setNuevoRol] = useState({
    nombre: "",
    descripcion: "",
    permisos: []
    });

    const [procesandoCrearRol, setProcesandoCrearRol] = useState(false);

    const [mostrarExito, setMostrarExito] = useState(false);
    const [guardandoPermisos, setGuardandoPermisos] = useState(false);
    const [mostrarExitoPermisos, setMostrarExitoPermisos] = useState(false);
    const [mostrarError, setMostrarError] = useState(false);
    const [mensajeError, setMensajeError] = useState("");
    const [confirmarEliminacion, setConfirmarEliminacion] = useState(false);
    const [eliminandoRol, setEliminandoRol] = useState(false);
    const [consultandoUsuariosRol, setConsultandoUsuariosRol] = useState(false);
    const [cantidadUsuariosRol, setCantidadUsuariosRol] = useState(0);
    const [estrategiaEliminacion, setEstrategiaEliminacion] = useState("");
    const [rolDestinoId, setRolDestinoId] = useState("");
    const [mostrarExitoEliminacion, setMostrarExitoEliminacion] = useState(false);
    const [mensajeExitoEliminacion, setMensajeExitoEliminacion] = useState("");
    const rolProtegido = ROLES_SISTEMA.has(
        rolSeleccionado?.nombre?.trim().toUpperCase()
    );
  
    const abrirModalNuevoRol = () => {

    setNuevoRol({
        nombre: "",
        descripcion: "",
        permisos: []
    });

    setModalNuevoRol(true);

    };


    const cerrarModalNuevoRol = () => {

    setModalNuevoRol(false);

    };


    const cambiarPermisoNuevoRol = (permiso) => {

    const permisosActualizados =
            nuevoRol.permisos.includes(
                permiso.idPermiso
            )

            ?
            nuevoRol.permisos.filter(
                (item) =>
                item !== permiso.idPermiso
            )

            :
            [
                ...nuevoRol.permisos,
                permiso.idPermiso
            ];
        setNuevoRol({
            ...nuevoRol,
            permisos: permisosActualizados
        });
    };

    const seleccionarTodosLosPermisos = () => {
        setPermisosSeleccionados(
            permisosPermitidos
                .filter((permiso) => !(
                    esAdministrador &&
                    permiso.nombrePermiso === PERMISO_CONTROL_INGRESO
                ))
                .map((permiso) => permiso.idPermiso),
        );
    };

    const deseleccionarTodosLosPermisos = () => {
        setPermisosSeleccionados(
            esAdministrador
                ? permisos
                    .filter((permiso) => permiso.nombrePermiso === PERMISO_ADMINISTRAR_ROLES)
                    .map((permiso) => permiso.idPermiso)
                : [],
        );
    };

    const crearRol = async () => {
        const nombreNormalizado = nuevoRol.nombre.trim().toLowerCase();
        if (roles.some((rol) => rol.nombre.trim().toLowerCase() === nombreNormalizado)) {
            setMensajeError(
                "Ya existe un rol con ese nombre, aunque cambies mayúsculas o minúsculas."
            );
            setMostrarError(true);
            return;
        }

        if (nuevoRol.permisos.length === 0) {
            setMensajeError(
                "Debe asignar al menos un permiso al nuevo rol."
            );
            setMostrarError(true);
            return;
        }
        try {
            setProcesandoCrearRol(true);

            const respuesta = await crearRolServicio({

                nombreRol: nuevoRol.nombre.trim(),
                descripcionRol: nuevoRol.descripcion,
                permisos: nuevoRol.permisos

            });

            const rolCreado = {

                id: respuesta.data.idRol,
                nombre: respuesta.data.nombreRol,
                descripcion: respuesta.data.descripcionRol,
                permisos: respuesta.data.permisos

            };

            setRoles([
                ...roles,
                rolCreado
            ]);

            setMostrarExito(true);
            cerrarModalNuevoRol();

        } catch(error) {

            const detalleError = error.response?.data;
            const mensaje = typeof detalleError === "string"
                ? detalleError
                : detalleError?.errores?.[0]?.mensaje || "No se pudo crear el rol.";

            setMensajeError(mensaje);
            setMostrarError(true);

        } finally {
            setProcesandoCrearRol(false);
        }

    };

    const guardarPermisos = async () => {
        if (
            esAdministrador &&
            !permisosSeleccionados.some((id) =>
                permisos.some((permiso) =>
                    permiso.idPermiso === id &&
                    permiso.nombrePermiso === PERMISO_ADMINISTRAR_ROLES
                )
            )
        ) {
            setMensajeError(
                "El rol ADMINISTRADOR debe conservar el permiso para gestionar roles y permisos."
            );
            setMostrarError(true);
            return;
        }
        const idsParaGuardar = esAdministrador
            ? permisosSeleccionados.filter((id) =>
                permisos.some((permiso) =>
                    permiso.idPermiso === id &&
                    permiso.nombrePermiso !== PERMISO_CONTROL_INGRESO
                )
            )
            : permisosSeleccionados;
        try {
            setGuardandoPermisos(true);
            await actualizarPermisosRol(
                rolSeleccionado.id,
                idsParaGuardar
            );

            const respuesta = await obtenerRoles();

            const rolesAdaptados = respuesta.data.map((rol) => ({
                id: rol.idRol,
                nombre: rol.nombreRol,
                descripcion: rol.descripcionRol,
                permisos: rol.permisos || []
            }));

            setRoles(rolesAdaptados);

            const rolActualizado =
                rolesAdaptados.find(
                    rol =>
                    rol.id === rolSeleccionado.id
                );

            setRolSeleccionado(
                rolActualizado
            );
            setMostrarExitoPermisos(true);

        } catch(error) {

           const mensaje =
                error.response?.data ||
                "No se pudieron actualizar los permisos del rol";
            setMensajeError(mensaje);
            setMostrarError(true);

        } finally {
            setGuardandoPermisos(false);
        }

    };

    const prepararEliminacionRol = async () => {
        if (!rolSeleccionado || rolProtegido) return;

        try {
            setConsultandoUsuariosRol(true);
            const respuesta = await obtenerUsoRol(rolSeleccionado.id);
            const cantidad = respuesta.data.cantidadUsuarios || 0;
            setCantidadUsuariosRol(cantidad);
            setEstrategiaEliminacion("");
            setRolDestinoId("");
            if (cantidad === 0) {
                await eliminarRolSeleccionado(cantidad);
            } else {
                setConfirmarEliminacion(true);
            }
        } catch (error) {
            const detalleError = error.response?.data;
            setMensajeError(
                typeof detalleError === "string"
                    ? detalleError
                    : "No se pudo consultar cuántos usuarios tiene el rol."
            );
            setMostrarError(true);
        } finally {
            setConsultandoUsuariosRol(false);
        }
    };

    const eliminarRolSeleccionado = async (cantidadUsuarios = cantidadUsuariosRol) => {
        if (!rolSeleccionado || rolProtegido) return;
        if (cantidadUsuarios > 0 && !estrategiaEliminacion) return;
        if (
            estrategiaEliminacion === "REASIGNAR_USUARIOS" &&
            !rolDestinoId
        ) return;

        try {
            setEliminandoRol(true);
            const parametros = cantidadUsuarios > 0
                ? {
                    accion: estrategiaEliminacion,
                    ...(estrategiaEliminacion === "REASIGNAR_USUARIOS"
                        ? { rolDestinoId }
                        : {}),
                }
                : undefined;
            await eliminarRolServicio(rolSeleccionado.id, parametros);
            setRoles((rolesActuales) =>
                rolesActuales.filter((rol) => rol.id !== rolSeleccionado.id)
            );
            setRolSeleccionado(null);
            setPermisosSeleccionados([]);
            setConfirmarEliminacion(false);
            setMensajeExitoEliminacion(
                cantidadUsuarios === 0
                    ? "El rol se eliminó correctamente."
                    : estrategiaEliminacion === "ELIMINAR_USUARIOS"
                      ? `Se eliminaron ${cantidadUsuarios} usuarios junto con el rol.`
                      : `Se reasignaron ${cantidadUsuarios} usuarios al rol seleccionado y se eliminó el rol anterior.`
            );
            setMostrarExitoEliminacion(true);
        } catch (error) {
            setConfirmarEliminacion(false);
            const detalleError = error.response?.data;
            setMensajeError(
                typeof detalleError === "string"
                    ? detalleError
                    : "No se pudo eliminar el rol."
            );
            setMostrarError(true);
        } finally {
            setEliminandoRol(false);
        }
    };
    
  return (
    <div className="roles-permisos">

      <div className="roles-permisos-header">
        <h1>Roles y Permisos</h1>
        <p>Gestione los roles del sistema y los permisos asociados a cada uno.</p>
      </div>

            <div className="roles-permisos-contenido">

                <section className="lista-roles">

                    <div className="lista-roles-titulo">

                        <h2>
                            Lista de Roles
                        </h2>

                        <div className="acciones-roles">
                            <button
                                type="button"
                                onClick={abrirModalNuevoRol}
                            >
                                + Nuevo rol
                            </button>
                            <button
                                type="button"
                                className="boton-eliminar-rol"
                                onClick={prepararEliminacionRol}
                                disabled={
                                    !rolSeleccionado ||
                                    rolProtegido ||
                                    eliminandoRol ||
                                    consultandoUsuariosRol
                                }
                                title={
                                    !rolSeleccionado
                                        ? "Selecciona un rol personalizado"
                                        : rolProtegido
                                          ? "Los roles base del sistema no se pueden eliminar"
                                          : "Eliminar el rol seleccionado"
                                }
                            >
                                {consultandoUsuariosRol ? "Consultando..." : "Eliminar rol"}
                            </button>
                        </div>

                    </div>


                    <div className="tabla-roles-scroll">

                        <table>
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Nombre del rol</th>
                                    <th>Descripción</th>
                                </tr>
                            </thead>

                            <tbody>
                                {
                                    roles.length > 0 ? (
                                        roles.map((rol) => (
                                            <tr
                                                key={rol.id}
                                                onClick={() => {
                                                    setRolSeleccionado(rol);

                                                    setPermisosSeleccionados(
                                                        idsPermisosDelRol(rol)
                                                    );

                                                }}
                                            >
                                                <td>
                                                    {rol.id}
                                                </td>
                                                <td>
                                                    {rol.nombre}
                                                </td>
                                                <td>
                                                    {rol.descripcion}
                                                </td>
                                            </tr>
                                        ))

                                    ) : (

                                        <tr>
                                            <td
                                                colSpan="3"
                                                className="sin-datos"
                                            >

                                                <div>

                                                    <p>
                                                        No existen roles registrados
                                                    </p>
                                                    <span>
                                                        Los roles disponibles aparecerán cuando sean registrados en el sistema.
                                                    </span>
                                                </div>
                                            </td>
                                        </tr>
                                    )
                                }
                            </tbody>
                        </table>

                    </div>
                </section>

                <section className="panel-permisos">

                    <h2>
                        Permisos del rol
                    </h2>

                    {rolSeleccionado && (
                        <p className="rol-seleccionado">
                            {rolSeleccionado.nombre}
                        </p>
                    )}

                    {rolSeleccionado && (
                        <div className="acciones-permisos">
                            <button
                                type="button"
                                onClick={seleccionarTodosLosPermisos}
                            >
                                Seleccionar todos
                            </button>

                            <button
                                type="button"
                                onClick={deseleccionarTodosLosPermisos}
                            >
                                Deseleccionar todos
                            </button>
                        </div>
                    )}
        
                    <div className="lista-permisos">
                        {
                            rolSeleccionado ? (

                                permisosPermitidos.map((permiso) => (

                                    <label
                                        key={permiso.idPermiso}
                                    >

                                        <input
                                            type="checkbox"
                                            checked={
                                                permisosSeleccionados.includes(
                                                    permiso.idPermiso
                                                )
                                            }
                                            disabled={
                                                esAdministrador &&
                                                (
                                                    permiso.nombrePermiso ===
                                                        PERMISO_ADMINISTRAR_ROLES ||
                                                    permiso.nombrePermiso ===
                                                        PERMISO_CONTROL_INGRESO
                                                )
                                            }
                                            onChange={() => {

                                                if(
                                                    permisosSeleccionados.includes(
                                                        permiso.idPermiso
                                                    )
                                                ){

                                                    setPermisosSeleccionados(
                                                        permisosSeleccionados.filter(
                                                            id => id !== permiso.idPermiso
                                                        )
                                                    );

                                                }else{

                                                    setPermisosSeleccionados([
                                                        ...permisosSeleccionados,
                                                        permiso.idPermiso
                                                    ]);

                                                }

                                            }}
                                        />

                                        {permiso.descripcion}

                                    </label>

                                ))

                            ) : (

                                <p className="mensaje-permisos">
                                    Seleccione un rol para visualizar sus permisos.
                                </p>

                            )
                        }

                    </div>
                    
                    {
                        rolSeleccionado && (
                            <div className="acciones">
                                <button
                                    className="cancelar"
                                    disabled={!rolSeleccionado}
                                    onClick={() => {
                                        setPermisosSeleccionados(
                                        idsPermisosDelRol(rolSeleccionado),
                                        );
                                    }}
                                    >
                                    Cancelar
                                </button>

                                <button
                                    className="guardar"
                                    disabled={!rolSeleccionado || guardandoPermisos}
                                    onClick={guardarPermisos}
                                >
                                    {
                                        guardandoPermisos
                                        ? "Guardando..."
                                        : "Guardar modificaciones"
                                    }
                                </button>
                            </div>
                        )
                    }
                </section>
            </div>

      {
        modalNuevoRol && (

          <div className="modal-fondo">

            <div className="modal-contenedor">

              <h2>
                Crear nuevo rol
              </h2>


              <div className="modal-campo">

                <label>
                  Nombre del rol
                </label>

                <input
                    type="text"
                    value={nuevoRol.nombre}
                    maxLength={50}
                    onChange={(e) => {
                        const valor = e.target.value.replace(
                            /[^a-zA-ZáéíóúÁÉÍÓÚñÑ ]/g,
                            ""
                        );
                        setNuevoRol({
                            ...nuevoRol,
                            nombre: valor
                        });
                    }}
                />

              </div>


              <div className="modal-campo">

                <label>
                  Descripción
                </label>

                <textarea
                  value={nuevoRol.descripcion}
                  onChange={(e) =>
                    setNuevoRol({
                      ...nuevoRol,
                      descripcion: e.target.value
                    })
                  }
                />

              </div>


                <div className="modal-permisos">
                    <label>Permisos</label>

                    <div className="permisosModalScroll">
                        {permisos.map((permiso) => (
                        <label
                            key={permiso.idPermiso}
                            className="permiso-checkbox"
                        >
                            <input
                            type="checkbox"
                            checked={nuevoRol.permisos.includes(permiso.idPermiso)}
                            onChange={() => cambiarPermisoNuevoRol(permiso)}
                            />

                            {permiso.descripcion}
                        </label>
                        ))}
                    </div>
                </div>


              <div className="modal-acciones">

                <button
                  className="cancelar"
                  onClick={cerrarModalNuevoRol}
                >
                  Cancelar
                </button>


                <button
                    className="guardar"
                    onClick={crearRol}
                    disabled={
                        procesandoCrearRol ||
                        !nuevoRol.nombre ||
                        !nuevoRol.descripcion
                    }
                    >
                    {
                        procesandoCrearRol
                        ? "Creando..."
                        : "Crear rol"
                    }
                    </button>

              </div>

            </div>

          </div>

        )     
      }

      {
        mostrarExito && (

            <div className="modal-fondo">

            <div className="modal-exito">

                <div className="icono-exito">
                    ✓
                </div>

                <h2>
                    Registro exitoso
                </h2>

                <button
                    className="guardar"
                    onClick={() => setMostrarExito(false)}
                    >
                    Aceptar
                </button>

            </div>

            </div>

        )
       }

      {confirmarEliminacion && rolSeleccionado && (
        <div className="modal-fondo">
          <div className="modal-contenedor modal-confirmacion-rol" role="dialog" aria-modal="true">
            <h2>Eliminar rol</h2>
            {cantidadUsuariosRol === 0 ? (
              <p>
                El rol <strong>{rolSeleccionado.nombre}</strong> no tiene usuarios
                asignados. ¿Deseas eliminarlo?
              </p>
            ) : (
              <>
                <p>
                  El rol <strong>{rolSeleccionado.nombre}</strong> tiene{" "}
                  <strong>{cantidadUsuariosRol}</strong> usuarios. Elige qué hacer
                  con esas cuentas antes de eliminar el rol.
                </p>
                <label className="opcion-eliminacion-rol">
                  <input
                    type="radio"
                    name="estrategia-eliminacion-rol"
                    value="ELIMINAR_USUARIOS"
                    checked={estrategiaEliminacion === "ELIMINAR_USUARIOS"}
                    onChange={(evento) => setEstrategiaEliminacion(evento.target.value)}
                  />
                  <span>
                    <strong>Eliminar todos los usuarios del rol</strong>
                    <small>Las cuentas se borrarán permanentemente.</small>
                  </span>
                </label>
                <label className="opcion-eliminacion-rol">
                  <input
                    type="radio"
                    name="estrategia-eliminacion-rol"
                    value="REASIGNAR_USUARIOS"
                    checked={estrategiaEliminacion === "REASIGNAR_USUARIOS"}
                    onChange={(evento) => setEstrategiaEliminacion(evento.target.value)}
                  />
                  <span>
                    <strong>Cambiar los usuarios a otro rol</strong>
                    <small>Conservarán sus cuentas y recibirán los permisos del rol destino.</small>
                  </span>
                </label>
                {estrategiaEliminacion === "REASIGNAR_USUARIOS" && (
                  <label className="campo-rol-destino">
                    Rol existente
                    <select
                      value={rolDestinoId}
                      onChange={(evento) => setRolDestinoId(evento.target.value)}
                    >
                      <option value="">Selecciona un rol</option>
                      {roles
                        .filter((rol) => rol.id !== rolSeleccionado.id)
                        .map((rol) => (
                          <option key={rol.id} value={rol.id}>
                            {rol.nombre}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                {estrategiaEliminacion === "ELIMINAR_USUARIOS" && (
                  <p className="aviso-borrado-usuarios">
                    Algunos registros académicos o de historial pueden impedir el
                    borrado. Si ocurre, la operación completa se revertirá y podrás
                    volver a elegir la reasignación.
                  </p>
                )}
              </>
            )}
            <div className="modal-acciones">
              <button
                type="button"
                className="cancelar"
                onClick={() => setConfirmarEliminacion(false)}
                disabled={eliminandoRol}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="boton-confirmar-eliminar"
                onClick={eliminarRolSeleccionado}
                disabled={
                    eliminandoRol ||
                    (cantidadUsuariosRol > 0 && !estrategiaEliminacion) ||
                    (estrategiaEliminacion === "REASIGNAR_USUARIOS" && !rolDestinoId)
                }
              >
                {eliminandoRol ? "Eliminando..." : "Eliminar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {mostrarExitoEliminacion && (
        <div className="modal-fondo">
          <div className="modal-exito">
            <div className="icono-exito">✓</div>
            <h2>Rol eliminado</h2>
            <p>{mensajeExitoEliminacion}</p>
            <button
              type="button"
              className="guardar"
              onClick={() => setMostrarExitoEliminacion(false)}
            >
              Aceptar
            </button>
          </div>
        </div>
      )}
       {
            mostrarExitoPermisos && (

                <div className="modal-fondo">

                    <div className="modal-exito">

                        <div className="icono-exito">
                            ✓
                        </div>


                        <h2>
                            Modificación exitosa
                        </h2>


                        <p>
                            Los permisos del rol fueron actualizados correctamente.
                        </p>


                        <button
                            className="guardar"
                            onClick={() =>
                                setMostrarExitoPermisos(false)
                            }
                        >
                            Aceptar
                        </button>

                    </div>

                </div>

            )
        }

        {
            mostrarError && (
                <div className="modal-fondo">
                    <div className="modal-error">
                        <div className="icono-error">
                            !
                        </div>
                        <h2>
                            Validación
                        </h2>
                        <p>
                            {mensajeError}
                        </p>
                        <button
                            className="guardar"
                            onClick={() => setMostrarError(false)}
                        >
                            Aceptar
                        </button>
                    </div>
                </div>
            )
        }
    </div>
  );
}

export default RolesPermisos;
