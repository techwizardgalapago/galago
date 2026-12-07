// Las categorias de eventos: de donde salen, que color llevan y como se filtra
// por ellas.
//
// Una categoria no es un campo de Airtable: es una etiqueta de `eventTags`.
// Eso significa que el conjunto de categorias cambia solo segun lo que la
// gente publique, y que no hay ninguna lista fija contra la que validar. De
// ahi que todo aqui trabaje con el texto tal cual llega y compare normalizado.

import { IDIOMA_APP } from "../idioma";

// Se reexporta: hay codigo que lo toma de aqui.
export { IDIOMA_APP };

export const PALETA = ["#ED8924", "#EA78BF", "#904CCC", "#009CAD"];

// Los tags que se ofrecen al crear o editar un evento. Son los valores que se
// GUARDAN, y tienen que coincidir con las opciones del multiple select
// `eventTags` de Airtable, que estan en ingles: una que no exista alli hace
// que Airtable rechace el evento entero. "Other" es para lo que no encaja en
// ninguno de los demas.
//
// Lo que ve la persona no es este valor sino su traduccion: ver nombreDeTag.
export const EVENT_TAGS = [
  "Live Music",
  "Community Art",
  "Food Experience",
  "Movies",
  "Open Air",
  "Drinks & Cocktails",
  "Other",
];


// Traduccion de cada tag guardado en Airtable al idioma de la app. La clave
// va normalizada (sin tildes, minusculas) para que 'Live music' o
// '#Live Music' escritos a mano en Airtable tambien se traduzcan.
const TRADUCCION_TAGS = {
  "live music": { es: "Música en vivo", en: "Live Music" },
  "community art": { es: "Arte comunitario", en: "Community Art" },
  "food experience": { es: "Gastronomía", en: "Food Experience" },
  movies: { es: "Cine", en: "Movies" },
  "open air": { es: "Al aire libre", en: "Open Air" },
  "drinks & cocktails": { es: "Bebidas y cócteles", en: "Drinks & Cocktails" },
  other: { es: "Otros", en: "Other" },
};

// El nombre de un tag en el idioma de la app. Uno sin traduccion (alguien lo
// escribio a mano en Airtable) se muestra tal cual, sin la almohadilla.
export const nombreDeTag = (tag, idioma = IDIOMA_APP) => {
  const limpio = limpiarEtiqueta(tag);
  return TRADUCCION_TAGS[normalizarTexto(limpio)]?.[idioma] || limpio;
};

export const TODAS_LAS_ISLAS = "Todas";

export const normalizarTexto = (value) =>
  String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();

// `eventTags` llega de tres formas distintas segun por donde haya pasado el
// evento: array desde la API, JSON en texto desde SQLite, o lista separada por
// comas si alguien lo escribio a mano en Airtable.
export const parseTags = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value !== "string") return [];

  const trimmed = value.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.filter(Boolean);
    } catch (_error) {
      // No era JSON valido: se cae al corte por comas de abajo.
    }
  }
  return trimmed
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
};

// La almohadilla es cosmetica y no siempre esta: 'Musica' y '#Musica' son la
// misma categoria y tienen que contarse juntas.
export const limpiarEtiqueta = (tag) => String(tag ?? "").replace(/^#/, "").trim();

export const etiquetasDeEvento = (event) =>
  parseTags(event?.eventTags).map(limpiarEtiqueta).filter(Boolean);

// El color sale del nombre, no del puesto en el ranking. Si saliera del puesto,
// una categoria cambiaria de color en cuanto otra la adelantara en numero de
// eventos, y la ficha de la lista no podria coincidir con su chip sin
// arrastrar el color por la URL.
//
// Los tags que ofrece la app (EVENT_TAGS) tienen cada uno su color fijo y
// distinto: con la cuenta de abajo y solo 4 colores, 5 de los 7 caian en el
// mismo naranja. La cuenta queda para los tags escritos a mano en Airtable.
const COLOR_DE_TAG = {
  "live music": "#EA78BF",
  "community art": "#904CCC",
  "food experience": "#ED8924",
  movies: "#009CAD",
  "open air": "#259D4E",
  "drinks & cocktails": "#0068AD",
  other: "#7A8282",
};

export const colorDeCategoria = (tag) => {
  const texto = normalizarTexto(limpiarEtiqueta(tag));
  if (COLOR_DE_TAG[texto]) return COLOR_DE_TAG[texto];
  let suma = 0;
  for (let i = 0; i < texto.length; i += 1) suma = (suma * 31 + texto.charCodeAt(i)) % 100000;
  return PALETA[suma % PALETA.length];
};

export const categoriasPopulares = (events = [], limite = 4) => {
  const cuentas = new Map();
  events.forEach((event) => {
    // Un evento etiquetado dos veces con lo mismo no vale por dos.
    new Set(etiquetasDeEvento(event).map(normalizarTexto)).forEach((clave) => {
      const previo = cuentas.get(clave);
      if (previo) previo.total += 1;
      else {
        const original = etiquetasDeEvento(event).find(
          (t) => normalizarTexto(t) === clave
        );
        cuentas.set(clave, { label: original, total: 1 });
      }
    });
  });

  return Array.from(cuentas.values())
    .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, "es"))
    .slice(0, limite)
    .map(({ label, total }) => ({
      label,
      total,
      color: colorDeCategoria(label),
    }));
};

