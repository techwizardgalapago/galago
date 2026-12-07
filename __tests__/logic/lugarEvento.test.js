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

describe("abrir el lugar de un evento en Google Maps", () => {
  const { urlDeMapsDelEvento } = require("../../src/utils/lugarEvento");

  it("a mano con link: abre el link que pegaron, sin el texto de delante", () => {
    expect(
      urlDeMapsDelEvento({
        lugarNombre: "Mi Caleta Inn",
        lugarMapsUrl: "https://maps.app.goo.gl/FDu1SdRqC9biFftQ7?g_st=ac",
        lugarLatitud: -0.73,
        lugarLongitud: -90.31,
      })
    ).toBe("https://maps.app.goo.gl/FDu1SdRqC9biFftQ7?g_st=ac");
  });

  it("a mano sin link: usa sus coordenadas", () => {
    expect(
      urlDeMapsDelEvento({ lugarNombre: "Salida", lugarLatitud: -0.95, lugarLongitud: -90.96 })
    ).toBe("https://www.google.com/maps/search/?api=1&query=-0.95,-90.96");
  });

  it("lugar de la lista: usa las coordenadas del Venue", () => {
    expect(
      urlDeMapsDelEvento(
        { eventVenueID: ["recPARQUE"], eventVenueName: ["Parque"] },
        { venueID: "recPARQUE", latitude: -0.74, longitude: -90.31 }
      )
    ).toBe("https://www.google.com/maps/search/?api=1&query=-0.74,-90.31");
  });

  it("sin coordenadas: busca por nombre, direccion e isla", () => {
    const url = urlDeMapsDelEvento({
      eventVenueID: ["recPARQUE"],
      eventVenueName: ["Parque"],
      direccionVenues: ["Av. Darwin"],
      eventIslandLocation: ["Isla Santa Cruz"],
    });
    expect(decodeURIComponent(url)).toBe(
      "https://www.google.com/maps/search/?api=1&query=Parque, Av. Darwin, Isla Santa Cruz, Galápagos"
    );
  });

  it("sin nada con que buscar, no hay link", () => {
    expect(urlDeMapsDelEvento({ eventName: "X" })).toBe("");
    expect(urlDeMapsDelEvento(null)).toBe("");
  });
});

describe("evento creado sin negocio, por una persona", () => {
  const {
    ORGANIZA_PERSONA,
    organizadorDelEvento,
    esEventoMio,
    lugarInicial,
    lugarDesdeEvento,
    camposDelLugar,
    nombreDelOrganizador,
  } = require("../../src/utils/lugarEvento");

  // Una persona organiza algo en el bar de otro.
  const eventoDePersona = { eventUsers: ["recYO"], eventVenueID: ["recBAR"] };

  it("el bar donde se celebra no pasa por organizador", () => {
    expect(organizadorDelEvento(eventoDePersona)).toBeNull();
    expect(esEventoMio(eventoDePersona, { userID: "recYO", venueIDs: [] })).toBe(true);
    expect(esEventoMio(eventoDePersona, { userID: "recDUENO", venueIDs: ["recBAR"] })).toBe(false);
    // Los de negocio siguen igual, tambien los viejos sin organizador.
    expect(esEventoMio({ eventVenueID: ["recBAR"] }, { userID: "recDUENO", venueIDs: ["recBAR"] })).toBe(true);
  });

  it("quien no tiene negocios organiza como persona; con negocios elige", () => {
    expect(lugarInicial({ myVenues: [] }).organizadorID).toBe(ORGANIZA_PERSONA);
    expect(lugarInicial({ myVenues: [bar, parque] }).organizadorID).toBe("");
    expect(lugarDesdeEvento(eventoDePersona).organizadorID).toBe(ORGANIZA_PERSONA);
  });

  it("guarda a la persona en eventUsers y, al editar, quita el negocio", async () => {
    const lugar = { ...aMano, organizadorID: ORGANIZA_PERSONA, venueID: "recBAR" };
    expect(await camposDelLugar(lugar, { userID: "recYO" })).toEqual({
      eventUsers: ["recYO"],
      eventVenueID: ["recBAR"],
    });
    expect(await camposDelLugar(lugar, { userID: "recYO", limpiar: true })).toMatchObject({
      eventUsers: ["recYO"],
      eventOrganizerVenueID: [],
    });
    await expect(camposDelLugar(lugar)).rejects.toThrow(/Inicia sesión/);
  });

  it("al pasar a un negocio, al editar se quita la persona", async () => {
    const campos = await camposDelLugar({ ...aMano, venueID: "recBAR" }, { userID: "recYO", limpiar: true });
    expect(campos).toMatchObject({ eventOrganizerVenueID: ["recBAR"], eventUsers: [] });
  });

  it("'Organiza' muestra el nombre de la persona o del negocio", () => {
    expect(nombreDelOrganizador({ organizadorID: ORGANIZA_PERSONA }, { nombrePersona: " Ana Pérez " })).toBe("Ana Pérez");
    expect(nombreDelOrganizador({ organizadorID: "recBAR" }, { myVenues: [bar] })).toBe("Bar");
    expect(nombreDelOrganizador({ organizadorID: ORGANIZA_PERSONA }, {})).toBeUndefined();
  });
});

describe("el circulo de la ficha muestra a quien organiza", () => {
  const { imagenDelOrganizador } = require("../../src/utils/lugarEvento");
  const conLogo = { ...bar, venueImage: [{ permanentUrl: "https://cdn/logo.jpg", filename: "logo.jpg" }] };
  const portada = [{ permanentUrl: "https://cdn/evento.jpg", filename: "evento.jpg" }];

  it("un negocio: su primera foto", () => {
    expect(
      imagenDelOrganizador({ eventOrganizerVenueID: ["recBAR"], eventImage: portada }, [conLogo])
    ).toEqual({ uri: "https://cdn/logo.jpg" });
  });

  it("una persona: su gosito, aunque el evento sea en un bar con fotos", () => {
    expect(
      imagenDelOrganizador(
        { eventUsers: ["recYO"], eventVenueID: ["recBAR"], avatarOrganizador: ["surf"] },
        [conLogo]
      )
    ).toEqual({ gosito: "surf" });
    // Sin el lookup, gosito vacio: avatarPorClave pone el de por defecto.
    expect(imagenDelOrganizador({ eventUsers: ["recYO"] })).toEqual({ gosito: "" });
  });

  it("un negocio sin fotos o que no se tiene a mano: la portada del evento", () => {
    expect(
      imagenDelOrganizador({ eventOrganizerVenueID: ["recBAR"], eventImage: portada }, [bar])
    ).toEqual({ uri: "https://cdn/evento.jpg" });
    expect(imagenDelOrganizador({ eventOrganizerVenueID: ["recOTRO"] }, [])).toBeNull();
  });
});
