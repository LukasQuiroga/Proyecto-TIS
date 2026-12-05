package com.lacomarcasoft.service;

import com.lacomarcasoft.modelo.Materia;
import com.lacomarcasoft.modelo.Carrera;
import com.lacomarcasoft.dto.request.ActualizarUsuarioSolicitud;
import com.lacomarcasoft.dto.request.ImportarUsuarioFilaSolicitud;
import com.lacomarcasoft.dto.request.ImportarUsuariosSolicitud;
import com.lacomarcasoft.dto.request.RegistrarUsuarioSolicitud;
import com.lacomarcasoft.dto.response.CampoError;
import com.lacomarcasoft.dto.response.CarreraRespuesta;
import com.lacomarcasoft.dto.response.DeteccionDuplicadosRespuesta;
import com.lacomarcasoft.dto.response.FilaImportacionRespuesta;
import com.lacomarcasoft.dto.response.ImportarAnalisisRespuesta;
import com.lacomarcasoft.dto.response.ImportarMasivoRespuesta;
import com.lacomarcasoft.dto.response.MateriaRespuesta;
import com.lacomarcasoft.dto.response.UsuarioRespuesta;
import com.lacomarcasoft.exception.ValidacionRegistroException;
import com.lacomarcasoft.modelo.Rol;
import com.lacomarcasoft.modelo.Usuario;
import com.lacomarcasoft.repository.CarreraRepositorio;
import com.lacomarcasoft.repository.MateriaRepositorio;
import com.lacomarcasoft.repository.MateriaEstudianteRepositorio;
import com.lacomarcasoft.repository.RolRepositorio;
import com.lacomarcasoft.repository.UsuarioRepositorio;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import org.springframework.stereotype.Service;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.text.Normalizer;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
public class UsuarioServicio {

    private static final String DOMINIO_ESTUDIANTE = "@est.umss.edu";

    private static final int LIMITE_FILAS_IMPORTACION = 2000;

    private static final java.util.regex.Pattern EMAIL_PATRON =
            java.util.regex.Pattern.compile(
                    "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"
            );

    private final UsuarioRepositorio usuarioRepositorio;
    private final RolRepositorio rolRepositorio;
    private final MateriaRepositorio materiaRepositorio;
    private final MateriaEstudianteRepositorio materiaEstudianteRepositorio;
    private final CarreraRepositorio carreraRepositorio;
    private final PasswordEncoder passwordEncoder;

