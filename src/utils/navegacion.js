import { router } from "expo-router";
import { CommonActions } from "@react-navigation/native";

// Vuelve de una pantalla abierta desde OTRA pestaña a su origen, y deja la
// pila de la pestaña donde vive esta pantalla solo con su portada.
//
// El caso: desde un evento (Hoy) se abre el local que lo organiza, que vive
// en Descubre. Al volver al evento, el local se quedaba en la pila de
// Descubre: al tocar Descubre salia otra vez el local, y su 'atras' devolvia
// al evento. Ahora, al volver, Descubre queda con solo la lista.
//
// 'navigation' es la de la pantalla (useNavigation): su pila es la que se
// limpia. Primero se navega al origen y despues se limpia, para que la
// pantalla actual no desaparezca antes de irse.
export const volverAOtraPestana = (navigation, href) => {
  const pila = navigation?.getState?.();
  router.replace(href);
  if (!pila?.key) return;
  navigation.dispatch({
    ...CommonActions.reset({ index: 0, routes: [{ name: "index" }] }),
    target: pila.key,
  });
};
