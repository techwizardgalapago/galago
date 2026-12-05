/* eslint-disable import/first -- los jest.mock() tienen que ir antes de los
   imports de la pantalla: si no, se carga con el expo-router de verdad. */
// Las tarjetas de 'Eventos Destacados' del landing.
//
// Se arreglaron para que abrieran su evento, pero sin ninguna prueba que lo
// sujetara: el fallo original era justamente que la tarjeta no tenia onPress
// y tocarla no hacia nada, que es invisible mirando el codigo por encima.

import { render, screen, fireEvent } from "@testing-library/react-native";

const mockParametros = {};

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParametros,
}));

let mockEventos = [];
jest.mock("../../src/hooks/useEvents", () => ({
  useEvents: () => ({ events: mockEventos, status: "succeeded", error: null }),
}));

jest.mock("react-redux", () => ({
  useSelector: (selector) => selector({ events: { list: mockEventos }, auth: { user: null } }),
  useDispatch: () => jest.fn(),
}));

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 44, bottom: 0, left: 0, right: 0 }),
}));

import { router } from "expo-router";

import HoyEnLaIslaScreen from "../../src/app/(tabs)/hoy-en-la-isla/index";

const FUTURO = new Date(Date.now() + 5 * 86400000).toISOString();

const evento = (props) => ({
  eventID: props.eventID,
  eventName: props.eventName,
  eventTags: props.eventTags ?? ["Música"],
  eventIslandLocation: props.eventIslandLocation ?? "Santa Cruz",
  eventVenueName: props.eventVenueName ?? "La Nube",
  eventDate: props.eventDate ?? FUTURO,
  startTime: props.startTime ?? FUTURO,
  ...props,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockEventos = [];
});

describe("tarjetas de eventos destacados", () => {
  it("tocar una abre la ficha de SU evento", async () => {
    mockEventos = [
      evento({ eventID: "recPRIMERO", eventName: "Concierto en la playa" }),
      evento({ eventID: "recSEGUNDO", eventName: "Feria de artesanos" }),
    ];

    await render(<HoyEnLaIslaScreen />);
    fireEvent.press(screen.getByLabelText("Ver evento Concierto en la playa"));

    expect(router.push).toHaveBeenCalledWith(
      expect.stringContaining("/(tabs)/hoy-en-la-isla/recPRIMERO")
    );
  });

  it("cada tarjeta lleva a un evento distinto", async () => {
    // El fallo tipico al cablear una lista es que todas acaben apuntando al
    // primero.
    mockEventos = [
      evento({ eventID: "recPRIMERO", eventName: "Concierto en la playa" }),
      evento({ eventID: "recSEGUNDO", eventName: "Feria de artesanos" }),
    ];

    await render(<HoyEnLaIslaScreen />);
    fireEvent.press(screen.getByLabelText("Ver evento Feria de artesanos"));

    expect(router.push).toHaveBeenCalledWith(
      expect.stringContaining("/(tabs)/hoy-en-la-isla/recSEGUNDO")
    );
  });

  it("las tarjetas de respaldo no llevan a ningun sitio", async () => {
    // Mientras no han llegado los eventos se ven tarjetas de ejemplo sin id:
    // tocarlas no puede abrir una ficha que no existe.
    mockEventos = [];

    await render(<HoyEnLaIslaScreen />);

    expect(screen.queryByLabelText(/^Ver evento /)).toBeNull();
    expect(router.push).not.toHaveBeenCalled();
  });
});
