
package com.lacomarcasoft.modelo;

import jakarta.persistence.*;
import java.time.OffsetDateTime;

@Entity
@org.hibernate.annotations.SQLRestriction("id_materia IN (SELECT mv.id_materia FROM academico.materia_visible mv)")
@Table(name = "qr_inscripcion", schema = "academico")
public class QrInscripcion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id_qr")
    private Long idQr;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "id_materia", nullable = false)
    private Materia materia;

    @Column(name = "token_hash", nullable = false, unique = true, length = 64)
    private String tokenHash;
    
    @Column(name = "token_cifrado", columnDefinition = "TEXT")
    private String tokenCifrado;

    @Column(name = "fecha_creacion", nullable = false,
            insertable = false, updatable = false)
    private OffsetDateTime fechaCreacion;

    @Column(name = "fecha_expiracion", nullable = false)
    private OffsetDateTime fechaExpiracion;

    @Column(name = "revocado", nullable = false)
    private boolean revocado = false;

    public QrInscripcion() {}

    public Long getIdQr() {
        return idQr;
    }

    public void setIdQr(Long idQr) {
        this.idQr = idQr;
    }

    public Materia getMateria() {
        return materia;
    }

    public void setMateria(Materia materia) {
        this.materia = materia;
    }

    public String getTokenHash() {
        return tokenHash;
    }

    public void setTokenHash(String tokenHash) {
        this.tokenHash = tokenHash;
    }

    public OffsetDateTime getFechaCreacion() {
        return fechaCreacion;
    }

    public OffsetDateTime getFechaExpiracion() {
        return fechaExpiracion;
    }

    public void setFechaExpiracion(OffsetDateTime fechaExpiracion) {
        this.fechaExpiracion = fechaExpiracion;
    }

    public boolean isRevocado() {
        return revocado;
    }

    public void setRevocado(boolean revocado) {
        this.revocado = revocado;
    }

    public String getTokenCifrado() {
         return tokenCifrado;
    }

    public void setTokenCifrado(String tokenCifrado) {
          this.tokenCifrado = tokenCifrado;
    }

}
