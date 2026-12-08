// Tags de filtrado de los sitios turisticos (Descubre las islas).
//
// Un tag casa con un sitio de dos formas, como los de los locales
// (features/venues/categoryTags.js):
//   1. Por `siteTags`, las etiquetas del propio sitio en Airtable
//      ("#snorkel", "#fauna"...). El '#' y las mayusculas no cuentan.
//   2. Por `siteCategory`, cuando el tipo de sitio ya lo implica: una "Playa"
//      es Playa y un "Sendero" es Senderismo sin necesidad de etiquetarlos.
//
// Cada tag acepta varias etiquetas de Airtable: "Fauna y flora" casa con
// #fauna y con #flora, y "Educativo" con #educativo y con #historia.

const tag = (label, etiquetas, categorias = []) => ({ label, etiquetas, categorias });

export const TAGS_DE_SITIO = [
  tag("Senderismo", ["senderismo"], ["sendero"]),
  tag("Snorkel", ["snorkel"]),
  tag("Playa", ["playa"], ["playa"]),
  tag("Fauna y flora", ["fauna", "flora", "fauna y flora"], ["reserva"]),
  tag("Educativo", ["educativo", "historia"]),
];

const normalizar = (valor) =>
  String(valor ?? "")
    .trim()
    .replace(/^#/, "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

// Llegan como lista (Airtable) o, por si acaso, como texto con comas.
const etiquetasDelSitio = (sitio) => {
  const raw = sitio?.siteTags;
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") return raw.split(",");
  return [];
};

export const sitioCasaConTag = (sitio, tagDef) => {
  if (!tagDef) return false;
  const etiquetas = etiquetasDelSitio(sitio).map(normalizar);
  if (tagDef.etiquetas.some((e) => etiquetas.includes(normalizar(e)))) return true;
  const categoria = normalizar(sitio?.siteCategory);
  return Boolean(categoria) && tagDef.categorias.some((c) => categoria === normalizar(c));
};

// Sin tags no se filtra. Con varios basta con que cumpla uno: son
// alternativas ("quiero playa o snorkel"), como en los locales.
export const sitioCasaConTags = (sitio, tags = []) =>
  tags.length === 0 || tags.some((t) => sitioCasaConTag(sitio, t));
