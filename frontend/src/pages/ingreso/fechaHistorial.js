export function fechaHistorial(valor) {
  if (!valor) return "—";
  return new Intl.DateTimeFormat("es-BO", {
    timeZone: "America/La_Paz",
    dateStyle: "short",
    timeStyle: "medium",
  }).format(new Date(valor));
}
