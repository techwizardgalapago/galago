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
import { router } from "expo-router";
import { renderRouter, screen, fireEvent } from "expo-router/testing-library";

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

const rutas = {
  "(tabs)/_layout": TabLayout,
  "(tabs)/hoy-en-la-isla/_layout": conAjustes(HoyLayout),
  "(tabs)/hoy-en-la-isla/index": Pantalla("Lista de eventos"),
  "(tabs)/hoy-en-la-isla/[eventID]/index": Pantalla("Ficha del evento", {
    etiqueta: "Ver negocio",
    ir: () => router.push("/(tabs)/locales/nocturna/recBAR?from=evento&evento=recEV"),
  }),
  "(tabs)/locales/_layout": conAjustes(LocalesLayout),
  "(tabs)/locales/index": Pantalla("Lista de negocios"),
  "(tabs)/locales/[category]/[venueID]/index": Pantalla("Ficha del negocio", {
    etiqueta: "Atras",
    ir: () => router.replace("/(tabs)/hoy-en-la-isla/recEV"),
  }),
  "(tabs)/perfil/_layout": conAjustes(PerfilLayout),
  "(tabs)/perfil/index": Pantalla("Portada del perfil"),
};

// renderRouter no pinta nada con el preset de web de jest-expo (ni con una
// sola pantalla), asi que esto se prueba en iOS y Android. La logica de
// navegacion es la misma en web.
const describirEnNativo = Platform.OS === "web" ? describe.skip : describe;

describirEnNativo("navegar entre pestañas", () => {
  it("tras ver el negocio de un evento y volver, Descubre muestra la lista", async () => {
    renderRouter(rutas, { initialUrl: "/hoy-en-la-isla/recEV" });
    expect(await screen.findByText("Ficha del evento")).toBeTruthy();

    fireEvent.press(screen.getByLabelText("Ver negocio"));
    expect(await screen.findByText("Ficha del negocio")).toBeTruthy();

    fireEvent.press(screen.getByLabelText("Atras"));
    expect(await screen.findByText("Ficha del evento")).toBeTruthy();

    // Tocar la pestaña Descubre en la barra, como el usuario. (Con
    // router.navigate a la ruta se pediria la lista explicitamente, y eso no
    // es lo que pasa al tocar la pestaña: ahi sale lo que quedo en su pila.)
    fireEvent.press(screen.getByText("Descubre"));
    expect(await screen.findByText("Lista de negocios")).toBeTruthy();
    expect(screen.queryByText("Ficha del negocio")).toBeNull();
  });

  it("al salir de una pestaña y volver, esta empieza por su portada", async () => {
    renderRouter(rutas, { initialUrl: "/locales/nocturna/recBAR" });
    expect(await screen.findByText("Ficha del negocio")).toBeTruthy();

    fireEvent.press(screen.getByText("Perfil"));
    expect(await screen.findByText("Portada del perfil")).toBeTruthy();

    fireEvent.press(screen.getByText("Descubre"));
    expect(await screen.findByText("Lista de negocios")).toBeTruthy();
    expect(screen.queryByText("Ficha del negocio")).toBeNull();
  });
});