export const esDeCategoria = (event, tag) => {
  const buscada = normalizarTexto(limpiarEtiqueta(tag));
  if (!buscada) return false;
  return etiquetasDeEvento(event).some((t) => normalizarTexto(t) === buscada);
};

export const islaDeEvento = (event) =>
  String(event?.eventIslandLocation ?? "").trim();

// Solo las islas que tienen algo en esta categoria. Ofrecer una isla vacia es
// ofrecer un callejon sin salida.
export const islasDeCategoria = (events = [], tag) => {
  const vistas = new Map();
  events.filter((event) => esDeCategoria(event, tag)).forEach((event) => {
    const isla = islaDeEvento(event);
    if (!isla) return;
    const clave = normalizarTexto(isla);
    if (!vistas.has(clave)) vistas.set(clave, isla);
  });
  return [
    TODAS_LAS_ISLAS,
    ...Array.from(vistas.values()).sort((a, b) => a.localeCompare(b, "es")),
  ];
};

const momentoDe = (event) => {
  const t = new Date(event?.eventDate ?? event?.startTime ?? 0).getTime();
  return Number.isNaN(t) ? 0 : t;
};

/**
 * Los eventos de una categoria, opcionalmente de una sola isla.
 *
 * Orden: primero lo que esta por venir, de lo mas proximo a lo mas lejano, y
 * detras lo ya pasado de lo mas reciente a lo mas antiguo. Ordenar todo por
 * fecha a secas dejaria arriba los eventos del ano pasado, que es justo lo que
 * nadie esta buscando; esconderlos del todo perderia los que acaban de
 * terminar, que todavia dicen algo de la categoria.
 */
export const eventosDeCategoria = (events = [], { tag, isla, ahora = Date.now() } = {}) => {
  const porIsla = normalizarTexto(isla);
  const filtraIsla = Boolean(porIsla) && porIsla !== normalizarTexto(TODAS_LAS_ISLAS);

  const encontrados = events.filter((event) => {
    if (!esDeCategoria(event, tag)) return false;
    if (!filtraIsla) return true;
    return normalizarTexto(islaDeEvento(event)) === porIsla;
  });

  const porVenir = encontrados
    .filter((e) => momentoDe(e) >= ahora)
    .sort((a, b) => momentoDe(a) - momentoDe(b));
  const pasados = encontrados
    .filter((e) => momentoDe(e) < ahora)
    .sort((a, b) => momentoDe(b) - momentoDe(a));

  return [...porVenir, ...pasados];
};

export const yaPaso = (event, ahora = Date.now()) => momentoDe(event) < ahora;

/**
 * El enlace a la lista de una categoria.
 *
 * Vive aqui y no suelto en cada pantalla porque lo arman tres sitios: el chip
 * del landing, el cambio de isla dentro de la lista y la vuelta desde el
 * detalle de un evento. Las etiquetas llevan espacios, tildes y hasta '&'
 * ('Arte & Cultura'), asi que sin codificar el enlace se parte por la mitad.
 */
export const hrefDeCategoria = (tag, isla) => {
  const base = `/(tabs)/hoy-en-la-isla/categoria/${encodeURIComponent(limpiarEtiqueta(tag))}`;
  if (!isla || normalizarTexto(isla) === normalizarTexto(TODAS_LAS_ISLAS)) return base;
  return `${base}?isla=${encodeURIComponent(isla)}`;
};
