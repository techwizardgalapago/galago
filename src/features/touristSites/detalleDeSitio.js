// Formato de los datos de un sitio turistico para su ficha.

// `visitMinTime` es un campo de duracion de Airtable: llega en segundos.
export const formatearTiempoMinimo = (segundos) => {
  const total = Math.round(Number(segundos) / 60);
  if (!Number.isFinite(total) || total <= 0) return null;
  const horas = Math.floor(total / 60);
  const minutos = total % 60;
  if (!horas) return `${minutos} min`;
  if (!minutos) return `${horas} h`;
  return `${horas} h ${minutos} min`;
};

// Textos largos de Airtable con una cosa por linea (reglas, que puedes ver).
// Se quitan las viñetas que alguien escriba a mano para no duplicarlas.
export const lineasDeTexto = (texto) =>
  String(texto ?? "")
    .split("\n")
    .map((linea) => linea.replace(/^\s*[-•*]\s*/, "").trim())
    .filter(Boolean);
