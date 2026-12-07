// Las categorias de eventos del landing y su lista.

const {
  TODAS_LAS_ISLAS,
  parseTags,
  limpiarEtiqueta,
  etiquetasDeEvento,
  colorDeCategoria,
  categoriasPopulares,
  esDeCategoria,
  islasDeCategoria,
  eventosDeCategoria,
  yaPaso,
  hrefDeCategoria,
  PALETA,
} = require("../../src/features/events/categorias");

const AHORA = new Date("2026-06-15T12:00:00Z").getTime();

const evento = (props) => ({
  eventID: props.eventID ?? `rec${Math.random().toString(36).slice(2, 16)}`,
  eventName: props.eventName ?? "Evento",
  eventTags: props.eventTags ?? [],
  eventIslandLocation: props.eventIslandLocation ?? "Santa Cruz",
  eventDate: props.eventDate ?? "2026-07-01T00:00:00Z",
  ...props,
});

describe("parseTags", () => {
  it("entiende las tres formas en que llegan las etiquetas", () => {
    // Array desde la API, JSON en texto desde SQLite, y comas si alguien lo
    // escribio a mano en Airtable.
    expect(parseTags(["Música", "Arte"])).toEqual(["Música", "Arte"]);
    expect(parseTags('["Música","Arte"]')).toEqual(["Música", "Arte"]);
    expect(parseTags("Música, Arte")).toEqual(["Música", "Arte"]);
  });

  it("no revienta con basura", () => {
    expect(parseTags(null)).toEqual([]);
    expect(parseTags("")).toEqual([]);
    expect(parseTags(42)).toEqual([]);
    expect(parseTags("  ,  , ")).toEqual([]);
  });

  it("cae al corte por comas si el JSON esta roto", () => {
    // Un corchete de apertura no garantiza JSON valido; sin este respaldo la
    // etiqueta se perderia entera.
    expect(parseTags('[Música, Arte')).toEqual(["[Música", "Arte"]);
  });
});

describe("etiquetas", () => {
  it("la almohadilla no hace una categoria distinta", () => {
    expect(limpiarEtiqueta("#Música")).toBe("Música");
    expect(etiquetasDeEvento(evento({ eventTags: ["#Música", "Arte"] })))
      .toEqual(["Música", "Arte"]);
  });

  it("descarta las que se quedan en nada", () => {
    expect(etiquetasDeEvento(evento({ eventTags: ["#", " ", "Arte"] }))).toEqual(["Arte"]);
  });
});

describe("colorDeCategoria", () => {
  it("le da a cada categoria un color de la paleta", () => {
    expect(PALETA).toContain(colorDeCategoria("Gastronomía"));
  });

  it("el color no depende de como se escriba ni del ranking", () => {
    // Si dependiera del puesto, una categoria cambiaria de color en cuanto
    // otra la adelantara, y el chip dejaria de cuadrar con su lista.
    expect(colorDeCategoria("Gastronomía")).toBe(colorDeCategoria("#gastronomia"));
    expect(colorDeCategoria("Gastronomía")).toBe(colorDeCategoria("  GASTRONOMÍA "));
  });
});

