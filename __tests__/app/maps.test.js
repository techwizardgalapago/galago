import { Platform } from "react-native";
import {
  extraerUrl,
  extractLatLngFromGoogleMapsUrl,
  extractLatLngFromPlusCode,
  extractLatLngFromDMS,
  decodificarPlusCode,
  getCoordsFromGoogleMapsLink,
} from "../../src/utils/maps";
import { api } from "../../src/services/api";

jest.mock("../../src/services/api", () => ({
  api: { get: jest.fn() },
  API_URL: "https://api.galago.ec/api/v1/",
  buildApiUrl: (p = "") => `https://api.galago.ec/api/v1/${p}`,
  setAuthHeader: jest.fn(),
  setUnauthorizedHandler: jest.fn(),
}));

const isWeb = Platform.OS === "web";
const GALAPAGOS = { latitude: -0.7435, longitude: -90.3139 };

afterEach(() => {
  jest.clearAllMocks();
});

// Compartir un sitio desde la APP de Google Maps no copia la URL sola: copia
// el nombre del lugar y debajo el enlace. Desde Maps en el navegador se copia
// la URL pelada. Por eso 'los de la app no servian y los de la web si': el
// texto entero se mandaba al backend como si fuera una direccion.
describe("extraerUrl", () => {
  const ENLACE = "https://maps.app.goo.gl/99AHGCnaU95i9JxS6?g_st=aw";

  it("saca el enlace del texto que comparte la app de Maps", () => {
    expect(extraerUrl(`FUNDAR GALAPAGOS\n${ENLACE}`)).toBe(ENLACE);
  });

  it("tambien cuando el enlace viene dentro de una frase", () => {
    expect(extraerUrl(`Mira este sitio en Google Maps ${ENLACE}`)).toBe(ENLACE);
  });

  it("deja intacta una URL pelada, como la que se copia desde la web", () => {
    expect(extraerUrl(ENLACE)).toBe(ENLACE);
  });

  it("quita la puntuacion que quede pegada al final", () => {
    expect(extraerUrl(`Esta aqui: ${ENLACE}.`)).toBe(ENLACE);
    expect(extraerUrl(`(${ENLACE})`)).toBe(ENLACE);
  });

  it("se queda con el primer enlace si hay varios", () => {
    expect(extraerUrl(`${ENLACE} y tambien https://otro.ejemplo/x`)).toBe(ENLACE);
  });

  it("no se rompe con texto sin enlaces ni con entradas vacias", () => {
    expect(extraerUrl("sin enlaces aqui")).toBe("sin enlaces aqui");
    expect(extraerUrl(null)).toBe("");
    expect(extraerUrl(undefined)).toBe("");
  });
});

describe(`extractLatLngFromGoogleMapsUrl`, () => {

  it("prefiere el pin exacto (!3d!4d) sobre el centro del mapa (@)", () => {
    const url =
      "https://www.google.com/maps/place/X/@-0.9999,-90.9999,17z/data=!3m1!4b1!4m5!3m4!1s0x0:0x0!8m2!3d-0.7435!4d-90.3139";
    expect(extractLatLngFromGoogleMapsUrl(url)).toEqual(GALAPAGOS);
  });

  it.each([
    ["@lat,lng", "https://www.google.com/maps/@-0.7435,-90.3139,17z"],
    ["query=", "https://www.google.com/maps/search/?api=1&query=-0.7435,-90.3139"],
    ["ll=", "https://maps.google.com/maps?ll=-0.7435,-90.3139&z=17"],
    ["q=", "https://www.google.com/maps/search?q=-0.7435,-90.3139"],
  ])("entiende el formato %s", (_nombre, url) => {
    expect(extractLatLngFromGoogleMapsUrl(url)).toEqual(GALAPAGOS);
  });

  it("tolera espacios alrededor de la URL", () => {
    expect(
      extractLatLngFromGoogleMapsUrl("  https://www.google.com/maps/@-0.7435,-90.3139,17z  ")
    ).toEqual(GALAPAGOS);
  });

  it("devuelve null ante entradas sin coordenadas", () => {
    expect(extractLatLngFromGoogleMapsUrl(null)).toBeNull();
    expect(extractLatLngFromGoogleMapsUrl("")).toBeNull();
    expect(extractLatLngFromGoogleMapsUrl("https://example.com")).toBeNull();
    expect(
      extractLatLngFromGoogleMapsUrl("https://www.google.com/maps/place/La+Nube")
    ).toBeNull();
  });
});

// El link corto que comparte la app de Maps a veces lleva a una URL sin
// coordenadas, solo con el nombre y un Plus Code. Asi fallo 'Mi Caleta Inn'.
const SIN_COORDENADAS =
  "https://www.google.com/maps/place/7M6Q%2B5Q7+Mi+Caleta+Inn,+Daphne+y+Petrel,+Barrio+El+Eden,+Puerto+Ayora/data=!4m2!3m1!1s0x9aaa5d437d673a15:0xf13ad9ca643008ad!18m1!1e1?utm_source=mstt_1&entry=gps";
