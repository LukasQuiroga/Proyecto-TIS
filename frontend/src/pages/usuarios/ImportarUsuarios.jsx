import { normalizar, usaCorreoInstitucional, correoInstitucional, COLUMNAS_ARCHIVO, validarFilaLocal, combinarValidaciones, leerUsuariosCSV, erroresDeCampo } from "./usuariosCsv.js";
import "./ImportarUsuarios.css";

import {
    useMemo,
    useRef,
    useState
} from "react";

import {
    useNavigate
} from "react-router-dom";

import {
    FiFileText,
    FiUpload,
    FiDownload,
    FiSearch,
    FiDatabase,
    FiUsers,
    FiCheckCircle,
    FiXCircle,
    FiChevronRight
} from "react-icons/fi";

import {
    analizarImportacion,
    importarUsuarios
} from "../../services/usuarioService";

import {
    useAuth
} from "../../context/useAuth";


const NOMBRES = [
    "María", "Carla", "Jorge", "Luis", "Ana",
    "Rodrigo", "Paola", "Diego", "Valeria", "Cristhian",
    "Gabriela", "Marco", "Daniela", "Iván", "Natalia",
    "Sergio", "Andrea", "Miguel", "Katherine", "Ramiro"
];

const APELLIDOS = [
    "Mamani", "Quispe", "Flores", "Rojas", "Gutiérrez",
    "Chávez", "Vacaflor", "Salinas", "Ballesteros", "Heredia",
    "Torrico", "Zambrana", "Mercado", "Roca", "Fernández",
    "Aguirre", "Céspedes", "Montaño", "Peña", "Ríos"
];

const CARRERAS = [
    "Ingeniería de Sistemas",
    "Ingeniería Informática",
    "Ingeniería Industrial",
    "Ingeniería Civil",
    "Ingeniería Electromecánica",
    "Ingeniería Mecánica",
    "Lic. en Administración",
    "Lic. en Contaduría Pública",
    "Medicina",
    "Derecho",
    "Arquitectura",
    "Enfermería"
];

const OBSERVACIONES_INVALIDAS = [
    "Código inválido",
    "Correo electrónico inválido",
    "Rol no válido"
];

const FILAS_INVALIDAS = [4, 17, 33, 52, 88];

const ROL_POR_INDEX = (i) => {
    if (i % 91 === 0) return "Administrador";
    if (i % 37 === 0) return "Docente";
    return "Estudiante";
};

const textoCarreras = (carreras) => {

    if(Array.isArray(carreras)){

        return carreras.join(", ");

    }

    return carreras || "";

};


function generarUsuariosDemo(){

    const filas = [];

    for (let i = 1; i <= 129; i++) {

        const indice = i - 1;

        const nombre =
            NOMBRES[indice % NOMBRES.length];

        const apellido1 =
            APELLIDOS[(indice * 3) % APELLIDOS.length];

        const apellido2 =
            APELLIDOS[(indice * 7) % APELLIDOS.length];

        const rol = ROL_POR_INDEX(indice);

        const invalido =
            FILAS_INVALIDAS.includes(indice);

        const estado =
            invalido ? "Inválido" : "Activo";

        const esEstudiante =
            usaCorreoInstitucional(rol);

        const codigo =
            esEstudiante
                ? "2020" +
                  String(100 + indice)
                : "";

        filas.push({
            fila: i,
            nombres: nombre,
            apellidos:
                apellido1 + " " + apellido2,
            correo: esEstudiante
                ? correoInstitucional(codigo)
                : `${normalizar(nombre)}.${normalizar(apellido1)}${indice + 1}@example.com`,
            rol,
            estado,
            codigoSis: codigo,
            carreras:
                esEstudiante
                    ? CARRERAS[indice % CARRERAS.length]
                    : "",
            observaciones:
                invalido
                    ? OBSERVACIONES_INVALIDAS[
                          FILAS_INVALIDAS.indexOf(indice) % OBSERVACIONES_INVALIDAS.length
                      ]
                    : ""
        });

    }

    return filas;

}