    public UsuarioServicio(
            UsuarioRepositorio usuarioRepositorio,
            RolRepositorio rolRepositorio,
            MateriaRepositorio materiaRepositorio,
            MateriaEstudianteRepositorio materiaEstudianteRepositorio,
            CarreraRepositorio carreraRepositorio,
            PasswordEncoder passwordEncoder
            ){
        this.usuarioRepositorio = usuarioRepositorio;
        this.rolRepositorio = rolRepositorio;
        this.materiaRepositorio = materiaRepositorio;
        this.materiaEstudianteRepositorio = materiaEstudianteRepositorio;
        this.carreraRepositorio = carreraRepositorio;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional(readOnly = true)
    public List<UsuarioRespuesta> listar(){

        return usuarioRepositorio.findAll()
                .stream()
                .map(this::convertirRespuesta)
                .toList();

    }
    
    @Transactional(readOnly = true)
    public Page<UsuarioRespuesta> listarPaginado(Pageable pageable){
        return usuarioRepositorio
                .findAll(pageable)
                .map(this::convertirRespuesta);
    }

    @Transactional(readOnly = true)
    public Page<UsuarioRespuesta> buscarPaginado(
            String nombre,
            String apellido,
            String ci,
            String correo,
            String rol,
            String estado,
            Pageable pageable
    ) {
        Boolean activo = switch (estado == null ? "" : estado.trim().toUpperCase(Locale.ROOT)) {
            case "ACTIVO" -> true;
            case "INACTIVO" -> false;
            default -> null;
        };

        return usuarioRepositorio.buscarPaginado(
                normalizarFiltro(nombre),
                normalizarFiltro(apellido),
                normalizarFiltro(ci),
                normalizarFiltro(correo),
                normalizarFiltro(rol),
                activo,
                pageable
        ).map(this::convertirRespuesta);
    }

    private String normalizarFiltro(String valor) {
        return valor == null || valor.isBlank() ? null : valor.trim();
    }

    public List<MateriaRespuesta> listarMaterias(Long idDocente){

        List<Materia> materias = idDocente == null
                ? materiaRepositorio.listarTodas()
                : materiaRepositorio.listarPorDocente(idDocente);

        return materias
                .stream()
                .map(
                        materia ->
                                new MateriaRespuesta(
                                        materia.getIdMateria(),
                                        materia.getAsignatura().getNombreAsignatura(),
                                        materia.getGrupo()
                                )
                )
                .toList();
    }

    public Usuario buscar(Long id){

        return usuarioRepositorio.findById(id)
                .orElseThrow(
                        () -> new RuntimeException(
                                "Usuario no encontrado"
                        )
                );

    }

    public boolean codigoSisDisponible(
            String codigoSis
    ){

        if(codigoSis == null || codigoSis.isBlank()){

            throw new RuntimeException(
                    "El código SIS es obligatorio"
            );

        }

        return usuarioRepositorio
                .findByCodigoSis(codigoSis)
                .isEmpty();

    }

    public DeteccionDuplicadosRespuesta detectarDuplicados(
            List<String> codigosSis
    ){

        if(codigosSis == null || codigosSis.isEmpty()){

            throw new RuntimeException(
                    "Debe enviar al menos un código SIS"
            );

        }

        List<String> codigosNormalizados =
                codigosSis.stream()
                        .map(codigo -> codigo == null ? "" : codigo.trim())
                        .filter(codigo -> !codigo.isBlank())
                        .toList();

        if(codigosNormalizados.isEmpty()){

            throw new RuntimeException(
                    "Debe enviar al menos un código SIS válido"
            );

        }

        List<String> repetidosEnEnvio =
                codigosNormalizados.stream()
                        .filter(
                                codigo ->
                                        Collections.frequency(
                                                codigosNormalizados,
                                                codigo
                                        ) > 1
                        )
                        .distinct()
                        .toList();

        List<String> codigosUnicos =
                codigosNormalizados.stream()
                        .distinct()
                        .toList();

        List<String> yaRegistrados =
                usuarioRepositorio
                        .findByCodigoSisIn(codigosUnicos)
                        .stream()
                        .map(Usuario::getCodigoSis)
                        .toList();

        return new DeteccionDuplicadosRespuesta(
                yaRegistrados,
                repetidosEnEnvio
        );

    }

    public ImportarAnalisisRespuesta analizarImportacion(
            ImportarUsuariosSolicitud solicitud
    ){

        List<FilaImportacionRespuesta> filas =
                procesarFilasImportacion(
                        solicitud,
                        false
                );

        int conErrores = 0;

        for(FilaImportacionRespuesta fila : filas){

            if(!fila.estado().equals("Activo")){

                conErrores++;

            }

        }

        return new ImportarAnalisisRespuesta(
                filas.size(),
                filas.size() - conErrores,
                conErrores,
                filas
        );

    }

    public ImportarMasivoRespuesta importarMasivo(
            ImportarUsuariosSolicitud solicitud
    ){

        List<FilaImportacionRespuesta> filas =
                procesarFilasImportacion(
                        solicitud,
                        true
                );

        int conErrores = 0;

        for(FilaImportacionRespuesta fila : filas){

            if(!fila.estado().equals("Registrado")){

                conErrores++;

            }

        }

        return new ImportarMasivoRespuesta(
                filas.size(),
                filas.size() - conErrores,
                conErrores,
                filas
        );

    }

    private List<FilaImportacionRespuesta> procesarFilasImportacion(
            ImportarUsuariosSolicitud solicitud,
            boolean persistir
    ){

        if(solicitud == null
                || solicitud.usuarios() == null
                || solicitud.usuarios().isEmpty()){

            throw new RuntimeException(
                    "Debe enviar al menos un usuario para importar"
            );

        }

        if(solicitud.usuarios().size() > LIMITE_FILAS_IMPORTACION){

            throw new RuntimeException(
                    "La importación excede el límite de "
                    + LIMITE_FILAS_IMPORTACION
                    + " usuarios por archivo"
            );

        }

        Boolean estadoPorDefecto =
                resolverEstado(
                        solicitud.estadoPorDefecto()
                );

        if(estadoPorDefecto == null){

            estadoPorDefecto = true;

        }

        List<FilaImportacionRespuesta> filas =
                new ArrayList<>();

        Map<String,Integer> correosVistos =
                new HashMap<>();

        Map<String,Integer> codigosVistos =
                new HashMap<>();

        for(ImportarUsuarioFilaSolicitud fila
                : solicitud.usuarios()){

            List<String> observaciones =
                    new ArrayList<>();

            String nombres =
                    limpiar(
                            fila.nombres()
                    );

            String apellidos =
                    limpiar(
                            fila.apellidos()
                    );

            String correo =
                    limpiar(
                            fila.correo()
                    );

            String rolTexto =
                    limpiar(
                            fila.rol()
                    );

            if(rolTexto.isBlank()){
                rolTexto = "ESTUDIANTE";
            }

            String estadoTexto =
                    limpiar(
                            fila.estado()
                    );

            String codigoSis =
                    limpiar(
                            fila.codigoSis()
                    );

            String carrerasTexto =
                    limpiar(
                            fila.carreras()
                    );

            List<String> carreras =
                    separarCarreras(
                            carrerasTexto
                    );

            if(nombres.isBlank()){

                observaciones.add(
                        "El nombre es obligatorio"
                );

            } else if(nombres.length() > 30){

                observaciones.add(
                        "El nombre no puede superar los 30 caracteres"
                );

            }

            if(apellidos.isBlank()){

                observaciones.add(
                        "El apellido es obligatorio"
                );

            } else if(apellidos.length() > 35){

                observaciones.add(
                        "El apellido no puede superar los 35 caracteres"
                );

            }

            Rol rol = buscarRolPorNombre(rolTexto);

            if(rol != null
                    && "personaldeingreso".equals(
                            rolNombreNormalizado(rol.getNombreRol())
                    )){

                rol = null;

            }

            boolean esEstudiante = utilizaCorreoEstudiantil(rol);

            if(esEstudiante){
                correo = generarCorreoInstitucional(codigoSis);
            }

            if(correo.isBlank()){

                if(!esEstudiante){
                    observaciones.add(
                            "El correo es obligatorio"
                    );
                }

            } else if(!EMAIL_PATRON.matcher(correo).matches()){

                observaciones.add(
                        "Correo electrónico inválido"
                );

            }

            Boolean estado =
                    resolverEstado(estadoTexto);

            if(estado == null){

                estado = estadoPorDefecto;

            }

            if(rol == null){

                observaciones.add(
                        "Rol no válido"
                );

            }

            if(esEstudiante){

                if(codigoSis.isBlank()){

                    observaciones.add(
                            "El código universitario es obligatorio"
                    );

                } else if(!soloDigitos(codigoSis)){

                    observaciones.add(
                            "Código inválido"
                    );

                }

                if(carreras.isEmpty()){

                    observaciones.add(
                            "La carrera es obligatoria"
                    );

                } else {

                    for(String nombreCarrera : carreras){

                        if(buscarCarreraPorNombre(nombreCarrera) == null){

                            observaciones.add(
                                    "Carrera no válida: " + nombreCarrera
                            );

                        }

                    }

                }

            }

            if(!correo.isBlank()
                    && usuarioRepositorio
                            .findByCorreo(correo)
                            .isPresent()){

                observaciones.add(
                        "El correo ya está registrado"
                );

            }

            if(!codigoSis.isBlank()
                    && usuarioRepositorio
                            .findByCodigoSis(codigoSis)
                            .isPresent()){

                observaciones.add(
                        "El código SIS ya está registrado"
                );

            }

            if(marcarVisto(correosVistos, correo)){

                observaciones.add(
                        "El correo se repite en el archivo"
                );

            }

            if(marcarVisto(codigosVistos, codigoSis)){

                observaciones.add(
                        "El código SIS se repite en el archivo"
                );

            }

            if(persistir && observaciones.isEmpty()){

                try {

                    Usuario usuario = new Usuario();

                    usuario.setNombre(nombres);

                    usuario.setApellido(apellidos);

                    usuario.setCarnetIdentidad(null);

                    usuario.setCorreo(correo);

                    String contrasenaTemporal = esEstudiante
                            ? generarContrasenaEstudiante(
                                    codigoSis,
                                    nombres,
                                    apellidos
                            )
                            : java.util.UUID.randomUUID().toString();

                    usuario.setContrasena(
                            passwordEncoder.encode(
                                    contrasenaTemporal
                            )
                    );

                    if(esEstudiante){

                        usuario.setCodigoSis(codigoSis);

                        usuario.setCarreras(
                                resolverCarrerasPorNombre(carreras)
                        );

                    } else {

                        usuario.setCarreras(
                                List.of()
                        );

                    }

                    usuario.setActivo(estado);

                    usuario.setRol(rol);

                    usuario.setFechaCreacion(
                            LocalDateTime.now()
                    );

                    usuarioRepositorio.save(usuario);

                    filas.add(
                            new FilaImportacionRespuesta(
                                    fila.fila(),
                                    nombres,
                                    apellidos,
                                    correo,
                                    rolTexto,
                                    "Registrado",
                                    codigoSis,
                                    carreras,
                                    observaciones
                            )
                    );

                } catch (Exception e) {

                    observaciones.add(
                            "No se pudo registrar el usuario"
                    );

                    filas.add(
                            nuevaFila(
                                    fila.fila(),
                                    nombres,
                                    apellidos,
                                    correo,
                                    rolTexto,
                                    codigoSis,
                                    carreras,
                                    observaciones
                            )
                    );

                }

            } else {

                filas.add(
                        nuevaFila(
                                fila.fila(),
                                nombres,
                                apellidos,
                                correo,
                                rolTexto,
                                codigoSis,
                                carreras,
                                observaciones
                        )
                );

            }

        }

        return filas;

    }

    private FilaImportacionRespuesta nuevaFila(
            int fila,
            String nombres,
            String apellidos,
            String correo,
            String rol,
            String codigoSis,
            List<String> carreras,
            List<String> observaciones
    ){

        return new FilaImportacionRespuesta(
                fila,
                nombres,
                apellidos,
                correo,
                rol,
                observaciones.isEmpty()
                        ? "Activo"
                        : "Inválido",
                codigoSis,
                carreras,
                observaciones
        );

    }

    private Rol buscarRolPorNombre(String nombreRol){

        if(nombreRol == null || nombreRol.isBlank()){

            return null;

        }

        String buscado =
                rolNombreNormalizado(nombreRol);

        return rolRepositorio.findAll()
                .stream()
                .filter(
                        rol ->
                                rolNombreNormalizado(
                                        rol.getNombreRol()
                                ).equals(buscado)
                )
                .findFirst()
                .orElse(null);

    }

    private String rolNombreNormalizado(String nombre){

        String resultado =
                normalizar(
                        nombre == null
                                ? ""
                                : nombre
                ).replace(" ", "");

        if(resultado.equals("personaldeingreso")){

            return "personaldeingreso";

        }

        return resultado;

    }

    private Boolean resolverEstado(String estado){

        if(estado == null || estado.isBlank()){

            return null;

        }

        String normalizado =
                normalizar(estado);

        if(normalizado.equals("activo")){

            return true;

        }

        if(normalizado.equals("inactivo")){

            return false;

        }

        return null;

    }

    private boolean marcarVisto(
            Map<String,Integer> vistos,
            String valor
    ){

        if(valor == null || valor.isBlank()){

            return false;

        }

        String clave = normalizar(valor);

        int veces =
                vistos.getOrDefault(clave, 0) + 1;

        vistos.put(clave, veces);

        return veces > 1;

    }

    private String limpiar(String valor){

        return valor == null
                ? ""
                : valor.trim();
    }

    private String generarContrasenaEstudiante(
            String codigoSis,
            String nombres,
            String apellidos
    ){

        String base = codigoSis == null
                ? ""
                : codigoSis.trim();

        StringBuilder iniciales =
                new StringBuilder();

        String texto =
                (limpiar(nombres) + " " + limpiar(apellidos)).trim();

        for(String parte : texto.split("\\s+")){

            if(!parte.isEmpty()){

                iniciales.append(parte.charAt(0));

            }

        }

        return base + iniciales;

    }

    private boolean utilizaCorreoEstudiantil(Rol rol){
        if(rol == null || rol.getNombreRol() == null){
            return false;
        }
        String nombreRol = rolNombreNormalizado(rol.getNombreRol());
        return "estudiante".equals(nombreRol) || "personaldeingreso".equals(nombreRol);
    }

    private String generarCorreoInstitucional(String codigoSis){
        if(codigoSis == null || codigoSis.isBlank() || !soloDigitos(codigoSis.trim())){
            return "";
        }
        return codigoSis.trim() + DOMINIO_ESTUDIANTE;
    }

    private boolean soloDigitos(String valor){

        return valor.matches("\\d+");
    }

    private String normalizar(String texto){

        if(texto == null){

            return "";

        }

        return Normalizer
                .normalize(texto, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .trim()
                .toLowerCase(Locale.ROOT);

    }

    private List<String> separarCarreras(String texto){

        if(texto == null || texto.isBlank()){

            return new ArrayList<>();

        }

        return Arrays
                .stream(texto.split(";"))
                .map(String::trim)
                .filter(nombre -> !nombre.isBlank())
                .distinct()
                .toList();

    }

    private Carrera buscarCarreraPorNombre(String nombre){

        if(nombre == null || nombre.isBlank()){

            return null;

        }

        String buscado =
                normalizar(nombre);

        return carreraRepositorio.findAll()
                .stream()
                .filter(
                        carrera ->
                                normalizar(
                                        carrera.getNombre()
                                ).equals(buscado)
                )
                .findFirst()
                .orElse(null);

    }

    private List<Carrera> resolverCarrerasPorNombre(
            List<String> nombresCarreras
    ){

        List<Carrera> carreras =
                new ArrayList<>();

        for(String nombre : nombresCarreras){

            Carrera carrera =
                    buscarCarreraPorNombre(nombre);

            if(carrera != null){

                carreras.add(carrera);

            }

        }

        return carreras;

    }

    private List<Carrera> resolverCarreras(
            List<Long> idsCarreras
    ){

        if(idsCarreras == null || idsCarreras.isEmpty()){

            return List.of();

        }

        List<Long> idsUnicos =
                idsCarreras.stream()
                        .distinct()
                        .toList();

        List<Carrera> carreras =
                carreraRepositorio.findAllById(idsUnicos);

        if(carreras.size() != idsUnicos.size()){

            throw new RuntimeException(
                    "Una o más carreras seleccionadas no existen"
            );

        }

        return carreras;

    }

    private CarreraRespuesta convertirCarrera(
            Carrera carrera
    ){

        return new CarreraRespuesta(
                carrera.getIdCarrera(),
                carrera.getNombre(),
                carrera.getFacultad().getIdFacultad(),
                carrera.getFacultad().getCodigo(),
                carrera.getFacultad().getNombre()
        );

    }

    public UsuarioRespuesta registrar(
            RegistrarUsuarioSolicitud datos
    ){

        List<CampoError> errores =
                new ArrayList<>();

        String nombre =
                datos.nombre() == null
                        ? ""
                        : datos.nombre().trim();

        String apellido =
                datos.apellido() == null
                        ? ""
                        : datos.apellido().trim();

        String carnetIdentidad =
                datos.carnetIdentidad() == null
                        ? ""
                        : datos.carnetIdentidad().trim();

        String correo =
                datos.correo() == null
                        ? ""
                        : datos.correo().trim();

        if(nombre.isBlank()){

            errores.add(
                    new CampoError(
                            "nombre",
                            "El nombre es obligatorio"
                    )
            );

        }
        else if(nombre.length() > 30){

            errores.add(
                    new CampoError(
                            "nombre",
                            "El nombre no puede superar los 30 caracteres"
                    )
            );

        }

        if(apellido.isBlank()){

            errores.add(
                    new CampoError(
                            "apellido",
                            "El apellido es obligatorio"
                    )
            );

        }
        else if(apellido.length() > 35){

            errores.add(
                    new CampoError(
                            "apellido",
                            "El apellido no puede superar los 35 caracteres"
                    )
            );

        }

        String codigoSis =
                datos.codigoSis() == null
                        ? null
                        : datos.codigoSis().trim();

        boolean codigoSisValido =
                codigoSis != null
                        && !codigoSis.isBlank();

        Rol rol = datos.idRol() == null
                ? buscarRolPorNombre("ESTUDIANTE")
                : rolRepositorio.findById(datos.idRol()).orElse(null);

        boolean esRolEstudiante =
                rol != null
                        && "estudiante".equals(
                                rolNombreNormalizado(rol.getNombreRol())
                        );

        if(utilizaCorreoEstudiantil(rol)){
            if(!codigoSisValido){
                errores.add(new CampoError("codigoSis", "El código SIS es obligatorio"));
            }
            correo = generarCorreoInstitucional(codigoSis);
        }

        if(!esRolEstudiante && carnetIdentidad.isBlank()){

            errores.add(
                    new CampoError(
                            "carnetIdentidad",
                            "El carnet de identidad es obligatorio"
                    )
            );

        }

        if(!carnetIdentidad.isBlank()
                && usuarioRepositorio
                        .findByCarnetIdentidad(carnetIdentidad)
                        .isPresent()){

            errores.add(
                    new CampoError(
                            "carnetIdentidad",
                            "El carnet de identidad ya está registrado"
                    )
            );

        }

        if(!carnetIdentidad.isBlank()
                && !soloDigitos(carnetIdentidad)){

            errores.add(
                    new CampoError(
                            "carnetIdentidad",
                            "El documento de identidad debe contener solo números"
                    )
            );

        }

        if(correo.isBlank()){
            if(!utilizaCorreoEstudiantil(rol)){
                errores.add(new CampoError("correo", "El correo es obligatorio"));
            }
        } else if(!EMAIL_PATRON.matcher(correo).matches()){
            errores.add(new CampoError("correo", "Correo electrónico inválido"));
        } else if(usuarioRepositorio.findByCorreo(correo).isPresent()){
            errores.add(new CampoError("correo", "El correo ya está registrado"));
        }

        if(codigoSisValido
                && usuarioRepositorio.findByCodigoSis(codigoSis).isPresent()){

            errores.add(
                    new CampoError(
                            "codigoSis",
                            "El código SIS ya está registrado"
                    )
            );

        }

        if(codigoSisValido && !soloDigitos(codigoSis)){

            errores.add(
                    new CampoError(
                            "codigoSis",
                            "Código inválido"
                    )
            );

        }

        if(rol == null){

            errores.add(
                    new CampoError(
                            "idRol",
                            "Rol no encontrado"
                    )
            );

        }

        if(datos.idsCarreras() != null
                && !datos.idsCarreras().isEmpty()){

            List<Long> idsUnicos =
                    datos.idsCarreras()
                            .stream()
                            .distinct()
                            .toList();

            if(carreraRepositorio
                    .findAllById(idsUnicos)
                    .size() != idsUnicos.size()){

                errores.add(
                        new CampoError(
                                "idsCarreras",
                                "Una o más carreras seleccionadas no existen"
                        )
                );

            }

        }

        if(!errores.isEmpty()){

            throw new ValidacionRegistroException(
                    errores
            );

        }

        Usuario usuario = new Usuario();

        usuario.setNombre(
                nombre
        );

        usuario.setApellido(
                apellido
        );

        usuario.setCarnetIdentidad(
                carnetIdentidad.isBlank()
                        ? null
                        : carnetIdentidad
        );

        usuario.setCorreo(
                correo
        );

        String contrasena;
        if (datos.contrasena() != null && !datos.contrasena().isBlank()) {
            contrasena = datos.contrasena().trim();
        } else if (esRolEstudiante) {
            contrasena = generarContrasenaEstudiante(
                    codigoSis,
                    nombre,
                    apellido
            );
        } else {
            contrasena = carnetIdentidad;
        }

        usuario.setContrasena(
                contrasena
        );

        if(codigoSis == null || codigoSis.isBlank()){

            usuario.setCodigoSis(
                    null
            );

        } else {

            usuario.setCodigoSis(
                    codigoSis
            );

        }

        usuario.setCarreras(
                resolverCarreras(
                        datos.idsCarreras()
                )
        );

        usuario.setActivo(
                datos.activo() == null
                        ? true
                        : datos.activo()
        );

        usuario.setRol(
                rol
        );

        usuario.setFechaCreacion(
                LocalDateTime.now()
        );

        return convertirRespuesta(
                usuarioRepositorio.save(usuario)
        );

    }
 
    @Transactional(readOnly = true)
    public UsuarioRespuesta buscarRespuesta(Long id){

        return convertirRespuesta(
                buscar(id)
        );

    }

        public Usuario modificar(
            Long id,
            ActualizarUsuarioSolicitud datos,
            Long idActor
    ){

        String nombre =
                datos.nombre() == null
                        ? ""
                        : datos.nombre().trim();

        String apellido =
                datos.apellido() == null
                        ? ""
                        : datos.apellido().trim();

        String carnetIdentidad =
                datos.carnetIdentidad() == null
                        ? ""
                        : datos.carnetIdentidad().trim();

        String correo =
                datos.correo() == null
                        ? ""
                        : datos.correo().trim();

        if(nombre.isBlank()){

            throw new RuntimeException(
                    "El nombre es obligatorio"
            );

        }

        if(nombre.length() > 30){

            throw new RuntimeException(
                    "El nombre no puede superar los 30 caracteres"
            );

        }

        String patronNombre = "^[A-Za-zÁÉÍÓÚáéíóúÑñÜü\\s]+$";

        if(!nombre.matches(patronNombre)){

            throw new RuntimeException(
                    "El nombre solo debe contener letras"
            );

        }

        if(apellido.isBlank()){

            throw new RuntimeException(
                    "El apellido es obligatorio"
            );

        }

        if(apellido.length() > 35){

            throw new RuntimeException(
                    "El apellido no puede superar los 35 caracteres"
            );

        }

        if(!apellido.matches(patronNombre)){

            throw new RuntimeException(
                    "Los apellidos solo deben contener letras"
            );

        }

        if(carnetIdentidad.isBlank()){

            throw new RuntimeException(
                    "El documento de identidad es obligatorio"
            );

        }

        if(correo.isBlank()){

            throw new RuntimeException(
                    "El correo es obligatorio"
            );

        }

        Usuario usuarioExistenteCorreo =
                usuarioRepositorio.findByCorreo(
                        correo
                )
                .orElse(null);

        if(usuarioExistenteCorreo != null
                && !usuarioExistenteCorreo
                        .getIdUsuario()
                        .equals(id)){

            throw new RuntimeException(
                    "El correo electrónico ingresado ya está registrado."
            );

        }

        Usuario usuarioExistenteCarnet =
                usuarioRepositorio.findByCarnetIdentidad(
                        carnetIdentidad
                )
                .orElse(null);

        if(usuarioExistenteCarnet != null
                && !usuarioExistenteCarnet
                        .getIdUsuario()
                        .equals(id)){

            throw new RuntimeException(
                    "El documento de identidad ingresado ya está asociado a otro usuario."
            );

        }

        Usuario usuario = buscar(id);

        if(datos.idRol() == null){

            throw new RuntimeException(
                    "El rol es obligatorio"
            );

        }

        Rol rol =
                rolRepositorio
                        .findById(datos.idRol())
                        .orElseThrow(
                                () -> new RuntimeException(
                                        "Rol no encontrado"
                                )
                        );

        validarCambioRol(
                usuario,
                rol,
                idActor
        );

        usuario.setNombre(
                nombre
        );

        usuario.setApellido(
                apellido
        );

        usuario.setCarnetIdentidad(
                carnetIdentidad
        );

        usuario.setCorreo(
                correo
        );

        if(datos.idsCarreras() != null){

            usuario.setCarreras(
                    resolverCarreras(
                            datos.idsCarreras()
                    )
            );

        }

        usuario.setCodigoSis(
                datos.codigoSis() == null
                        || datos.codigoSis().isBlank()
                        ? null
                        : datos.codigoSis()
        );

        usuario.setActivo(
                datos.activo() == null
                        ? true
                        : datos.activo()
        );

        usuario.setRol(
                rol
        );

        Usuario usuarioGuardado =
                usuarioRepositorio.save(usuario);

        String nombreRolDestino = usuarioGuardado.getRol() == null
                ? ""
                : String.valueOf(usuarioGuardado.getRol().getNombreRol()).trim();

        if("DOCENTE".equalsIgnoreCase(nombreRolDestino)){

            if(datos.idsMaterias() != null
                    && !datos.idsMaterias().isEmpty()){

                List<Long> idsMaterias =
                        datos.idsMaterias()
                                .stream()
                                .distinct()
                                .toList();

                List<Materia> materias =
                        materiaRepositorio.findAllById(
                                idsMaterias
                        );

                if(materias.size() != idsMaterias.size()){

                    throw new RuntimeException(
                            "Una o m�s materias seleccionadas no existen"
                    );

                }

                for(Materia materia : materias){

                    materia.setDocente(
                            usuarioGuardado
                    );

                }

                materiaRepositorio.saveAll(
                        materias
                );

            }

        }

        return usuarioGuardado;

    }

    private void validarCambioRol(
            Usuario usuario,
            Rol nuevoRol,
            Long idActor
    ){

        Rol rolActual = usuario.getRol();

        if(rolActual != null
                && nuevoRol.getIdRol() != null
                && nuevoRol.getIdRol().equals(rolActual.getIdRol())){

            return;

        }

        Usuario actor = idActor == null
                ? null
                : usuarioRepositorio.findById(idActor).orElse(null);

        String nombreRolActor = actor == null || actor.getRol() == null
                ? ""
                : String.valueOf(actor.getRol().getNombreRol()).trim();

        if(!"ADMINISTRADOR".equalsIgnoreCase(nombreRolActor)){

            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Solo un administrador puede cambiar el rol de un usuario."
            );

        }

    }

    private UsuarioRespuesta convertirRespuesta(
            Usuario usuario
    ){

        List<String> permisos =
                usuario.getRol()
                        .getPermisos()
                        .stream()
                        .map(
                                permiso ->
                                        permiso.getNombrePermiso()
                        )
                        .toList();

        List<MateriaRespuesta> materias;

        if ("ESTUDIANTE".equalsIgnoreCase(usuario.getRol().getNombreRol())) {
            materias = materiaEstudianteRepositorio
                    .findByEstudiante_IdUsuario(usuario.getIdUsuario())
                    .stream()
                    .map(inscripcion -> inscripcion.getMateria())
                    .map(materia -> new MateriaRespuesta(
                            materia.getIdMateria(),
                            materia.getAsignatura().getNombreAsignatura(),
                            materia.getGrupo()
                    ))
                    .toList();
        } else {
            materias = materiaRepositorio
                    .listarPorDocente(usuario.getIdUsuario())
                    .stream()
                    .map(materia -> new MateriaRespuesta(
                            materia.getIdMateria(),
                            materia.getAsignatura().getNombreAsignatura(),
                            materia.getGrupo()
                    ))
                    .toList();
        }

        return new UsuarioRespuesta(

                usuario.getIdUsuario(),

                usuario.getNombre(),

                usuario.getApellido(),

                usuario.getCarnetIdentidad(),

                usuario.getCorreo(),

                usuario.getCarreras() == null
                        ? List.of()
                        : usuario.getCarreras()
                                .stream()
                                .map(this::convertirCarrera)
                                .toList(),

                usuario.getCodigoSis(),

                usuario.getRol().getIdRol(),

                usuario.getRol().getNombreRol(),

                usuario.getActivo(),

                usuario.getFechaCreacion(),

                permisos,

                materias

        );

    }

}
