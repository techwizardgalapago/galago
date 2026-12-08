// Entrar a una pantalla de otra pestaña y volver no puede dejar esa pantalla
// colgada en la pila de la otra pestaña.
//
// El caso real: desde un evento (pestaña Hoy) se abre el negocio que lo
// organiza, que vive en la pestaña Descubre. Se vuelve al evento. Al tocar
// Descubre tenia que salir la lista de negocios, y salia el mismo negocio,
// cuyo 'atras' llevaba otra vez al evento.
//
// Se usan los layouts de verdad de las pestañas con pantallas de mentira, que
// navegan igual que las reales: hacia otra pestaña con push, y de vuelta con
// replace a un destino explicito.
import { Text, Pressable, Platform } from "react-native";
import { router, Stack, useNavigation } from "expo-router";
import { volverAOtraPestana } from "../../src/utils/navegacion";
import { renderRouter, screen, fireEvent, act } from "expo-router/testing-library";

import TabLayout from "../../src/app/(tabs)/_layout";
import * as HoyLayout from "../../src/app/(tabs)/hoy-en-la-isla/_layout";
import * as LocalesLayout from "../../src/app/(tabs)/locales/_layout";
import * as PerfilLayout from "../../src/app/(tabs)/perfil/_layout";

jest.mock("expo-blur", () => ({ BlurView: () => null }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

const Pantalla = (texto, accion) => {
  const P = () => (
    <>
      <Text>{texto}</Text>
      {accion ? (
        <Pressable onPress={accion.ir} accessibilityLabel={accion.etiqueta}>
          <Text>{accion.etiqueta}</Text>
        </Pressable>
      ) : null}
    </>
  );
  P.displayName = texto;
  return P;
};

// Con el layout se pasan tambien sus unstable_settings, como hace expo-router.
const conAjustes = (modulo) => ({ default: modulo.default, unstable_settings: modulo.unstable_settings });

// Como src/app/_layout.js, sin la carga de datos: una pila con las pestañas.
const RaizLayout = () => <Stack screenOptions={{ headerShown: false }} />;

const rutas = {
  _layout: RaizLayout,
  "(tabs)/_layout": TabLayout,
  "(tabs)/hoy-en-la-isla/_layout": conAjustes(HoyLayout),
  "(tabs)/hoy-en-la-isla/index": Pantalla("Lista de eventos"),
  "(tabs)/hoy-en-la-isla/[eventID]/index": Pantalla("Ficha del evento", {
    etiqueta: "Ver negocio",
    ir: () => router.push("/(tabs)/locales/nocturna/recBAR?from=evento&evento=recEV"),
  }),
  "(tabs)/locales/_layout": conAjustes(LocalesLayout),
  "(tabs)/locales/index": Pantalla("Lista de negocios"),
  // Su flecha hace lo mismo que la de la ficha real de un local abierto
  // desde un evento.
  "(tabs)/locales/[category]/[venueID]/index": function FichaDelNegocio() {
    const navigation = useNavigation();
    return (
      <>
        <Text>Ficha del negocio</Text>
        <Pressable
          accessibilityLabel='Atras'
          onPress={() => volverAOtraPestana(navigation, "/(tabs)/hoy-en-la-isla/recEV")}
        >
          <Text>Atras</Text>
        </Pressable>
      </>
    );
  },
  "(tabs)/perfil/_layout": conAjustes(PerfilLayout),
  "(tabs)/perfil/index": Pantalla("Portada del perfil"),
};

// Solo en iOS y Android: es donde pasaba. En web cada boton de la barra es un
// enlace a la ruta de la pestaña (/locales), que abre siempre la portada.
// Ademas renderRouter no pinta nada con el preset de web de jest-expo.
const describirEnNativo = Platform.OS === "web" ? describe.skip : describe;

// Pila de una pestaña, por nombre de pantalla.
const pila = (pestana) =>
  screen
    .getRouterState()
    .routes[0].state.routes.at(-1).state.routes.find((r) => r.name === pestana)
    ?.state?.routes.map((r) => r.name);

describirEnNativo("navegar entre pestañas", () => {
  it("tras ver el negocio de un evento y volver, Descubre muestra la lista", async () => {
    renderRouter(rutas, { initialUrl: "/hoy-en-la-isla/recEV" });
    expect(await screen.findByText("Ficha del evento")).toBeTruthy();

    fireEvent.press(screen.getByLabelText("Ver negocio"));
    expect(await screen.findByText("Ficha del negocio")).toBeTruthy();

    fireEvent.press(screen.getByLabelText("Atras"));
    expect(await screen.findByText("Ficha del evento")).toBeTruthy();
    expect(screen.getPathname()).toBe("/hoy-en-la-isla/recEV");
    // La flecha ya ha borrado el historial de Descubre.
    expect(pila("locales")).toEqual(["index"]);

    // Tocar la pestaña Descubre en la barra, como el usuario. (Con
    // router.navigate a la ruta se pediria la lista explicitamente, y eso no
    // es lo que pasa al tocar la pestaña: ahi sale lo que quedo en su pila.)
    fireEvent.press(screen.getByText("Descubre"));
    expect(await screen.findByText("Lista de negocios")).toBeTruthy();
    expect(screen.getPathname()).toBe("/locales");
    expect(pila("locales")).toEqual(["index"]);
  });

  it("tambien si Descubre ya tenia abierto otro negocio por su cuenta", async () => {
    renderRouter(rutas, { initialUrl: "/locales/nocturna/recOTRO" });
    expect(await screen.findByText("Ficha del negocio")).toBeTruthy();

    act(() => router.navigate("/(tabs)/hoy-en-la-isla/recEV"));
    expect(await screen.findByText("Ficha del evento")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Ver negocio"));
    await screen.findAllByText("Ficha del negocio");
    fireEvent.press(screen.getAllByLabelText("Atras").at(-1));
    expect(await screen.findByText("Ficha del evento")).toBeTruthy();

    fireEvent.press(screen.getByText("Descubre"));
    expect(await screen.findByText("Lista de negocios")).toBeTruthy();
    expect(pila("locales")).toEqual(["index"]);
  });

  it("el atras del sistema en el negocio vuelve al evento, que sigue alli", async () => {
    renderRouter(rutas, { initialUrl: "/hoy-en-la-isla/recEV" });
    expect(await screen.findByText("Ficha del evento")).toBeTruthy();

    fireEvent.press(screen.getByLabelText("Ver negocio"));
    expect(await screen.findByText("Ficha del negocio")).toBeTruthy();

    act(() => router.back());
    expect(screen.getPathname()).toBe("/hoy-en-la-isla/recEV");
    expect(pila("hoy-en-la-isla")).toEqual(["index", "[eventID]/index"]);
  });

  it("tocar Descubre lleva siempre a la lista, aunque se dejara un local abierto", async () => {
    renderRouter(rutas, { initialUrl: "/locales/nocturna/recBAR" });
    expect(await screen.findByText("Ficha del negocio")).toBeTruthy();

    fireEvent.press(screen.getByText("Perfil"));
    expect(await screen.findByText("Portada del perfil")).toBeTruthy();

    fireEvent.press(screen.getByText("Descubre"));
    expect(await screen.findByText("Lista de negocios")).toBeTruthy();
    expect(screen.getPathname()).toBe("/locales");
    expect(pila("locales")).toEqual(["index"]);
  });
});