const DATOS_EJEMPLO = [
    {
        nombres: "María",
        apellidos: "Quispe Mamani",
        correo: "",
        rol: "Estudiante",
        estado: "Activo",
        codigo: "20200001",
        carreras: "Ingeniería de Sistemas"
    },
    {
        nombres: "Jorge",
        apellidos: "Flores Rojas",
        correo: "",
        rol: "Estudiante",
        estado: "Activo",
        codigo: "20200002",
        carreras: "Ingeniería Electromecánica"
    }
];


const PASOS = [
    {
        numero: 1,
        titulo: "Cargar archivo",
        subtitulo: "Seleccione el CSV"
    },
    {
        numero: 2,
        titulo: "Revisar datos",
        subtitulo: "Valide la información"
    },
    {
        numero: 3,
        titulo: "Configurar",
        subtitulo: "Defina opciones"
    },
    {
        numero: 4,
        titulo: "Importar",
        subtitulo: "Registre los usuarios"
    }
];


const contarValidos = (filas) =>

    filas.filter(
        fila =>
            fila.estado === "Activo"
            || fila.estado === "Registrado"
    ).length;


const contarInvalidos = (filas) =>

    filas.filter(
        fila =>
            fila.estado === "Inválido"
    ).length;


const leerTexto = (archivo) =>

    new Promise((resolver,rechazar) => {

        const lector = new FileReader();

        lector.onload = () =>
            resolver(String(lector.result));

        lector.onerror = rechazar;

        lector.readAsText(archivo,"UTF-8");

    });


function CeldaUsuario({ fila, campo }) {
    const error = erroresDeCampo(fila, campo);
    const valor = campo === "carreras" ? textoCarreras(fila.carreras) : fila[campo];
    return (
        <td className={error ? "import-celda-error" : undefined} title={error || undefined}>
            {valor || (error ? "Sin dato" : "—")}
        </td>
    );
}