const MI_CALETA_INN = { latitude: -0.7395875, longitude: -90.3105781 };

describe("Plus Codes", () => {
  it("decodifica un codigo completo (ejemplo oficial de Open Location Code)", () => {
    expect(decodificarPlusCode("8FVC9G8F+6X")).toEqual({
      latitude: 47.3655625,
      longitude: 8.5249375,
    });
  });

  it("completa un codigo recortado con un punto cercano", () => {
    expect(decodificarPlusCode("9G8F+6X", { lat: 47.4, lng: 8.6 })).toEqual(
      decodificarPlusCode("8FVC9G8F+6X")
    );
    // Sin punto de referencia no se adivina.
    expect(decodificarPlusCode("9G8F+6X")).toBeNull();
  });

  it("saca la ubicacion de la URL sin coordenadas", () => {
    expect(extractLatLngFromGoogleMapsUrl(SIN_COORDENADAS)).toBeNull();
    expect(extractLatLngFromPlusCode(SIN_COORDENADAS, "Isla Santa Cruz")).toEqual(MI_CALETA_INN);
    // Sin isla le basta el pueblo que viene en la propia URL.
    expect(extractLatLngFromPlusCode(SIN_COORDENADAS)).toEqual(MI_CALETA_INN);
  });

  it("usa la isla para codigos de las otras islas", () => {
    // El mismo codigo recortado cae en sitios distintos segun la isla: San
    // Cristobal y Santa Cruz estan a mas de medio grado.
    const enSanCristobal = extractLatLngFromPlusCode("/maps/place/3CW2%2BQ4", "Isla San Cristóbal");
    expect(enSanCristobal.longitude).toBeGreaterThan(-90);
    expect(enSanCristobal.latitude).toBeCloseTo(-0.9, 0);
  });

  it("no confunde palabras en mayusculas con un Plus Code", () => {
    expect(extractLatLngFromPlusCode("https://www.google.com/maps/place/CAFE+BAR", "Santa Cruz")).toBeNull();
  });
});

describe(`getCoordsFromGoogleMapsLink en ${Platform.OS}`, () => {
  it("lee el Plus Code cuando el link corto lleva a una URL sin coordenadas", async () => {
    const corto = "https://maps.app.goo.gl/FDu1SdRqC9biFftQ7?g_st=ac";
    if (isWeb) {
      api.get.mockResolvedValue({ data: { resolved: SIN_COORDENADAS } });
    } else {
      global.fetch = jest.fn().mockResolvedValue({ url: SIN_COORDENADAS });
    }

    await expect(
      getCoordsFromGoogleMapsLink(corto, { isla: "Isla Santa Cruz" })
    ).resolves.toEqual(MI_CALETA_INN);
  });

  it("extrae directo de un link largo sin resolver nada", async () => {
    const url = "https://www.google.com/maps/@-0.7435,-90.3139,17z";

    await expect(getCoordsFromGoogleMapsLink(url)).resolves.toEqual(GALAPAGOS);
    expect(api.get).not.toHaveBeenCalled();
  });

  it("devuelve null si no le pasan URL", async () => {
    await expect(getCoordsFromGoogleMapsLink("")).resolves.toBeNull();
  });

  // El fallo real: se pegaba lo que comparte la app de Maps y el texto entero
  // viajaba al backend, que intentaba descargarlo como si fuera una direccion
  // y respondia 500. Lo que se envia tiene que ser solo el enlace.
  it("resuelve el texto que comparte la app, no solo la URL pelada", async () => {
    const corto = "https://maps.app.goo.gl/99AHGCnaU95i9JxS6?g_st=aw";
    const pegado = `FUNDAR GALAPAGOS\n${corto}`;
    const largo =
      "https://www.google.com/maps/place/X/data=!4m6!3m5!8m2!3d-0.7435!4d-90.3139";

    if (isWeb) {
      api.get.mockResolvedValue({ data: { resolved: largo } });
    } else {
      global.fetch = jest.fn().mockResolvedValue({ url: largo });
    }

    await expect(getCoordsFromGoogleMapsLink(pegado)).resolves.toEqual(GALAPAGOS);

    if (isWeb) {
      expect(api.get).toHaveBeenCalledWith(
        `/resolve-url?url=${encodeURIComponent(corto)}`
      );
    } else {
      expect(global.fetch).toHaveBeenCalledWith(corto, expect.any(Object));
    }
  });

  it("resuelve los links cortos antes de extraer", async () => {
    const corto = "https://maps.app.goo.gl/abc123";
    const largo = "https://www.google.com/maps/@-0.7435,-90.3139,17z";

    if (isWeb) {
      // En web pasa por el proxy del backend para esquivar CORS.
      api.get.mockResolvedValue({ data: { resolved: largo } });
    } else {
      global.fetch = jest.fn().mockResolvedValue({ url: largo });
    }

    await expect(getCoordsFromGoogleMapsLink(corto)).resolves.toEqual(GALAPAGOS);

    if (isWeb) {
      expect(api.get).toHaveBeenCalledWith(
        `/resolve-url?url=${encodeURIComponent(corto)}`
      );
    } else {
      expect(global.fetch).toHaveBeenCalled();
    }
  });

  it("no rompe si el link corto no se puede resolver", async () => {
    const corto = "https://maps.app.goo.gl/abc123";

    if (isWeb) {
      api.get.mockRejectedValue(new Error("CORS"));
    } else {
      global.fetch = jest.fn().mockRejectedValue(new Error("Network"));
    }

    await expect(getCoordsFromGoogleMapsLink(corto)).resolves.toBeNull();
  });
});

