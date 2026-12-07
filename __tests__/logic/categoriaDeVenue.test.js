// La categoria de Locales de un Venue: el primer tramo de la ruta de su ficha.
import { getCategoryForVenue } from "../../src/features/venues/categoriaDeVenue";

describe("categoria de un local", () => {
  it("sale de venueCategory, con o sin tildes", () => {
    expect(getCategoryForVenue({ venueCategory: "Bar" })).toBe("nocturna");
    expect(getCategoryForVenue({ venueCategory: "Café" })).toBe("alimentos");
    expect(getCategoryForVenue({ venueCategory: "Centro Turístico" })).toBe("actividades");
    expect(getCategoryForVenue({ venueCategory: "Hostal" })).toBe("hoteles");
  });

  it("sin categoria, o sin el local cargado, va a alimentos", () => {
    expect(getCategoryForVenue({})).toBe("alimentos");
    expect(getCategoryForVenue(undefined)).toBe("alimentos");
  });
});
