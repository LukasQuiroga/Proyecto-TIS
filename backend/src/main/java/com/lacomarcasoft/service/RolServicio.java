package com.lacomarcasoft.service;

import com.lacomarcasoft.dto.request.CrearRolSolicitud;
import com.lacomarcasoft.dto.response.PermisoRespuesta;
import com.lacomarcasoft.dto.response.RolRespuesta;
import com.lacomarcasoft.modelo.Permiso;
import com.lacomarcasoft.modelo.Rol;
import com.lacomarcasoft.repository.PermisoRepositorio;
import com.lacomarcasoft.repository.RolRepositorio;
import com.lacomarcasoft.repository.UsuarioRepositorio;
import java.util.Locale;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;


@Service
public class RolServicio {
    private final RolRepositorio rolRepositorio;
    private final PermisoRepositorio permisoRepositorio;
    private final UsuarioRepositorio usuarioRepositorio;


    public RolServicio(
            RolRepositorio rolRepositorio,
            PermisoRepositorio permisoRepositorio,
            UsuarioRepositorio usuarioRepositorio
    ){

        this.rolRepositorio = rolRepositorio;
        this.permisoRepositorio = permisoRepositorio;
        this.usuarioRepositorio = usuarioRepositorio;

    }


    public List<RolRespuesta> listar(){

        return rolRepositorio.findAll()
                .stream()
                .map(this::convertirRespuesta)
                .toList();

    }


    public Rol buscar(Long id){

        return rolRepositorio.findById(id)
                .orElseThrow(
                        () -> new RuntimeException(
                                "Rol no encontrado"
                        )
                );

    }


    public RolRespuesta buscarRespuesta(Long id){

        return convertirRespuesta(
                buscar(id)
        );

    }    

    @Transactional(readOnly = true)
    public long contarUsuarios(Long idRol) {
        buscar(idRol);
        return usuarioRepositorio.contarUsuariosPorRol(idRol);
    }

    @Transactional
    public String eliminar(Long idRol, String accion, Long idRolDestino) {
        Rol rol = buscar(idRol);
        String nombreRol = rol.getNombreRol()
                .trim()
                .toUpperCase(Locale.ROOT);
        Set<String> rolesSistema = Set.of(
                "ADMINISTRADOR",
                "DOCENTE",
                "ESTUDIANTE"
        );

        if (rolesSistema.contains(nombreRol)) {
                throw new IllegalArgumentException(
                        "No se pueden eliminar los roles base del sistema."
                );
        }

        long cantidadUsuarios = usuarioRepositorio.contarUsuariosPorRol(idRol);
        String detalleEliminacion;

        if (cantidadUsuarios > 0) {
                String accionNormalizada = accion == null
                        ? ""
                        : accion.trim().toUpperCase(Locale.ROOT);

                if ("ELIMINAR_USUARIOS".equals(accionNormalizada)) {
                        int eliminados = usuarioRepositorio.eliminarUsuariosPorRol(idRol);
                        detalleEliminacion = "Se eliminaron " + eliminados
                                + " usuarios junto con el rol " + nombreRol;
                } else if ("REASIGNAR_USUARIOS".equals(accionNormalizada)) {
                        if (idRolDestino == null || idRolDestino.equals(idRol)) {
                                throw new IllegalArgumentException(
                                        "Selecciona un rol destino diferente al que se va a eliminar."
                                );
                        }

                        if (rolRepositorio.findById(idRolDestino).isEmpty()) {
                                throw new IllegalArgumentException(
                                        "El rol destino ya no existe. Actualiza la lista y vuelve a intentarlo."
                                );
                        }
                        int reasignados = usuarioRepositorio.reasignarUsuariosPorRol(
                                idRol,
                                idRolDestino
                        );
                        detalleEliminacion = "Se reasignaron " + reasignados
                                + " usuarios antes de eliminar el rol " + nombreRol;
                } else {
                        throw new IllegalArgumentException(
                                "El rol tiene usuarios. Elige eliminarlos o reasignarlos a otro rol."
                        );
                }
        } else {
                detalleEliminacion = "Se eliminó el rol " + nombreRol;
        }

        rolRepositorio.delete(rol);
        return detalleEliminacion;
    }