// La URL real a la que lleva https://maps.app.goo.gl/rJApx1ELEP5fpxwe6, un
// enlace que la app rechazaba. El negocio se dio de alta en Google por
// coordenadas, asi que la ficha se llama con ellas y no hay !3d!4d, ni
// @lat,lng, ni Plus Code: estan solo en el nombre, en grados y minutos.
const KACHITANTA_URL =
  "https://www.google.com/maps/place/KachiTanta+-+Gal%C3%A1pagos,+0%C2%B054'14.7%22S+89%C2%B036'36.4%22W,+0+y+904074+89.610107,+200150+Puerto+Baquerizo+Moreno/data=!4m2!3m1!1s0x9000e96fd7df446f:0x32c9fd94fb77c81f!18m1!1e1?utm_source=mstt_1&entry=gps";

// 0°54'14.7"S 89°36'36.4"W, en Puerto Baquerizo Moreno (San Cristóbal).
const KACHITANTA = { latitude: -0.9040833, longitude: -89.6101111 };

describe("extractLatLngFromDMS", () => {
  it("lee las coordenadas del nombre del sitio", () => {
    expect(extractLatLngFromDMS(KACHITANTA_URL)).toEqual(KACHITANTA);
  });

  it("ninguno de los otros formatos sabe leer ese enlace", () => {
    // Esto es lo que lo hacia 'no valido': seis formatos y ninguno encaja.
    expect(extractLatLngFromGoogleMapsUrl(KACHITANTA_URL)).toBeNull();
    expect(extractLatLngFromPlusCode(KACHITANTA_URL, "San Cristóbal")).toBeNull();
  });

  it("entiende el grado escrito de varias maneras", () => {
    expect(extractLatLngFromDMS(`0°54'14.7"S 89°36'36.4"W`)).toEqual(KACHITANTA);
    // Comillas tipograficas, que es lo que pega un movil.
    expect(extractLatLngFromDMS(`0°54′14.7″S 89°36′36.4″W`)).toEqual(KACHITANTA);
    // Segundos con coma decimal.
    expect(extractLatLngFromDMS(`0°54'14,7"S 89°36'36,4"W`)).toEqual(KACHITANTA);
  });

  it("acepta coordenadas sin segundos", () => {
    expect(extractLatLngFromDMS(`0°54'S 89°36'W`)).toEqual({
      latitude: -0.9,
      longitude: -89.6,
    });
  });

  it("respeta el hemisferio", () => {
    expect(extractLatLngFromDMS(`41°23'0"N 2°11'0"E`)).toEqual({
      latitude: 41.3833333,
      longitude: 2.1833333,
    });
  });

  it("no se inventa coordenadas", () => {
    expect(extractLatLngFromDMS(null)).toBeNull();
    expect(extractLatLngFromDMS("")).toBeNull();
    expect(extractLatLngFromDMS("https://www.google.com/maps/place/La+Nube")).toBeNull();
    // Solo la latitud: media coordenada no sirve de nada.
    expect(extractLatLngFromDMS(`0°54'14.7"S`)).toBeNull();
  });

  it("descarta lo que se parece a una coordenada pero no lo es", () => {
    // 70 minutos no existen; 100 grados de latitud tampoco.
    expect(extractLatLngFromDMS(`0°70'14"S 89°36'36"W`)).toBeNull();
    expect(extractLatLngFromDMS(`100°54'14"S 89°36'36"W`)).toBeNull();
  });
});

