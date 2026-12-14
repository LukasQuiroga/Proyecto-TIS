import { useCallback, useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import Navbar from "../Navbar/Navbar.jsx";
import Sidebar from "../Sidebar/Sidebar.jsx";
import EstadoConexion from "../EstadoConexion/EstadoConexion.jsx";
import useInactividad from "../../hooks/useInactividad.js";
import {useAuth} from "../../context/useAuth";
import ModalInicioSesion from "../InicioSesion/ModalInicioSesion.jsx";
import "./PlantillaPrincipal.css";

function PlantillaPrincipal(){

    const location = useLocation();
    const [movil, setMovil] = useState(() => window.matchMedia("(max-width: 900px)").matches);
    const [menuEscritorio, setMenuEscritorio] = useState(() =>
        sessionStorage.getItem("sidebarAbierto") === "true"
    );
    const [menuMovil, setMenuMovil] = useState(false);
    const sidebarAbierto = movil ? menuMovil : menuEscritorio;

    function cambiarSidebar() {
        if (movil) setMenuMovil((abierto) => !abierto);
        else setMenuEscritorio((abierto) => !abierto);
    }

    useEffect(() => {
        sessionStorage.setItem("sidebarAbierto", String(menuEscritorio));
    }, [menuEscritorio]);

    useEffect(() => {
        const pantalla = window.matchMedia("(max-width: 900px)");
        const ajustar = () => {
            setMenuMovil(false);
            setMovil(pantalla.matches);
        };
        pantalla.addEventListener("change", ajustar);
        return () => pantalla.removeEventListener("change", ajustar);
    }, []);

    useEffect(() => {
        document.querySelector(".plantilla-contenido")?.scrollTo(0, 0);
    }, [location.pathname]);

    useEffect(() => {
        if (!menuMovil) return;
        function cerrar(evento) {
            if (evento.key === "Escape" || (evento.type === "click" && evento.target.closest?.(".sidebar a"))) {
                setMenuMovil(false);
                if (evento.key === "Escape") document.querySelector(".sidebar-boton-menu")?.focus();
            }
        }
        const volver = () => setMenuMovil(false);
        document.addEventListener("click", cerrar);
        document.addEventListener("keydown", cerrar);
        window.addEventListener("popstate", volver);
        return () => {
            document.removeEventListener("click", cerrar);
            document.removeEventListener("keydown", cerrar);
            window.removeEventListener("popstate", volver);
        };
    }, [menuMovil]);

    const navigate = useNavigate();
    const {token}=useAuth();

    const debeAbrirLogin = new URLSearchParams(location.search).has(
        "iniciar-sesion"
    );

    const [overrideLogin, setOverrideLogin] = useState({
        clave: null,
        abierto: null
    });

    const loginAbierto =
        overrideLogin.clave === location.key
            ? overrideLogin.abierto
            : debeAbrirLogin;

    const abrirLogin = useCallback(() => {
        if (!token) {
            setOverrideLogin({
                clave: location.key,
                abierto: true
            });
        }
    }, [location.key, token]);

    const cerrarLogin = useCallback(() => {
        setOverrideLogin({
            clave: location.key,
            abierto: false
        });

        const parametros = new URLSearchParams(location.search);

        if (!parametros.has("iniciar-sesion")) {
            return;
        }

        parametros.delete("iniciar-sesion");

        const busqueda = parametros.toString();

        navigate(
            {
                pathname: location.pathname,
                search: busqueda ? `?${busqueda}` : "",
                hash: location.hash
            },
            {replace:true}
        );
    }, [
        location.hash,
        location.key,
        location.pathname,
        location.search,
        navigate
    ]);

    useInactividad();

    return(
        <div className="plantilla-pagina">

            {token&&(
                <Sidebar
                    sidebarAbierto={sidebarAbierto}
                    cambiarSidebar={cambiarSidebar}
                />
            )}

            {token && menuMovil && (
                <button type="button" className="plantilla-fondo-menu"
                    aria-label="Cerrar menú" onClick={() => setMenuMovil(false)} />
            )}

            <div
                inert={Boolean(token && menuMovil)}
                className={
                    !token
                        ?"plantilla-zona-principal sin-sidebar"
                        :sidebarAbierto
                            ?"plantilla-zona-principal abierto"
                            :"plantilla-zona-principal cerrado"
                }
            >

                <Navbar abrirLogin={abrirLogin}/>

                <ModalInicioSesion
                    abierto={loginAbierto}
                    onCerrar={cerrarLogin}
                />

                <main className="plantilla-contenido">
                    <EstadoConexion />
                    <Outlet/>
                </main>

                <footer className="plantilla-footer">
                    <span>
                        Sistema de Control de Ingreso a Exámenes Masivos
                    </span>

                    <span>
                        © 2026. Todos los derechos reservados.
                    </span>
                </footer>

            </div>

        </div>
    );
}

export default PlantillaPrincipal;
