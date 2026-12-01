package com.lacomarcasoft.repository;


import com.lacomarcasoft.modelo.Rol;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;



@Repository
public interface RolRepositorio 
        extends JpaRepository<Rol,Long> {

    @Query("SELECT COUNT(r) > 0 FROM Rol r WHERE LOWER(TRIM(r.nombreRol)) = LOWER(TRIM(:nombre))")
    boolean existeNombreNormalizado(@Param("nombre") String nombre);


}
