import { useCallback, useEffect, useState } from "react";
import api from "../../services/api";

const ruta = "/ingresos/historial";

async function escuchar(params, token, signal, actualizar) {
  const url = api.getUri({ url: ruta + "/eventos", params });
  const respuesta = await fetch(url, {
    headers: { Authorization: "Bearer " + token, Accept: "text/event-stream" },
    signal,
    cache: "no-store",
  });
  if (
    !respuesta.ok ||
    !respuesta.headers.get("content-type")?.includes("text/event-stream")
  )
    return;
  const lector = respuesta.body.getReader();
  const decoder = new TextDecoder();
  let texto = "";
  try {
    while (!signal.aborted) {
      const { done, value } = await lector.read();
      if (done) break;
      texto += decoder.decode(value, { stream: true });
      let salto;
      while ((salto = texto.indexOf("\n")) >= 0) {
        const linea = texto.slice(0, salto).trim();
        texto = texto.slice(salto + 1);
        if (linea.startsWith("data:")) actualizar(linea.slice(5).trim());
      }
    }
  } finally {
    lector.releaseLock();
  }
}

export function useEventosHistorial(token, examen, onIncidente) {
  useEffect(() => {
    if (!token) return;
    const control = new AbortController();
    let reintento;
    async function conectar() {
      try {
        await escuchar(
          { idExamen: examen },
          token,
          control.signal,
          (mensaje) => {
            const incidente = /^incidente:(\d+)$/.exec(mensaje);
            if (incidente && onIncidente) onIncidente(Number(incidente[1]));
            window.dispatchEvent(new Event("exampass:historial-cambio"));
          },
        );
      } catch {
        // La consulta periódica sigue activa mientras se reconecta el canal.
      }
      if (!control.signal.aborted) reintento = setTimeout(conectar, 2500);
    }
    void conectar();
    return () => {
      control.abort();
      clearTimeout(reintento);
    };
  }, [examen, token, onIncidente]);
}

export default function useHistorialEnVivo(filtros, pagina, token, docente) {
  // El docente ya escucha todos sus exámenes desde la aplicación.
  useEventosHistorial(!docente && filtros ? token : null, filtros?.idExamen);
  const [resultado, setResultado] = useState(null);
  const [aviso, setAviso] = useState("");
  const [revision, setRevision] = useState(0);
  const actualizar = useCallback(() => setRevision((n) => n + 1), []);
  useEffect(() => {
    if (!filtros || !token) return;
    const control = new AbortController();
    let consultando = false;
    let repetir = false;
    const clave = JSON.stringify([filtros, pagina]);
    async function leer() {
      if (control.signal.aborted) return;
      if (consultando) {
        repetir = true;
        return;
      }
      consultando = true;
      try {
        const r = await api.get(ruta, {
          params: { ...filtros, pagina },
          cacheEnSegundoPlano: true,
          signal: control.signal,
        });
        if (!control.signal.aborted) {
          setResultado({ clave, ...r.data });
          setAviso(
            r.desdeCacheOffline ? "Mostrando la última consulta guardada." : "",
          );
        }
      } catch (e) {
        if (!control.signal.aborted) {
          if ([401, 403].includes(e.response?.status)) setResultado(null);
          setAviso(
            "No se pudo actualizar el historial. Se reintentará automáticamente.",
          );
        }
      } finally {
        consultando = false;
        if (repetir) {
          repetir = false;
          void leer();
        }
      }
    }
    void leer();
    // Recupera cambios tras suspensión de pestaña o en otra réplica del backend.
    const intervalo = setInterval(() => {
      if (!document.hidden && navigator.onLine) void leer();
    }, 15000);
    const volver = () => {
      if (!document.hidden) void leer();
    };
    window.addEventListener("online", volver);
    document.addEventListener("visibilitychange", volver);
    window.addEventListener("exampass:historial-cambio", volver);
    return () => {
      control.abort();
      clearInterval(intervalo);
      window.removeEventListener("online", volver);
      document.removeEventListener("visibilitychange", volver);
      window.removeEventListener("exampass:historial-cambio", volver);
    };
  }, [filtros, pagina, token, revision]);

  return {
    datos:
      resultado?.clave === JSON.stringify([filtros, pagina]) ? resultado : null,
    aviso,
    actualizar,
  };
}
