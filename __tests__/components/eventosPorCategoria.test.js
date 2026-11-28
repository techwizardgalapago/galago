/* eslint-disable import/first -- los jest.mock() tienen que ir antes de los
   imports de la pantalla: si no, se carga con el expo-router de verdad. */
// La pantalla de eventos de una categoria.
//
// Lo que se prueba aqui es la costura: que lo que decide el modulo de
// categorias llega a la pantalla y que tocar un chip o un evento navega al
// sitio correcto. El filtrado y el orden ya tienen sus pruebas en logic/.

import { render, screen, fireEvent } from "@testing-library/react-native";

const mockParametros = { tag: "Música" };

// Los jest.fn() se crean DENTRO de la factoria: jest sube los jest.mock() por
// encima de los imports, asi que una constante declarada arriba todavia no
// existe cuando la pantalla pide expo-router. mockParametros si vale porque
// solo se lee al pintar, que ya es despues.
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParametros,
}));

let mockEventos = [];
// La pantalla solo lee la lista de eventos y la safe area; montarlas de
// verdad traeria media app detras sin probar nada mas.
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 44, bottom: 0, left: 0, right: 0 }),
}));

jest.mock("react-redux", () => ({
  useSelector: (selector) => selector({ events: { list: mockEventos } }),
}));

import { router } from "expo-router";

import EventosPorCategoriaScreen from "../../src/app/(tabs)/hoy-en-la-isla/categoria/[tag]";
import { TODAS_LAS_ISLAS } from "../../src/features/events/categorias";

const FUTURO = new Date(Date.now() + 7 * 86400000).toISOString();
const PASADO = new Date(Date.now() - 7 * 86400000).toISOString();

const evento = (props) => ({
  eventID: props.eventID ?? `rec${props.eventName}`,
  eventName: props.eventName,
  eventTags: props.eventTags ?? ["Música"],
  eventIslandLocation: props.eventIslandLocation ?? "Santa Cruz",
  eventVenueName: props.eventVenueName ?? "La Nube",
  eventDate: props.eventDate ?? FUTURO,
  ...props,
});

const pintar = async () => render(<EventosPorCategoriaScreen />);

beforeEach(() => {
  jest.clearAllMocks();
  mockParametros.tag = "Música";
  delete mockParametros.isla;
  mockEventos = [];
});

describe("pantalla de eventos por categoria", () => {
  it("muestra los eventos de la categoria de todas las islas", async () => {
    mockEventos = [
      evento({ eventName: "Concierto", eventIslandLocation: "Santa Cruz" }),
      evento({ eventName: "Tambores", eventIslandLocation: "Isabela" }),
      evento({ eventName: "Expo", eventTags: ["Arte"] }),
    ];

    await pintar();

    expect(screen.getByText("Concierto")).toBeTruthy();
    // La peticion era 'de todas las islas': por defecto no puede filtrar.
    expect(screen.getByText("Tambores")).toBeTruthy();
    expect(screen.queryByText("Expo")).toBeNull();
  });

  it("ofrece Todas mas las islas que de verdad tienen eventos", async () => {
    mockEventos = [
      evento({ eventName: "Concierto", eventIslandLocation: "Santa Cruz" }),
      evento({ eventName: "Tambores", eventIslandLocation: "Isabela" }),
      evento({ eventName: "Expo", eventTags: ["Arte"], eventIslandLocation: "San Cristóbal" }),
    ];

    await pintar();

    expect(screen.getByText(TODAS_LAS_ISLAS)).toBeTruthy();
    expect(screen.getByText("Santa Cruz")).toBeTruthy();
    expect(screen.getByText("Isabela")).toBeTruthy();
    // San Cristóbal solo tiene Arte: filtrar por ella aqui no daria nada.
    expect(screen.queryByText("San Cristóbal")).toBeNull();
  });

  it("cambiar de isla deja el filtro en la URL", async () => {
    mockEventos = [evento({ eventName: "Tambores", eventIslandLocation: "Isabela" })];

    await pintar();
    fireEvent.press(screen.getByText("Isabela"));

    // replace y no push: cambiar de chip no es navegar a otro sitio.
    expect(router.replace).toHaveBeenCalledWith(
      "/(tabs)/hoy-en-la-isla/categoria/M%C3%BAsica?isla=Isabela"
    );
    expect(router.push).not.toHaveBeenCalled();
  });

  it("arranca filtrada si la isla viene en el enlace", async () => {
    mockParametros.isla = "Isabela";
    mockEventos = [
      evento({ eventName: "Concierto", eventIslandLocation: "Santa Cruz" }),
      evento({ eventName: "Tambores", eventIslandLocation: "Isabela" }),
    ];

    await pintar();

    expect(screen.getByText("Tambores")).toBeTruthy();
    expect(screen.queryByText("Concierto")).toBeNull();
  });

  it("una isla del enlace que se quedo sin eventos no deja la pantalla muerta", async () => {
    // Pasa con un enlace viejo o si se borro el ultimo evento de esa isla:
    // sin recuperarse, la lista sale vacia y ningun chip marcado, que parece
    // un fallo de la app.
    mockParametros.isla = "Floreana";
    mockEventos = [evento({ eventName: "Concierto", eventIslandLocation: "Santa Cruz" })];

    await pintar();

    expect(screen.getByText("Concierto")).toBeTruthy();
    expect(screen.queryByText("Floreana")).toBeNull();
  });

  it("abrir un evento se lleva la categoria y la isla para poder volver", async () => {
    mockParametros.isla = "Isabela";
    mockEventos = [
      evento({ eventID: "recABC", eventName: "Tambores", eventIslandLocation: "Isabela" }),
    ];

    await pintar();
    fireEvent.press(screen.getByText("Tambores"));

    expect(router.push).toHaveBeenCalledWith(
      "/(tabs)/hoy-en-la-isla/recABC?from=categoria&categoria=M%C3%BAsica&isla=Isabela"
    );
  });

  it("regresar va al landing explicitamente", async () => {
    await pintar();
    fireEvent.press(screen.getByText("REGRESAR"));
    expect(router.replace).toHaveBeenCalledWith("/(tabs)/hoy-en-la-isla");
  });

  it("marca lo que ya paso en vez de hacerlo pasar por proximo", async () => {
    mockEventos = [
      evento({ eventName: "Proximo", eventDate: FUTURO }),
      evento({ eventName: "Antiguo", eventDate: PASADO }),
    ];

    await pintar();

    expect(screen.getByText("Antiguo")).toBeTruthy();
    expect(screen.getByText("Ya pasó")).toBeTruthy();
  });

  it("dice que no hay nada en vez de dejar la lista en blanco", async () => {
    mockEventos = [];
    await pintar();
    expect(screen.getByText(/Todavía no hay eventos de Música/)).toBeTruthy();
  });

  it("no ofrece una isla capaz de dejar la lista vacia", async () => {
    // Los chips salen de los eventos que hay, asi que no existe una isla
    // elegible sin resultados. Si esto cambiara, haria falta un mensaje
    // distinto al de la categoria entera vacia.
    mockEventos = [
      evento({ eventName: "Tambores", eventIslandLocation: "Isabela" }),
      evento({ eventName: "Expo", eventTags: ["Arte"], eventIslandLocation: "Santa Cruz" }),
    ];

    await pintar();
    fireEvent.press(screen.getByText("Isabela"));

    expect(screen.getByText("Tambores")).toBeTruthy();
    expect(screen.queryByText(/Todavía no hay eventos/)).toBeNull();
  });
});
