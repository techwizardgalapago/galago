import { Tabs } from "expo-router";
import { CommonActions } from "@react-navigation/native";
import { Platform, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Contorno cuando la pestaña esta inactiva y solido en la actual, que es la
// convencion de iOS y Android: marca donde estas sin depender solo del color.
const icono = (base) => {
  const IconoPestana = ({ color, size, focused }) => (
    <Ionicons name={focused ? base : `${base}-outline`} size={size} color={color} />
  );
  IconoPestana.displayName = `IconoPestana(${base})`;
  return IconoPestana;
};

// Al salir de una pestaña, su pila se queda solo con la portada: al volver a
// ella se empieza por la portada y no por lo ultimo que se dejo abierto.
//
// El caso que lo pedia: desde un evento (pestaña Hoy) se abre el local que lo
// organiza, que vive en Descubre. La pila de Descubre nacia solo con ese
// local, sin la lista debajo. Al volver al evento y tocar Descubre salia otra
// vez el local, y su 'atras' devolvia al evento.
//
// No basta popToTopOnBlur de react-navigation: vuelve a la PRIMERA pantalla
// de la pila, que en ese caso es el local, y ademas no hace nada mientras la
// pila no se ha tocado tras abrir la app desde un enlace (en web, siempre).
//
// Las pantallas vuelven con destinos explicitos (backHref), no con el
// historial, asi que vaciar la pila al salir no rompe ningun 'atras'. Si la
// portada ya estaba en el fondo se conserva la misma, con su scroll y su
// busqueda.
const portadaAlSalir = ({ navigation, route }) => ({
  blur: () => {
    const pestanas = navigation.getState();
    const i = pestanas?.routes.findIndex((r) => r.key === route.key) ?? -1;
    // Si sigue siendo la pestaña activa no se ha salido de ella: se ha tapado
    // con algo de fuera de las pestañas.
    if (i < 0 || i === pestanas.index) return;

    const pila = pestanas.routes[i].state;
    if (!pila?.routes?.length) return;
    const [primera] = pila.routes;
    if (pila.routes.length === 1 && primera.name === "index") return;

    const portada = primera.name === "index" ? primera : { name: "index" };
    navigation.dispatch({
      ...CommonActions.reset({
        ...pestanas,
        routes: pestanas.routes.map((r, j) =>
          j === i ? { ...r, state: { routes: [portada] } } : r
        ),
      }),
      target: pestanas.key,
    });
  },
});

export default function TabLayout() {
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenListeners={portadaAlSalir}
      screenOptions={{
        headerShown: false,
        tabBarStyle: styles.tabBar,
        // Sin fondo propio: lo pinta el desenfoque de abajo.
        //
        // react-navigation monta este elemento con StyleSheet.absoluteFill,
        // y un hijo absoluto se posiciona DENTRO del padding del contenedor.
        // Como la barra reserva insets.bottom para el area de gestos de
        // Android, el desenfoque se quedaba corto y esa franja aparecia sin
        // cubrir. Se extiende por debajo del padding.
        // Solo en iOS, donde el desenfoque es nativo y no cuesta nada.
        //
        // En Android habria que pedir experimentalBlurMethod, que redibuja la
        // jerarquia de vistas para desenfocarla: eso dejaba toda la app con un
        // tinte blanco y colgaba el detalle de un local en una pantalla en
        // blanco. Ahi basta el fondo translucido de la propia barra.
        tabBarBackground:
          Platform.OS === "ios"
            ? () => (
                <BlurView
                  intensity={40}
                  tint="light"
                  style={[StyleSheet.absoluteFill, { bottom: -insets.bottom }]}
                />
              )
            : undefined,
      }}
    >
      <Tabs.Screen
        name='hoy-en-la-isla'
        options={{
          title: "Hoy",
          tabBarLabel: "Hoy",
          tabBarIcon: icono("today"),
        }}
      />
      <Tabs.Screen
        name='locales'
        options={{
          title: "Descubre",
          tabBarLabel: "Descubre",
          tabBarIcon: icono("storefront"),
        }}
      />
      <Tabs.Screen
        name='perfil'
        options={{
          title: "Perfil",
          tabBarLabel: "Perfil",
          tabBarIcon: icono("person"),
        }}
      />
      <Tabs.Screen
        name="settings/index"
        options={{ title: 'Settings', tabBarLabel: "Settings", href: null }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    // Flota sobre el contenido para que el desenfoque tenga algo que
    // desenfocar. Lo que hay debajo se tapa, por eso cada scroll reserva
    // espacio al final con useTabBarInset.
    position: "absolute",
    // En iOS translucido, porque encima va el desenfoque nativo.
    //
    // En Android OPACO a proposito. Android superpone su propia capa clara
    // sobre la zona de navegacion, y con un fondo translucido esa capa se
    // nota como un recuadro mas brillante, metido por los lados. Con el fondo
    // opaco queda camuflada, que es como se veia antes de hacer flotar la
    // barra. Ademas Android no desenfoca, asi que la translucidez no aportaba
    // nada ahi.
    backgroundColor: Platform.select({
      ios: "rgba(253,253,252,0.82)",
      default: "#FDFDFC",
    }),
    borderTopColor: "rgba(0,0,0,0.06)",
    // Mismo ancho que la columna de contenido (720). Con position absolute
    // alignSelf no aplica: se centra con left/right a 0 y margenes auto.
    left: 0,
    right: 0,
    marginHorizontal: "auto",
    maxWidth: 720,
  },
});
