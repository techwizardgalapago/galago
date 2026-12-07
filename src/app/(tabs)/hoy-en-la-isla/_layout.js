import { Stack } from "expo-router";

// La portada de la pestaña va siempre en el fondo de su pila, aunque se
// entre directo a una pantalla de dentro desde otra pestaña (un local desde
// un evento, un evento desde el perfil), y su 'atras' del sistema lleva a la
// portada. Al salir de la pestaña la pila se queda solo con la portada: ver
// portadaAlSalir en (tabs)/_layout.js.
export const unstable_settings = {
  initialRouteName: "index",
};

export default function HoyEnLaIslaLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