describe("categoriasPopulares", () => {
  const eventos = [
    evento({ eventTags: ["Música", "Gastronomía"] }),
    evento({ eventTags: ["Música"] }),
    evento({ eventTags: ["Música"] }),
    evento({ eventTags: ["Gastronomía"] }),
    evento({ eventTags: ["Arte"] }),
    evento({ eventTags: ["Deporte"] }),
    evento({ eventTags: ["Cine"] }),
  ];

  it("ordena por numero de eventos y corta en el limite", () => {
    const top = categoriasPopulares(eventos, 4);
    expect(top.map((c) => c.label)).toEqual(["Música", "Gastronomía", "Arte", "Cine"]);
    expect(top[0].total).toBe(3);
  });

  it("un evento etiquetado dos veces con lo mismo no cuenta doble", () => {
    const top = categoriasPopulares([evento({ eventTags: ["Música", "#Música"] })]);
    expect(top).toHaveLength(1);
    expect(top[0].total).toBe(1);
  });

  it("agrupa las variantes de la misma etiqueta", () => {
    const top = categoriasPopulares([
      evento({ eventTags: ["Música"] }),
      evento({ eventTags: ["#musica"] }),
      evento({ eventTags: ["MÚSICA"] }),
    ]);
    expect(top).toHaveLength(1);
    expect(top[0].total).toBe(3);
  });

  it("desempata por nombre para no bailar entre recargas", () => {
    // Con el mismo numero de eventos, el orden del Map depende de en que
    // orden llegaron: la fila de chips cambiaria sola al refrescar.
    const unOrden = categoriasPopulares([
      evento({ eventTags: ["Zumba"] }),
      evento({ eventTags: ["Arte"] }),
    ]);
    const otroOrden = categoriasPopulares([
      evento({ eventTags: ["Arte"] }),
      evento({ eventTags: ["Zumba"] }),
    ]);
    expect(unOrden.map((c) => c.label)).toEqual(otroOrden.map((c) => c.label));
  });

  it("sin eventos no inventa categorias", () => {
    expect(categoriasPopulares([])).toEqual([]);
    expect(categoriasPopulares()).toEqual([]);
  });
});

describe("esDeCategoria", () => {
  const musical = evento({ eventTags: ["#Música", "Noche"] });

  it("compara sin importar tildes, mayusculas ni almohadilla", () => {
    expect(esDeCategoria(musical, "musica")).toBe(true);
    expect(esDeCategoria(musical, "MÚSICA")).toBe(true);
    expect(esDeCategoria(musical, "#Música")).toBe(true);
  });

  it("no acepta coincidencias parciales", () => {
    // 'Noche' no puede arrastrar a 'Vida Nocturna' ni al reves.
    expect(esDeCategoria(musical, "Noch")).toBe(false);
    expect(esDeCategoria(musical, "Nochevieja")).toBe(false);
  });

  it("una categoria vacia no engancha con todo", () => {
    expect(esDeCategoria(musical, "")).toBe(false);
    expect(esDeCategoria(musical, null)).toBe(false);
  });
});

describe("islasDeCategoria", () => {
  const eventos = [
    evento({ eventTags: ["Música"], eventIslandLocation: "Santa Cruz" }),
    evento({ eventTags: ["Música"], eventIslandLocation: "Isabela" }),
    evento({ eventTags: ["Música"], eventIslandLocation: "Santa Cruz" }),
    evento({ eventTags: ["Arte"], eventIslandLocation: "San Cristóbal" }),
    evento({ eventTags: ["Música"], eventIslandLocation: "" }),
  ];

  it("solo ofrece islas que tienen algo en esa categoria", () => {
    // San Cristóbal solo tiene Arte: ofrecerla en Música seria un filtro que
    // siempre deja la lista vacia.
    expect(islasDeCategoria(eventos, "Música")).toEqual([
      TODAS_LAS_ISLAS,
      "Isabela",
      "Santa Cruz",
    ]);
  });

  it("no repite ni cuela una isla en blanco", () => {
    const islas = islasDeCategoria(eventos, "Música");
    expect(new Set(islas).size).toBe(islas.length);
    expect(islas).not.toContain("");
  });

  it("deja siempre la opcion de verlas todas, aunque no haya eventos", () => {
    expect(islasDeCategoria([], "Música")).toEqual([TODAS_LAS_ISLAS]);
  });
});