describe(`el enlace que la app rechazaba, en ${Platform.OS}`, () => {
  it("resuelve el link corto y saca las coordenadas del nombre", async () => {
    const corto = "https://maps.app.goo.gl/rJApx1ELEP5fpxwe6?g_st=ac";
    if (isWeb) {
      api.get.mockResolvedValue({ data: { resolved: KACHITANTA_URL } });
    } else {
      global.fetch = jest.fn().mockResolvedValue({ url: KACHITANTA_URL });
    }

    await expect(
      getCoordsFromGoogleMapsLink(corto, { isla: "Isla San Cristóbal" })
    ).resolves.toEqual(KACHITANTA);
  });

  it("tambien cuando se pega el texto que comparte la app, con el nombre delante", async () => {
    const pegado = `KachiTanta - Galápagos\nhttps://maps.app.goo.gl/rJApx1ELEP5fpxwe6?g_st=ac`;
    if (isWeb) {
      api.get.mockResolvedValue({ data: { resolved: KACHITANTA_URL } });
    } else {
      global.fetch = jest.fn().mockResolvedValue({ url: KACHITANTA_URL });
    }

    await expect(
      getCoordsFromGoogleMapsLink(pegado, { isla: "Isla San Cristóbal" })
    ).resolves.toEqual(KACHITANTA);
  });

  it("cae en San Cristóbal, no en otra isla", async () => {
    // Una coordenada mal leida no da error: pone el negocio en el mar o en
    // la isla equivocada, y eso solo se ve mirando el mapa.
    const { latitude, longitude } = extractLatLngFromDMS(KACHITANTA_URL);
    expect(latitude).toBeCloseTo(-0.9, 1);
    expect(longitude).toBeCloseTo(-89.61, 2);
  });
});

// El catalogo de formatos que sabemos leer. Google Maps escribe la ubicacion
// de maneras muy distintas segun como se comparta y como se diera de alta el
// sitio, y cada hueco aparece como 'este enlace no vale' sin mas pista.
describe("formatos de enlace que entendemos", () => {
  const CENTRO = { latitude: -0.7435, longitude: -90.3139 };

  it.each([
    ["pin exacto !3d!4d", "https://www.google.com/maps/place/X/data=!4m5!3m4!1s0x0:0x0!8m2!3d-0.7435!4d-90.3139"],
    ["@lat,lng", "https://www.google.com/maps/@-0.7435,-90.3139,17z"],
    ["search ?query=", "https://www.google.com/maps/search/?api=1&query=-0.7435,-90.3139"],
    ["?ll=", "https://maps.google.com/?ll=-0.7435,-90.3139"],
    ["?q=", "https://maps.google.com/maps?q=-0.7435,-90.3139"],
    ["como llegar ?destination=", "https://www.google.com/maps/dir/?api=1&destination=-0.7435,-90.3139"],
    ["?q=loc:", "https://maps.google.com/maps?q=loc:-0.7435,-90.3139"],
    ["/place/lat,lng", "https://www.google.com/maps/place/-0.7435,-90.3139"],
    ["geo: de Android", "geo:-0.7435,-90.3139"],
  ])("lee %s", (_nombre, url) => {
    expect(extractLatLngFromGoogleMapsUrl(url)).toEqual(CENTRO);
  });

  it("acepta coordenadas sin decimales", () => {
    // Maps siempre los escribe, pero '@-1,-90' es una coordenada valida y
    // antes se rechazaba solo por no llevar punto.
    expect(extractLatLngFromGoogleMapsUrl("https://www.google.com/maps/@-1,-90,17z")).toEqual({
      latitude: -1,
      longitude: -90,
    });
  });

  it("no confunde un portal con decimales con una coordenada", () => {
    // 'place/24,5+Calle+Mayor' no es 24°N 5°E. Por eso la pareja tiene que
    // terminar la pieza de la ruta.
    expect(
      extractLatLngFromGoogleMapsUrl("https://www.google.com/maps/place/24,5+Calle+Mayor")
    ).toBeNull();
  });

  it("descarta coordenadas fuera del mundo", () => {
    // Un numero grande en un parametro que se llama igual plantaria el
    // negocio en cualquier sitio, y sin dar ningun error.
    expect(
      extractLatLngFromGoogleMapsUrl("https://maps.google.com/maps?q=1200,-90.3")
    ).toBeNull();
  });

  it.each([
    ["solo el id interno del sitio (cid)", "https://www.google.com/maps?cid=3659122176781829663"],
    ["solo el nombre", "https://www.google.com/maps/search/?api=1&query=KachiTanta+Galapagos"],
  ])("no puede con %s, porque no lleva la ubicacion dentro", (_nombre, url) => {
    // Estos no son un hueco que se pueda tapar leyendo mejor la URL: harian
    // falta las APIs de pago de Google para traducir un id o un nombre a
    // coordenadas. Se quedan en 'escribe la latitud y la longitud a mano'.
    expect(extractLatLngFromGoogleMapsUrl(url)).toBeNull();
    expect(extractLatLngFromPlusCode(url, "Santa Cruz")).toBeNull();
    expect(extractLatLngFromDMS(url)).toBeNull();
  });
});
