import { useEffect, useState } from "react";

import { obtenerFotoEstudianteExamen } from "../../services/examenService";

export default function FotoEstudiante({ idUsuario, tieneFoto, className }) {
  const [url, setUrl] = useState(null);

  useEffect(() => {
    let activo = true;
    let urlActual = null;

    if (!tieneFoto || !idUsuario) {
      return undefined;
    }

    obtenerFotoEstudianteExamen(idUsuario)
      .then((respuesta) => {
        if (!activo) return;
        const blob = respuesta.data;
        if (!blob || blob.size === 0) return;
        urlActual = URL.createObjectURL(blob);
        setUrl(urlActual);
      })
      .catch(() => {
        if (activo) setUrl(null);
      });

    return () => {
      activo = false;
      if (urlActual) URL.revokeObjectURL(urlActual);
    };
  }, [idUsuario, tieneFoto]);

  if (!url) {
    return (
      <div className={className ? `${className} foto-estudiante-placeholder` : "foto-estudiante-placeholder"}>
        Sin foto
      </div>
    );
  }

  return <img className={className} src={url} alt="Foto de perfil" />;
}
