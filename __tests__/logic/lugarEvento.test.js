// maps.js importa react-native y la API; aqui solo interesa extraerUrl.
jest.mock("react-native", () => ({ Platform: { OS: "ios" } }));
jest.mock("../../src/services/api", () => ({ api: {} }));
jest.mock("../../src/utils/maps", () => ({
  extraerUrl: jest.requireActual("../../src/utils/maps").extraerUrl,
  getCoordsFromGoogleMapsLink: jest.fn(),
}));

import { getCoordsFromGoogleMapsLink } from "../../src/utils/maps";
import {
  LUGAR_A_MANO,
  islaDesdeTexto,
  venueEnIsla,
  organizadorDelEvento,
  lugarInicial,
  lugarDesdeEvento,
  validarLugar,
  camposDelLugar,
} from "../../src/utils/lugarEvento";

const bar = { venueID: "recBAR", venueName: "Bar", venueLocation: "Isla San Cristóbal", negocio: true };
const parque = { venueID: "recPARQUE", venueName: "Parque", venueLocation: "Isla Santa Cruz", negocio: false };

const aMano = {
  isla: "Isabela",
  organizadorID: "recBAR",
  venueID: LUGAR_A_MANO,
  nombre: " Salida de la carrera ",
  direccion: " Entre Conocarpus y Escalecia ",
  mapsUrl: "",
};

describe("lugar de un evento", () => {
  it("reconoce la isla con o sin 'Isla' y sin tildes", () => {
    expect(islaDesdeTexto("Isla San Cristóbal")).toBe("San Cristóbal");
    expect(islaDesdeTexto(["Isla Santa Cruz"])).toBe("Santa Cruz");
    expect(islaDesdeTexto("san cristobal")).toBe("San Cristóbal");
    expect(islaDesdeTexto("")).toBe("");
    expect(venueEnIsla(parque, "Santa Cruz")).toBe(true);
    expect(venueEnIsla(parque, "Isabela")).toBe(false);
  });

  it("un evento viejo, sin organizador, lo organiza su lugar", () => {
    expect(organizadorDelEvento({ eventVenueID: ["recBAR"] })).toBe("recBAR");
    expect(
      organizadorDelEvento({ eventVenueID: ["recPARQUE"], eventOrganizerVenueID: ["recBAR"] })
    ).toBe("recBAR");
    // SQLite los guarda sueltos, no en lista.
    expect(organizadorDelEvento({ eventVenueID: null, eventOrganizerVenueID: "recBAR" })).toBe("recBAR");
  });

  it("desde la ficha de un negocio, ese negocio organiza, es el lugar y fija la isla", () => {
    expect(lugarInicial({ preselectedVenueID: "recBAR", myVenues: [bar] })).toMatchObject({
      organizadorID: "recBAR",
      venueID: "recBAR",
      isla: "San Cristóbal",
    });
  });

  it("lee un evento con el lugar escrito a mano", () => {
    const lugar = lugarDesdeEvento(
      {
        eventOrganizerVenueID: ["recBAR"],
        lugarNombre: "Malecón",
        lugarDireccion: "Av. Charles Darwin",
        islaEvento: "Isabela",
        eventIslandLocation: ["Isla Isabela"],
      },
      [bar]
    );
    expect(lugar).toMatchObject({ venueID: LUGAR_A_MANO, nombre: "Malecón", isla: "Isabela" });
  });

  it("pide organizador, lugar y, si es a mano, nombre y direccion", () => {
    expect(validarLugar({ ...aMano, organizadorID: "" })).toMatch(/organiza/);
    expect(validarLugar({ ...aMano, venueID: "" })).toMatch(/lugar/);
    expect(validarLugar({ ...aMano, direccion: " " })).toMatch(/dirección/);
    expect(validarLugar({ ...aMano, mapsUrl: "no es un enlace" })).toMatch(/Google Maps/);
    expect(validarLugar(aMano)).toBe("");
  });

  it("al crear con un lugar de la lista solo manda el enlace", async () => {
    const campos = await camposDelLugar({ ...aMano, venueID: "recPARQUE" });
    expect(campos).toEqual({ eventOrganizerVenueID: ["recBAR"], eventVenueID: ["recPARQUE"] });
  });

  it("al editar hacia un lugar de la lista borra lo escrito a mano", async () => {
    const campos = await camposDelLugar({ ...aMano, venueID: "recPARQUE" }, { limpiar: true });
    expect(campos).toMatchObject({ eventVenueID: ["recPARQUE"], lugarNombre: null, islaEvento: null });
  });

  it("a mano: recorta los textos, quita el enlace del lugar de la lista al editar y saca las coordenadas", async () => {
    getCoordsFromGoogleMapsLink.mockResolvedValueOnce({ latitude: -0.95, longitude: -90.96 });
    const campos = await camposDelLugar(
      { ...aMano, mapsUrl: "Salida\nhttps://maps.app.goo.gl/abc" },
      { limpiar: true }
    );
    expect(campos).toMatchObject({
      eventVenueID: [],
      islaEvento: "Isabela",
      lugarNombre: "Salida de la carrera",
      lugarDireccion: "Entre Conocarpus y Escalecia",
      lugarMapsUrl: "https://maps.app.goo.gl/abc",
      lugarLatitud: -0.95,
      lugarLongitud: -90.96,
    });
  });

  it("si el enlace no se entiende, se guarda igual sin coordenadas", async () => {
    getCoordsFromGoogleMapsLink.mockRejectedValueOnce(new Error("sin red"));
    jest.spyOn(console, "warn").mockImplementation(() => {});
    const campos = await camposDelLugar({ ...aMano, mapsUrl: "https://maps.app.goo.gl/abc" });
    expect(campos.lugarMapsUrl).toBe("https://maps.app.goo.gl/abc");
    expect(campos).not.toHaveProperty("lugarLatitud");
    expect(campos).not.toHaveProperty("eventVenueID");
  });
});