    private RolRespuesta convertirRespuesta(
            Rol rol
    ){

        return new RolRespuesta(

                rol.getIdRol(),

                rol.getNombreRol(),

                rol.getDescripcionRol(),

                rol.getPermisos()
                        .stream()
                        .map(permiso ->
                                new PermisoRespuesta(
                                        permiso.getIdPermiso(),
                                        permiso.getNombrePermiso(),
                                        permiso.getDescripcion()
                                )
                        )
                        .toList()

        );

    }

        public Rol actualizarPermisos(
                Long idRol,
                List<Long> idsPermisos
        ) {
        Rol rol = buscar(idRol);

        String nombreRol = rol.getNombreRol()
                .trim()
                .toUpperCase(Locale.ROOT);

        if (idsPermisos == null) {
                throw new IllegalArgumentException(
                        "La lista de permisos es obligatoria."
                );
        }

        if (idsPermisos.contains(null)) {
                throw new IllegalArgumentException(
                        "Los identificadores de permisos no son válidos."
                );
        }

        List<Long> idsUnicos = idsPermisos.stream()
                .distinct()
                .toList();

        List<Permiso> permisos = permisoRepositorio.findAllById(idsUnicos);

        if (permisos.size() != idsUnicos.size()) {
                throw new IllegalArgumentException(
                        "Uno o más permisos no existen."
                );
        }

        if ("ADMINISTRADOR".equals(nombreRol)
                && permisos.stream().noneMatch(permiso ->
                        "GESTIONAR_ROLES".equals(permiso.getNombrePermiso()))) {
                throw new IllegalArgumentException(
                        "El rol ADMINISTRADOR debe conservar el permiso GESTIONAR_ROLES."
                );
        }

        if ("ADMINISTRADOR".equals(nombreRol)
                && permisos.stream().anyMatch(permiso ->
                        "CONTROL_INGRESO".equals(permiso.getNombrePermiso()))) {
                throw new IllegalArgumentException(
                        "El rol ADMINISTRADOR no puede recibir acceso al control de ingreso."
                );
        }

        rol.setPermisos(permisos);

        return rolRepositorio.save(rol);
        }

        public RolRespuesta crear(
                CrearRolSolicitud solicitud
        ){
                String nombreNormalizado = solicitud.nombreRol() == null
                        ? ""
                        : solicitud.nombreRol().trim();

                if (nombreNormalizado.isBlank()) {
                        throw new IllegalArgumentException(
                                "El nombre del rol es obligatorio."
                        );
                }

                if (rolRepositorio.existeNombreNormalizado(nombreNormalizado)) {
                        throw new IllegalArgumentException(
                                "Ya existe un rol con ese nombre, sin importar mayúsculas o minúsculas."
                        );
                }

                if (solicitud.permisos() == null || solicitud.permisos().isEmpty()) {
                        throw new IllegalArgumentException(
                                "Debe asignar al menos un permiso al rol."
                        );
                }

                if (solicitud.permisos().contains(null)) {
                        throw new IllegalArgumentException(
                                "Los identificadores de permisos no son válidos."
                        );
                }

                List<Long> idsPermisos = solicitud.permisos().stream()
                        .distinct()
                        .toList();
                List<Permiso> permisos = permisoRepositorio.findAllById(idsPermisos);
                if (permisos.size() != idsPermisos.size()) {
                        throw new IllegalArgumentException(
                                "Uno o más permisos seleccionados ya no existen. Actualiza la pantalla e inténtalo de nuevo."
                        );
                }

                Rol rol = new Rol();
                rol.setNombreRol(
                        nombreNormalizado
                );

                rol.setDescripcionRol(
                        solicitud.descripcionRol()
                );

                rol.setFechaAsignacion(
                        LocalDateTime.now()
                );

                rol.setPermisos(
                        permisos
                );

                Rol guardado =
                        rolRepositorio.save(rol);

                return convertirRespuesta(
                        guardado
                );

        }

}
