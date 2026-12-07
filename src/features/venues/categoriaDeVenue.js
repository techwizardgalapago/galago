// La categoria de Locales (alimentos, hoteles...) a la que pertenece un Venue
// segun su `venueCategory`. Es el primer tramo de la ruta de su ficha:
// /(tabs)/locales/<categoria>/<venueID>.

export const CATEGORY_VENUE_TYPES = {
  alimentos: ["restaurante", "café", "cafe"],
  hoteles: ["hotel", "hostal", "alojamiento", "hospedaje"],
  actividades: ["teatro", "spa", "museo", "centro turistico", "casa cultural", "parque", "otro"],
  nocturna: ["club", "bar"],
  tiendas: ["tienda", "souvenirs"],
};

const normalizeToken = (v) =>
  String(v ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

// Uno sin categoria conocida va a "alimentos", la primera de Locales.
export const getCategoryForVenue = (venue) => {
  const cat = normalizeToken(venue?.venueCategory ?? "");
  for (const [key, types] of Object.entries(CATEGORY_VENUE_TYPES)) {
    if (types.some((t) => cat.includes(normalizeToken(t)))) return key;
  }
  return "alimentos";
};
