import test from "node:test";
import assert from "node:assert/strict";
import {
  leerUsuariosCSV,
  combinarValidaciones,
  validarFilaLocal,
  erroresDeCampo,
} from "./usuariosCsv.js";

const cabecera =
  "Nombres;Apellidos;Correo;Rol;Estado;Código universitario;Carreras";
const maria =
  '"María";"Quispe Mamani";"";"Estudiante";"Activo";"20200001";"Ingeniería de Sistemas"';
const sinNombre =
  ';"Flores Rojas";"";"Estudiante";"Activo";"20200002";"Ingeniería Electromecánica"';
const envolver = (texto) => '"' + texto.replaceAll('"', '""') + '"';

for (const sep of [";", ",", "\t"]) {
  for (const envuelta of [false, true]) {
    test(
      "Separador " + JSON.stringify(sep) + ", fila entrecomillada " + envuelta,
      () => {
        const csv = [cabecera, maria, sinNombre]
          .map((linea) => {
            const texto = linea.replaceAll(";", sep);
            return envuelta ? envolver(texto) : texto;
          })
          .join("\r\n");
        const filas = leerUsuariosCSV("\uFEFF" + csv);
        assert.deepEqual(
          filas.map((f) => f.fila),
          [2, 3],
        );
        assert.equal(filas[0].nombres, "María");
        assert.equal(filas[1].apellidos, "Flores Rojas");
        assert.deepEqual(validarFilaLocal(filas[0]), []);
        const errores = ["El nombre es obligatorio"];
        const resultado = combinarValidaciones(
          [
            { fila: 2, estado: "Activo" },
            { fila: 3, observaciones: errores },
          ],
          filas,
        );
        assert.equal(resultado[0].estado, "Activo");
        assert.equal(resultado[1].estado, "Inválido");
        assert.deepEqual(resultado[1].observaciones, errores);
        assert.equal(erroresDeCampo(resultado[1], "nombres"), errores[0]);
        assert.equal(erroresDeCampo(resultado[1], "apellidos"), "");
      },
    );
  }
}
test("Sin cabecera conserva la primera persona", () => {
  assert.equal(leerUsuariosCSV(maria)[0].fila, 1);
});
test("Respeta separadores internos, comillas y líneas vacías", () => {
  const filas = leerUsuariosCSV(
    [cabecera, "", maria.replace("María", 'María; ""M""\nLuz'), sinNombre].join(
      "\n",
    ),
  );
  assert.equal(filas[0].nombres, 'María; "M"\nLuz');
  assert.deepEqual(
    filas.map((f) => f.fila),
    [3, 5],
  );
});
test("Informa la fila de una comilla sin cerrar", () => {
  assert.throws(() => leerUsuariosCSV(cabecera + '\n"María;Flores'), /Fila 2/);
});
test("No interpreta una columna suelta como una lista de usuarios", () => {
  assert.throws(() => leerUsuariosCSV("Nombres\nMaría"), /columnas/);
});