describe("eventosDeCategoria", () => {
  const viejo = evento({ eventName: "viejo", eventTags: ["Música"], eventDate: "2026-01-01T00:00:00Z" });
  const reciente = evento({ eventName: "reciente", eventTags: ["Música"], eventDate: "2026-06-01T00:00:00Z" });
  const pronto = evento({ eventName: "pronto", eventTags: ["Música"], eventDate: "2026-06-20T00:00:00Z" });
  const lejos = evento({ eventName: "lejos", eventTags: ["Música"], eventDate: "2026-12-01T00:00:00Z" });
  const otraCategoria = evento({ eventName: "otro", eventTags: ["Arte"], eventDate: "2026-06-20T00:00:00Z" });
  const todos = [lejos, viejo, otraCategoria, pronto, reciente];

  const nombres = (lista) => lista.map((e) => e.eventName);

  it("trae todas las islas por defecto", () => {
    const isabela = evento({ eventTags: ["Música"], eventIslandLocation: "Isabela", eventName: "isabela" });
    const lista = eventosDeCategoria([...todos, isabela], { tag: "Música", ahora: AHORA });
    expect(nombres(lista)).toContain("isabela");
    expect(nombres(lista)).toContain("pronto");
  });

  it("primero lo que viene, y lo pasado detras de lo mas reciente a lo mas viejo", () => {
    // Ordenar todo por fecha dejaria arriba los eventos del ano pasado, que
    // es justo lo que nadie busca.
    expect(nombres(eventosDeCategoria(todos, { tag: "Música", ahora: AHORA })))
      .toEqual(["pronto", "lejos", "reciente", "viejo"]);
  });

  it("no cuela eventos de otra categoria", () => {
    expect(nombres(eventosDeCategoria(todos, { tag: "Música", ahora: AHORA })))
      .not.toContain("otro");
  });

  it("filtra por isla cuando se pide una", () => {
    const eventos = [
      evento({ eventName: "sc", eventTags: ["Música"], eventIslandLocation: "Santa Cruz" }),
      evento({ eventName: "isa", eventTags: ["Música"], eventIslandLocation: "Isabela" }),
    ];
    expect(nombres(eventosDeCategoria(eventos, { tag: "Música", isla: "Isabela", ahora: AHORA })))
      .toEqual(["isa"]);
  });

  it("la isla tambien se compara sin tildes ni mayusculas", () => {
    const eventos = [evento({ eventName: "sc", eventTags: ["Música"], eventIslandLocation: "San Cristóbal" })];
    expect(nombres(eventosDeCategoria(eventos, { tag: "Música", isla: "san cristobal", ahora: AHORA })))
      .toEqual(["sc"]);
  });

  it("'Todas' no filtra nada", () => {
    const conTodas = eventosDeCategoria(todos, { tag: "Música", isla: TODAS_LAS_ISLAS, ahora: AHORA });
    const sinIsla = eventosDeCategoria(todos, { tag: "Música", ahora: AHORA });
    expect(nombres(conTodas)).toEqual(nombres(sinIsla));
  });

  it("devuelve lista vacia sin reventar ante entradas raras", () => {
    expect(eventosDeCategoria([], { tag: "Música" })).toEqual([]);
    expect(eventosDeCategoria(todos, { tag: "" })).toEqual([]);
    expect(eventosDeCategoria()).toEqual([]);
  });
});

describe("hrefDeCategoria", () => {
  it("codifica la etiqueta para que no parta el enlace", () => {
    // 'Arte & Cultura' sin codificar corta la URL en el '&' y la categoria
    // llega a la pantalla como 'Arte '.
    expect(hrefDeCategoria("Arte & Cultura"))
      .toBe("/(tabs)/hoy-en-la-isla/categoria/Arte%20%26%20Cultura");
    expect(hrefDeCategoria("Música")).toContain("M%C3%BAsica");
  });

  it("quita la almohadilla para no abrir dos listas de la misma categoria", () => {
    expect(hrefDeCategoria("#Música")).toBe(hrefDeCategoria("Música"));
  });

  it("solo arrastra la isla cuando filtra de verdad", () => {
    expect(hrefDeCategoria("Música", TODAS_LAS_ISLAS)).toBe(hrefDeCategoria("Música"));
    expect(hrefDeCategoria("Música", "")).toBe(hrefDeCategoria("Música"));
    expect(hrefDeCategoria("Música", "San Cristóbal"))
      .toBe("/(tabs)/hoy-en-la-isla/categoria/M%C3%BAsica?isla=San%20Crist%C3%B3bal");
  });
});