function ImportarUsuarios(){


    const navigate = useNavigate();

    const { usuario } = useAuth();

    const inputArchivo = useRef(null);


    const [archivo,setArchivo] = useState(null);

    const [arrastrando,setArrastrando] = useState(false);

    const [busqueda,setBusqueda] = useState("");

    const [filas,setFilas] = useState(
        () => generarUsuariosDemo()
    );

    const [filasCsv,setFilasCsv] = useState([]);

    const [estadoPorDefecto,setEstadoPorDefecto] =
        useState("Activo");

    const [pasoActivo,setPasoActivo] = useState(1);

    const [analizando,setAnalizando] = useState(false);

    const [importando,setImportando] = useState(false);

    const [importado,setImportado] = useState(false);

    const [mostrarExito,setMostrarExito] = useState(false);

    const [mensaje,setMensaje] = useState("");

    const [error,setError] = useState("");


    const validos =
        filas.filter(
            fila =>
                fila.estado === "Activo"
                || fila.estado === "Registrado"
        ).length;

    const conErrores =
        filas.filter(
            fila => fila.estado === "Inválido"
        ).length;

    const total = filas.length;


    const filasFiltradas = useMemo(
        () => {

            const texto =
                normalizar(busqueda);

            if(!texto){

                return filas;

            }

            return filas.filter(
                fila =>
                    [
                        fila.nombres,
                        fila.apellidos,
                        fila.correo,
                        fila.rol,
                        fila.codigoSis,
                        fila.carreras,
                        textoObservacion(
                            fila.observaciones
                        )
                    ].some(
                        campo =>
                            normalizar(campo).includes(texto)
                    )
            );

        },
        [filas,busqueda]
    );


    const descargarPlantilla = () => {

        const cabecera =
            "Nombres;Apellidos;Correo;Rol;Estado;" +
            "Código universitario;Carreras";

        const contenido = DATOS_EJEMPLO.map(
            fila => [

                fila.nombres,
                fila.apellidos,
                fila.correo,
                fila.rol,
                fila.estado,
                fila.codigo,
                fila.carreras

            ].map(
                valor =>
                    `"${valor}"`
            ).join(";")
        ).join("\n");

        const blob = new Blob(
            ["\uFEFF", cabecera, "\r\n", contenido],
            { type: "text/csv;charset=utf-8" }
        );

        const enlace =
            document.createElement("a");

        enlace.href =
            URL.createObjectURL(blob);

        enlace.download =
            "plantilla_usuarios.csv";

        enlace.click();

        URL.revokeObjectURL(enlace.href);

    };


    const prepararArchivo = async (archivoSeleccionado) => {

        if(!archivoSeleccionado){

            return;

        }

            setArchivo(null);
            setFilasCsv([]);
            setFilas([]);
            setPasoActivo(1);
            setImportado(false);
            setMostrarExito(false);
            setError("");
            setMensaje("");

        if(
            !archivoSeleccionado.name
                .toLowerCase()
                .endsWith(".csv")
        ){

            setError(
                "El archivo debe tener formato CSV"
            );

            return;

        }

        setError("");

        setMensaje("");

        setAnalizando(true);

        try {

            const texto =
                await leerTexto(archivoSeleccionado);

            const filasParseadas =
                leerUsuariosCSV(texto);

            if(filasParseadas.length === 0){

                setError(
                    "El archivo no contiene filas con datos"
                );

                return;

            }

            const respuesta =
                await analizarImportacion({
                    usuarios: filasParseadas,
                    estadoPorDefecto
                });

            const filasCombinadas =
                combinarValidaciones(
                    respuesta.data.filas,
                    filasParseadas
                );

            setArchivo(archivoSeleccionado);

            setFilasCsv(filasParseadas);

            setFilas(filasCombinadas);

            setPasoActivo(2);

            setMensaje(
                `Archivo analizado: ${
                    contarValidos(filasCombinadas)
                } ` +
                "usuarios válidos y " +
                `${
                    contarInvalidos(filasCombinadas)
                } con errores.`
            );

        }
        catch(err){

            console.error(
                "Error analizando archivo:",
                err
            );

            setError(
                err.response?.data?.mensaje
                || (
                    err.esFormatoCsv
                        ? err.message
                        : null
                )
                || "No se pudo analizar el archivo. " +
                "Verifique el formato CSV e intente nuevamente."
            );

        }
        finally{

            setAnalizando(false);

        }

    };


    const importar = async () => {

        if(!archivo || filasCsv.length === 0){

            setError(
                "Seleccione y analice un archivo CSV antes de importar"
            );

            return;

        }

        const filasImportables =
                filasCsv.filter(
                    fila =>
                        validarFilaLocal(fila).length === 0
                );


        if(filasImportables.length === 0){

            setError(
                "No hay filas válidas para importar. " +
                "Corrija los errores del archivo y vuelva a analizarlo."
            );

            return;

        }


        setError("");

        setMensaje("");

        setImportando(true);

        try {

            const respuesta =
                await importarUsuarios(
                    {
                        usuarios: filasImportables,
                        estadoPorDefecto
                    },
                    usuario?.idUsuario
                );

            const resultadoPorFila =
                new Map(
                    respuesta.data.filas.map(
                        fila => [fila.fila, fila]
                    )
                );

            const filasFinales =
                filas.map(
                    fila =>
                        resultadoPorFila.get(fila.fila)
                        || fila
                );

            setFilas(filasFinales);

            setImportado(true);

            setPasoActivo(4);

            setMostrarExito(true);

            setMensaje(
                `Importación completada: ${
                    contarValidos(filasFinales)
                } ` +
                "usuarios registrados correctamente y " +
                `${
                    contarInvalidos(filasFinales)
                } con errores.`
            );

        }
        catch(err){

            console.error(
                "Error importando usuarios:",
                err
            );

            setError(
                err.response?.data?.mensaje ||
                "No se pudo completar la importación. " +
                "Verifique la conexión e intente nuevamente."
            );

        }
        finally{

            setImportando(false);

        }

    };


    return (

        <div className="import-usuario">

            <nav className="import-migas">

                <span
                    className="import-migas-enlace"
                    onClick={() => navigate("/")}
                >
                    Inicio
                </span>

                <span className="import-migas-separador">
                    &gt;
                </span>

                <span
                    className="import-migas-enlace"
                    onClick={() => navigate("/usuarios")}
                >
                    Usuarios
                </span>

                <span className="import-migas-separador">
                    &gt;
                </span>

                <span className="import-migas-actual">
                    Importar usuarios
                </span>

            </nav>


            <div className="import-cabecera">

                <h1 className="import-titulo">
                    Importar usuarios (Carga masiva)
                </h1>

                <p className="import-subtitulo">
                    Carga un archivo CSV con la lista de usuarios
                    para registrarlos de forma masiva en el sistema.
                </p>

            </div>


            {
            error && (
                <p className="import-alerta import-alerta-error">
                    {error}
                </p>
            )
            }


            {
            mensaje && (
                <p className="import-alerta import-alerta-exito">
                    {mensaje}
                </p>
            )
            }


            <div className="import-pasos">

                {
                    PASOS.map(
                        paso => (

                            <div
                                key={paso.numero}
                                className={
                                    paso.numero === pasoActivo
                                        ? "import-paso import-paso-activo"
                                        : "import-paso"
                                }
                            >

                                <div className="import-paso-circulo">
                                    {paso.numero}
                                </div>


                                <div className="import-paso-texto">

                                    <strong>
                                        {paso.titulo}
                                    </strong>

                                    <span>
                                        {paso.subtitulo}
                                    </span>

                                </div>

                            </div>
                        )
                    )
                }

            </div>


            <div className="import-tarjetas-superiores">

                <section className="import-tarjeta import-tarjeta-archivo">

                    <h2 className="import-tarjeta-titulo">
                        Seleccionar archivo CSV
                    </h2>


                    <div
                        className={
                            arrastrando
                                ? "import-zona import-zona-arrastrando"
                                : "import-zona"
                        }
                        onDragOver={
                            e => {
                                e.preventDefault();
                                setArrastrando(true);
                            }
                        }
                        onDragLeave={
                            () =>
                            setArrastrando(false)
                        }
                        onDrop={
                            e => {
                                e.preventDefault();
                                setArrastrando(false);
                                prepararArchivo(
                                    e.dataTransfer.files?.[0]
                                );
                            }
                        }
                    >

                        <span className="import-zona-icono">
                            <FiFileText />
                        </span>

                        <strong className="import-zona-texto">
                            Arrastra y suelta un archivo CSV aquí
                        </strong>


                        {
                        archivo && (
                            <span className="import-zona-archivo">
                                {archivo.name}
                            </span>
                        )
                        }


                        <button
                            type="button"
                            className="import-boton import-boton-seleccionar"
                            onClick={
                                () =>
                                inputArchivo.current?.click()
                            }
                            disabled={analizando}
                        >
                            <FiUpload />

                            {
                            analizando
                                ? "Analizando..."
                                : "Seleccionar archivo"
                            }

                        </button>


                        <input
                            ref={inputArchivo}
                            type="file"
                            accept=".csv,text/csv"
                            hidden
                            onChange={
                                e =>
                                prepararArchivo(
                                    e.target.files?.[0]
                                )
                            }
                        />


                        <span className="import-zona-formato">
                            Formato admitido: CSV (máx. 10 MB)
                        </span>

                    </div>


                    <p className="import-nota">
                        El archivo debe contener una tabla con
                        los datos de los usuarios.
                    </p>

                </section>


                <section className="import-tarjeta import-tarjeta-formato">

                    <div className="import-tarjeta-cabecera">

                        <h2 className="import-tarjeta-titulo">
                            Formato del archivo
                        </h2>

                        <button
                            type="button"
                            className="import-boton import-boton-descarga"
                            onClick={descargarPlantilla}
                        >
                            <FiDownload />

                            Descargar plantilla (CSV)
                        </button>

                    </div>


                    <div className="import-formato-aviso">

                        La plantilla utiliza las columnas indicadas a continuación.
                        Para estudiantes, el correo institucional se genera
                        automáticamente a partir del código universitario.
                        Si el rol está vacío, se asigna Estudiante.
                        Para docentes y otros roles, ingrese el correo manualmente.
                        La columna Estado se rellena automáticamente, por lo que
                        puede estar vacía.

                    </div>


                    <ol className="import-formato-lista">

                        {
                            COLUMNAS_ARCHIVO.map(
                                columna => (
                                    <li key={columna}>
                                        {columna}
                                    </li>
                                )
                            )
                        }

                    </ol>


                    <div className="import-ejemplo-scroll" role="region" tabIndex={0} aria-label="Ejemplo de archivo CSV">
                    <table className="import-tabla-ejemplo">

                        <thead>

                            <tr>
                                <th>Nombres</th>
                                <th>Apellidos</th>
                                <th>Correo electrónico</th>
                                <th>Rol</th>
                                <th>Estado</th>
                                <th>Cod.</th>
                                <th>Carreras</th>
                            </tr>

                        </thead>

                        <tbody>

                            {
                                DATOS_EJEMPLO.map(
                                    (fila, i) => (
                                        <tr key={i}>
                                            <td>{fila.nombres}</td>
                                            <td>{fila.apellidos}</td>
                                            <td>{fila.correo || "Automático"}</td>
                                            <td>{fila.rol}</td>
                                            <td>
                                                <span className="import-chip import-chip-verde">
                                                    {fila.estado}
                                                </span>
                                            </td>
                                            <td>{fila.codigo}</td>
                                            <td>{textoCarreras(fila.carreras)}</td>
                                        </tr>
                                    )
                                )
                            }

                        </tbody>

                    </table>
                    </div>

                </section>

            </div>


            <section className="import-tarjeta import-tarjeta-detectados">

                <div className="import-tarjeta-cabecera">

                    <div>

                        <h2 className="import-tarjeta-titulo">
                            Usuarios detectados
                        </h2>

                        <p className="import-tarjeta-subtitulo">
                            Se mostrará una vista previa de los datos
                            extraídos del archivo.
                        </p>

                    </div>


                    <div className="import-herramientas">

                        <div className="import-buscador">

                            <FiSearch />

                            <input

                                value={busqueda}

                                onChange={
                                    e =>
                                    setBusqueda(e.target.value)
                                }

                                placeholder="Buscar en la tabla..."

                            />

                        </div>


                        <span className="import-chip import-chip-verde">
                            {validos} válidos
                        </span>

                        <span className="import-chip import-chip-amarillo">
                            {conErrores} con errores
                        </span>

                        <span className="import-chip import-chip-total">
                            Total: {total}
                        </span>

                    </div>

                </div>


                <div className="import-tabla-contenedor">

                    <table className="import-tabla">

                        <thead>

                            <tr>
                                <th>Fila CSV</th>
                                <th>Nombres</th>
                                <th>Apellidos</th>
                                <th>Correo electrónico</th>
                                <th>Rol</th>
                                <th>Estado</th>
                                <th>Código</th>
                                <th>Carreras</th>
                                <th>Observaciones</th>
                            </tr>

                        </thead>

                        <tbody>

                            {
                                filasFiltradas.map(
                                    fila => (

                                        <tr key={fila.fila || fila.indice}>
                                            <td>{fila.fila}</td>
                                            <CeldaUsuario fila={fila} campo="nombres" />
                                            <CeldaUsuario fila={fila} campo="apellidos" />
                                            <CeldaUsuario fila={fila} campo="correo" />
                                            <CeldaUsuario fila={fila} campo="rol" />

                                            <td>

                                                <span
                                                    className={
                                                        fila.estado === "Inválido"
                                                            ? "import-chip import-chip-rojo"
                                                            : "import-chip import-chip-verde"
                                                    }
                                                >
                                                    {fila.estado}
                                                </span>

                                            </td>

                                            <CeldaUsuario fila={fila} campo="codigoSis" />
                                            <CeldaUsuario fila={fila} campo="carreras" />

                                            <td className="import-observacion">
                                                {fila.estado === "Inválido" && <strong>Fila {fila.fila}: </strong>}
                                                {
                                                    textoObservacion(
                                                        fila.observaciones
                                                    )
                                                }
                                            </td>

                                        </tr>

                                    )
                                )
                            }

                        </tbody>

                    </table>

                </div>

            </section>


            <section className="import-tarjeta import-tarjeta-opciones">

                <h2 className="import-tarjeta-titulo">
                    Opciones de importación
                </h2>

                <p className="import-tarjeta-subtitulo">
                    Define los valores por defecto o reglas para los
                    usuarios que se registrarán.
                </p>


                <div className="import-opciones-fila">

                    <div className="import-opcion">

                        <label className="import-etiqueta">
                            Estado por defecto
                            <span className="import-requerido">*</span>
                        </label>

                        <select
                            className="import-select"
                            value={estadoPorDefecto}
                            onChange={
                                e =>
                                setEstadoPorDefecto(e.target.value)
                            }
                        >

                            <option>Activo</option>
                            <option>Inactivo</option>

                        </select>

                    </div>


                    <div className="import-opcion">

                        <label className="import-etiqueta">
                            Generar contraseña temporal
                            <span className="import-requerido">*</span>
                        </label>

                        <select
                            className="import-select"
                            defaultValue="Sí (se generará automáticamente)"
                        >

                            <option>Sí (se generará automáticamente)</option>
                            <option>No</option>

                        </select>

                    </div>

                </div>


                <div className="import-acciones">

                    <button
                        type="button"
                        className="import-boton import-boton-cancelar"
                        onClick={() => navigate("/usuarios")}
                    >
                        Cancelar
                    </button>


                    <button
                        type="button"
                        className="import-boton import-boton-importar"
                        onClick={importar}
                        disabled={
                            importando || importado || !archivo
                        }
                    >
                        {
                        importando
                            ? (
                                <span className="import-mini-rueda" />
                            )
                            : <FiDatabase />
                        }

                        {
                        importando
                            ? "Importando..."
                            : `Importar usuarios (${validos})`
                        }

                    </button>

                </div>

            </section>


            {
            mostrarExito && (

                <div className="import-modal-fondo">

                    <div className="import-modal-exito">

                        <div className="icono-exito">
                            ✓
                        </div>

                        <h2>
                            Importación exitosa
                        </h2>

                        <p className="import-modal-desc">
                            La carga masiva de usuarios se completó correctamente.
                        </p>

                        <div className="import-modal-stats">

                            <div className="import-modal-stat">
                                <FiCheckCircle />
                                <strong>{validos}</strong>
                                <span>Registrados</span>
                            </div>

                            <div className="import-modal-stat">
                                <FiXCircle />
                                <strong>{conErrores}</strong>
                                <span>Con errores</span>
                            </div>

                            <div className="import-modal-stat">
                                <FiUsers />
                                <strong>{total}</strong>
                                <span>Total filas</span>
                            </div>

                        </div>

                        {
                        conErrores > 0 && (
                            <p className="import-modal-nota">
                                Revise las filas marcadas como inválidas
                                en la tabla de resultados.
                            </p>
                        )
                        }

                        <div className="import-modal-acciones">

                            <button
                                type="button"
                                className="import-boton import-boton-cancelar"
                                onClick={
                                    () => setMostrarExito(false)
                                }
                            >
                                Aceptar
                            </button>

                            <button
                                type="button"
                                className="import-boton import-boton-importar"
                                onClick={
                                    () => navigate("/usuarios")
                                }
                            >
                                Ver listado de usuarios
                                <FiChevronRight />
                            </button>

                        </div>

                    </div>

                </div>

            )
            }


            {
            (analizando || importando) && (

                <div className="import-overlay">

                    <div className="import-overlay-caja">

                        <span className="import-rueda" />

                        <strong>
                            {
                            analizando
                                ? "Analizando archivo..."
                                : "Importando usuarios..."
                            }
                        </strong>

                        <span>
                            {
                            analizando
                                ? "Validando la información del archivo CSV."
                                : "Registrando los usuarios en el sistema. " +
                                  "Esto puede tomar unos segundos."
                            }
                        </span>

                    </div>

                </div>

            )
            }

        </div>

    );

}


function textoObservacion(observaciones){

    if(Array.isArray(observaciones)){

        return observaciones.join(" | ") || "—";

    }

    return observaciones || "—";

}


export default ImportarUsuarios;
