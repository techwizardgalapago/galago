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

// Valores de 'from' de las pantallas que se abren desde OTRA pestaña: el local
// que organiza un evento (Hoy -> Descubre) y lo guardado en el perfil
// (Perfil -> Hoy / Descubre). Esas pantallas vuelven a su origen con
// router.replace, pero se quedan en la pila de la pestaña donde viven.
const DESDE_OTRA_PESTANA = new Set(["evento", "perfil"]);

// Al tocar una pestaña, si su pila tiene una pantalla que se abrio desde otra
// pestaña, o no empieza por la portada, se deja solo con la portada.
//
// El caso que lo pedia: desde un evento se abre el local que lo organiza, que
// vive en Descubre. Se vuelve al evento y se toca Descubre: salia otra vez el
// local, y su 'atras' devolvia al evento, en vez de la lista de locales.
//
// Se limpia la pestaña a la que se ENTRA, no la que se deja: la que se deja
// conserva lo que habia (el evento sigue debajo para el 'atras' del sistema).
//
// Descubre se limpia SIEMPRE al tocarla: sale siempre la lista de locales.
// En Hoy y Perfil se respeta lo abierto dentro de la propia pestaña (en
// Perfil puede ser un formulario a medias).
//
// Si la portada ya estaba en el fondo se conserva la misma, con su scroll y su
// busqueda.
const portadaSiVieneDeFuera = ({ navigation, route }) => ({
  tabPress: () => {
    const pestanas = navigation.getState();
    const pila = pestanas?.routes.find((r) => r.key === route.key)?.state;
    if (!pila?.routes?.length) return;

    const [primera] = pila.routes;
    const vieneDeFuera = pila.routes.some((r) => DESDE_OTRA_PESTANA.has(r.params?.from));
    const siempre = route.name === "locales";
    if (primera.name === "index" && pila.routes.length === 1) return;
    if (primera.name === "index" && !vieneDeFuera && !siempre) return;

    const portada = primera.name === "index" ? primera : { name: "index" };
    navigation.dispatch({
      ...CommonActions.reset({
        ...pestanas,
        routes: pestanas.routes.map((r) =>
          r.key === route.key ? { ...r, state: { routes: [portada] } } : r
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
      screenListeners={portadaSiVieneDeFuera}
      // El 'atras' del sistema (Android) en la primera pantalla de una
      // pestaña vuelve a la pestaña de la que se venia, no siempre a Hoy: del
      // local abierto desde un evento, al evento.
      backBehavior="history"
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