describe("yaPaso", () => {
  it("distingue lo pasado de lo que viene", () => {
    expect(yaPaso(evento({ eventDate: "2026-01-01T00:00:00Z" }), AHORA)).toBe(true);
    expect(yaPaso(evento({ eventDate: "2026-12-01T00:00:00Z" }), AHORA)).toBe(false);
  });

  it("un evento sin fecha cuenta como pasado y no se cuela arriba", () => {
    expect(yaPaso(evento({ eventDate: null }), AHORA)).toBe(true);
  });
});

describe("tags en el idioma de la app", () => {
  const { nombreDeTag, EVENT_TAGS } = require("../../src/features/events/categorias");

  it("se guardan en ingles, como las opciones de Airtable, con 'Other' y no 'Otros'", () => {
    expect(EVENT_TAGS).toContain("Other");
    expect(EVENT_TAGS).not.toContain("Otros");
  });

  it("se muestran en espanol", () => {
    expect(nombreDeTag("Live Music")).toBe("Música en vivo");
    expect(nombreDeTag("Drinks & Cocktails")).toBe("Bebidas y cócteles");
    expect(nombreDeTag("Other")).toBe("Otros");
    // Escritos a mano en Airtable, con almohadilla o en otras mayusculas.
    expect(nombreDeTag("#live music")).toBe("Música en vivo");
  });

  it("todos los tags que se ofrecen tienen traduccion", () => {
    EVENT_TAGS.forEach((tag) => expect(nombreDeTag(tag)).not.toBe(tag));
  });

  it("en ingles quedan como estan, y uno sin traduccion se ve tal cual", () => {
    expect(nombreDeTag("Movies", "en")).toBe("Movies");
    expect(nombreDeTag("#Regeneración")).toBe("Regeneración");
  });
});

describe("motivos de viaje del perfil", () => {
  const { opcionesDeMotivo, nombreDeMotivo, MOTIVOS_VIAJE } = require("../../src/features/users/motivosViaje");

  it("se ven en espanol y se guarda el valor en ingles de Airtable", () => {
    expect(opcionesDeMotivo()).toContainEqual({ label: "Residente local", value: "Local Resident" });
    expect(opcionesDeMotivo("en")).toContainEqual({ label: "Local Resident", value: "Local Resident" });
    MOTIVOS_VIAJE.forEach((m) => expect(m.es).toBeTruthy());
  });

  it("un valor que no esta en la lista se ve tal cual", () => {
    expect(nombreDeMotivo("Scientific Research")).toBe("Investigación científica");
    expect(nombreDeMotivo("Otro motivo")).toBe("Otro motivo");
  });
});

describe("paises del perfil", () => {
  const { COUNTRIES, nombreDePais, opcionesDePais } = require("../../src/utils/countries");

  it("todos tienen nombre en espanol y se guarda el ingles", () => {
    COUNTRIES.forEach((p) => expect(nombreDePais(p)).toBeTruthy());
    expect(nombreDePais("United States")).toBe("Estados Unidos");
    expect(nombreDePais("Turkey")).toBe("Turquía");
    expect(opcionesDePais()).toContainEqual({ label: "Alemania", value: "Germany" });
    expect(opcionesDePais()).toHaveLength(COUNTRIES.length);
  });

  it("van en orden alfabetico del nombre que se ve", () => {
    const etiquetas = opcionesDePais().map((o) => o.label);
    expect(etiquetas).toEqual([...etiquetas].sort((a, b) => a.localeCompare(b, "es")));
    expect(nombreDePais("Germany", "en")).toBe("Germany");
  });
});

describe("color de cada tag", () => {
  const { colorDeCategoria, EVENT_TAGS } = require("../../src/features/events/categorias");

  it("los tags de la app tienen cada uno un color distinto", () => {
    const colores = EVENT_TAGS.map(colorDeCategoria);
    expect(new Set(colores).size).toBe(EVENT_TAGS.length);
  });

  it("el mismo tag escrito de otra forma tiene el mismo color", () => {
    expect(colorDeCategoria("#live music")).toBe(colorDeCategoria("Live Music"));
  });
});
