import { useEffect, useRef, useState } from "react";
import { FiX, FiSave, FiTrash2, FiPlus } from "react-icons/fi";
import {
  editarAsignatura,
  eliminarAsignatura,
  obtenerEdicionAsignatura,
} from "../../services/asignaturaService";
import { invalidarCacheExamen } from "../../offline/cacheApi";
import "./GestionAsignatura.css";

function mensaje(error) {
  const data = error.response?.data;
  return (
    data?.mensaje ||
    data?.detail ||
    data?.message ||
    "No se pudo completar la operación. Revise la conexión y vuelva a intentarlo."
  );
}

export default function GestionAsignatura({
  asignatura,
  eliminar,
  cerrar,
  confirmar,
}) {
  const dialogo = useRef(null);
  const [info, setInfo] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [nuevos, setNuevos] = useState([]);
  const consecutivo = useRef(0);
  const [guardando, setGuardando] = useState(false);
  const id = asignatura.idAsignatura;

  useEffect(() => {
    const modal = dialogo.current;
    modal.showModal();
    let vigente = true;
    if (!eliminar) {
      obtenerEdicionAsignatura(id)
        .then(({ data }) => {
          if (!vigente) return;
          const { asignatura: a, grupos } = data.datos;
          setInfo(data);
          setForm({
            nombre: a.nombreAsignatura,
            codigo: a.codigoAsignatura,
            semestre: a.semestre,
            descripcion: a.descripcion || "",
            activo: a.activo,
            docentes: Object.fromEntries(
              grupos.map((g) => [g.idMateria, g.idDocente]),
            ),
          });
        })
        .catch((e) => {
          if (vigente) setError(mensaje(e));
        });
    }
    return () => {
      vigente = false;
      modal.close();
    };
  }, [id, eliminar]);

  function agregarGrupo() {
    const clave = ++consecutivo.current;
    setNuevos((lista) => [...lista, { clave, grupo: "", idDocente: "" }]);
    requestAnimationFrame(() =>
      dialogo.current?.querySelector("#ga-grupo-" + clave)?.focus(),
    );
  }

  function actualizarGrupo(clave, cambios) {
    setNuevos((lista) =>
      lista.map((g) => (g.clave === clave ? { ...g, ...cambios } : g)),
    );
    setError("");
  }

  async function guardar(e) {
    e.preventDefault();
    if (guardando) return;
    if (!eliminar) {
      const nombres = new Set(
        info.datos.grupos.map((g) => g.grupo.trim().toUpperCase()),
      );
      for (const { grupo } of nuevos) {
        if (nombres.has(grupo)) {
          setError("El grupo " + grupo + " ya existe o está repetido.");
          return;
        }
        nombres.add(grupo);
      }
    }
    setError("");
    setGuardando(true);
    try {
      const respuesta = eliminar
        ? await eliminarAsignatura(id)
        : await editarAsignatura(id, {
            ...form,
            gruposNuevos: nuevos.map(({ grupo, idDocente }) => ({
              grupo,
              idDocente: Number(idDocente),
            })),
            nombre: form.nombre.trim(),
            semestre: Number(form.semestre),
          });
      await invalidarCacheExamen(respuesta.data);
      confirmar();
    } catch (err) {
      setError(mensaje(err));
      setGuardando(false);
    }
  }

  const datos = info?.datos;
  const carreras = datos?.asignatura.carreras ?? [];
  const actualizar = (cambios) =>
    setForm((actual) => ({ ...actual, ...cambios }));
  return (
    <dialog
      ref={dialogo}
      className="gestion-asig"
      aria-labelledby="gestion-asig-titulo"
      onCancel={(e) => {
        e.preventDefault();
        if (!guardando) cerrar();
      }}
    >
      <form onSubmit={guardar}>
        <header>
          <h2 id="gestion-asig-titulo">
            {eliminar ? "Eliminar asignatura" : "Editar asignatura"}
          </h2>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={cerrar}
            disabled={guardando}
          >
            <FiX />
          </button>
        </header>
        <section>
          {eliminar ? (
            <>
              <p>
                ¿Eliminar{" "}
                <strong>
                  {asignatura.nombreAsignatura} · {asignatura.codigoAsignatura}
                </strong>
                ?
              </p>
              <p>
                Se ocultarán todos sus grupos, exámenes e historiales. Los
                códigos QR dejarán de funcionar. Los datos se conservarán y la
                eliminación quedará en auditoría.
              </p>
            </>
          ) : !form ? (
            !error && <p>Cargando asignatura…</p>
          ) : (
            <>
              <div className="ga-campos">
                <label>
                  Código
                  <input
                    required
                    maxLength={30}
                    disabled={datos.conHistorial}
                    value={form.codigo}
                    onChange={(e) => actualizar({ codigo: e.target.value })}
                  />
                </label>
                <label>
                  Nombre
                  <input
                    required
                    minLength={3}
                    maxLength={120}
                    disabled={datos.conHistorial}
                    value={form.nombre}
                    onChange={(e) => actualizar({ nombre: e.target.value })}
                  />
                </label>
                <label>
                  Semestre
                  <input
                    required
                    type="number"
                    min="1"
                    max="10"
                    disabled={datos.conHistorial}
                    value={form.semestre}
                    onChange={(e) => actualizar({ semestre: e.target.value })}
                  />
                </label>
                <label>
                  Estado
                  <select
                    disabled={datos.examenPendiente}
                    value={String(form.activo)}
                    onChange={(e) =>
                      actualizar({ activo: e.target.value === "true" })
                    }
                  >
                    <option value="true">Activa</option>
                    <option value="false">Inactiva</option>
                  </select>
                </label>
              </div>
              <label>
                Descripción
                <textarea
                  rows="2"
                  value={form.descripcion}
                  onChange={(e) => actualizar({ descripcion: e.target.value })}
                />
              </label>
              {carreras.length > 0 && (
                <div role="group" aria-labelledby="ga-titulo-carreras">
                  <h3 id="ga-titulo-carreras" className="ga-titulo">
                    Carreras <span>{carreras.length}</span>
                  </h3>
                  <ul className="ga-carreras">
                    {carreras.map((nombre) => (
                      <li key={nombre}>{nombre}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div role="group" aria-labelledby="ga-titulo-grupos">
                <h3 id="ga-titulo-grupos" className="ga-titulo">
                  Docentes por grupo
                  <span>{datos.grupos.length + nuevos.length}</span>
                </h3>
                <div className="ga-grupos">
                  {datos.grupos.map((g) => (
                    <label key={g.idMateria}>
                      Grupo {g.grupo}
                      <select
                        required
                        value={form.docentes[g.idMateria]}
                        onChange={(e) =>
                          actualizar({
                            docentes: {
                              ...form.docentes,
                              [g.idMateria]: Number(e.target.value),
                            },
                          })
                        }
                      >
                        {!info.docentes.some(
                          (d) => d.idUsuario === g.idDocente,
                        ) && (
                          <option value={g.idDocente}>
                            {g.nombreDocente} (actual)
                          </option>
                        )}
                        {info.docentes.map((d) => (
                          <option key={d.idUsuario} value={d.idUsuario}>
                            {d.nombreCompleto}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </div>
              {nuevos.map(({ clave, grupo, idDocente }) => (
                <div className="ga-grupo-nuevo" key={clave}>
                  <label>
                    Nuevo grupo
                    <input
                      id={"ga-grupo-" + clave}
                      required
                      maxLength={20}
                      pattern="[A-Z0-9]{1,20}"
                      title="Use solo letras y números, sin espacios"
                      placeholder="Ej. 1B"
                      disabled={guardando}
                      value={grupo}
                      onChange={(e) =>
                        actualizarGrupo(clave, {
                          grupo: e.target.value.toUpperCase(),
                        })
                      }
                    />
                  </label>
                  <label>
                    Docente responsable
                    <select
                      required
                      disabled={guardando}
                      value={idDocente}
                      onChange={(e) =>
                        actualizarGrupo(clave, { idDocente: e.target.value })
                      }
                    >
                      <option value="">Seleccione un docente</option>
                      {info.docentes.map((d) => (
                        <option key={d.idUsuario} value={d.idUsuario}>
                          {d.nombreCompleto}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    aria-label={"Quitar grupo nuevo " + grupo}
                    title="Quitar grupo nuevo"
                    disabled={guardando}
                    onClick={() => {
                      setNuevos((lista) =>
                        lista.filter((g) => g.clave !== clave),
                      );
                      setError("");
                    }}
                  >
                    <FiX />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="ga-agregar-grupo"
                onClick={agregarGrupo}
                disabled={guardando || !info.docentes.length}
              >
                <FiPlus /> Agregar grupo
              </button>
              {!info.docentes.length && (
                <small>No hay docentes disponibles para asignar.</small>
              )}
              {datos.grupos.some(
                (g) => form.docentes[g.idMateria] !== g.idDocente,
              ) && (
                <p className="ga-nota">
                  El nuevo docente asumirá los exámenes del grupo, incluidos los
                  que están en curso. Se conservarán los responsables de los
                  registros anteriores.
                </p>
              )}
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </section>
        <footer>
          <button type="button" onClick={cerrar} disabled={guardando}>
            Cancelar
          </button>
          <button
            type="submit"
            className={eliminar ? "ga-eliminar" : "ga-guardar"}
            disabled={guardando || (!eliminar && !form)}
          >
            {eliminar ? <FiTrash2 /> : <FiSave />}
            {guardando
              ? "Procesando…"
              : eliminar
                ? "Eliminar asignatura"
                : "Guardar cambios"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
