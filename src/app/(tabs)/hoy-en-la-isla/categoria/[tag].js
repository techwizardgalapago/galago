// Todos los eventos de una categoria, de todas las islas, con la opcion de
// quedarse en una sola.
//
// Se llega desde los chips de 'Categorias de eventos populares' del landing.
// La categoria y la isla viajan en la URL: asi la pantalla sobrevive a un
// refresco, se puede compartir el enlace, y al volver del detalle de un evento
// se recupera el filtro sin depender del historial.

import { useMemo, useState } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  Platform,
} from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSelector } from "react-redux";

import { useMedia } from "../../../../hooks/useMedia";
import { useTabBarInset } from "../../../../hooks/useTabBarInset";
import {
  TODAS_LAS_ISLAS,
  colorDeCategoria,
  etiquetasDeEvento,
  nombreDeTag,
  eventosDeCategoria,
  hrefDeCategoria,
  islasDeCategoria,
  normalizarTexto,
  yaPaso,
} from "../../../../features/events/categorias";

const MESES = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];

const formatearFecha = (event) => {
  const fecha = new Date(event?.eventDate ?? event?.startTime ?? NaN);
  if (Number.isNaN(fecha.getTime())) return "";
  return `${fecha.getDate()} ${MESES[fecha.getMonth()]}`;
};

const formatearHora = (value) => {
  if (!value) return "";
  if (typeof value === "string") {
    const match = value.match(/(\d{2}:\d{2})/);
    if (match) return match[1];
  }
  const fecha = new Date(value);
  return Number.isNaN(fecha.getTime()) ? "" : fecha.toISOString().slice(11, 16);
};

const formatearLugar = (event) => {
  const lugar = event?.eventVenueName || "";
  const isla = event?.eventIslandLocation || "";
  if (lugar && isla) return `${lugar}, ${isla}`;
  return lugar || isla || "";
};

const cabecera = (event) => {
  const fecha = formatearFecha(event);
  const inicio = formatearHora(event?.startTime);
  const fin = formatearHora(event?.endTime);
  const horas = inicio && fin ? `${inicio} - ${fin}` : inicio;
  return [fecha, horas].filter(Boolean).join("  ·  ");
};

export default function EventosPorCategoriaScreen() {
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 34);
  const tabBarInset = useTabBarInset();
  const { isMobile } = useMedia();
  const { tag, isla } = useLocalSearchParams();

  const categoria = typeof tag === "string" ? tag : "";
  const islaInicial = typeof isla === "string" && isla ? isla : TODAS_LAS_ISLAS;
  const [islaActiva, setIslaActiva] = useState(islaInicial);

  const allEvents = useSelector((s) => s.events?.list || []);

  const acento = colorDeCategoria(categoria);
  const hPad = isMobile ? 16 : 30;

  const islas = useMemo(
    () => islasDeCategoria(allEvents, categoria),
    [allEvents, categoria]
  );

  // Si la isla del enlace se queda sin eventos (porque se borro el ultimo, o
  // porque el enlace es viejo), el filtro apunta a una isla que ya no esta en
  // la fila de chips: sin esto la lista sale vacia y ningun chip marcado, que
  // parece un fallo de la app.
  const islaValida = islas.some(
    (i) => normalizarTexto(i) === normalizarTexto(islaActiva)
  )
    ? islaActiva
    : TODAS_LAS_ISLAS;

  const eventos = useMemo(
    () => eventosDeCategoria(allEvents, { tag: categoria, isla: islaValida }),
    [allEvents, categoria, islaValida]
  );

  const elegirIsla = (nueva) => {
    setIslaActiva(nueva);
    // La URL se mantiene al dia para que un refresco o un enlace compartido
    // caigan en el mismo filtro. replace y no push: cambiar de chip no es
    // navegar a otro sitio.
    router.replace(hrefDeCategoria(categoria, nueva));
  };

  // La categoria y la isla van en el enlace del detalle para que su boton de
  // volver traiga de vuelta a esta lista con el mismo filtro.
  const abrirEvento = (event) =>
    router.push(
      `/(tabs)/hoy-en-la-isla/${event.eventID}?from=categoria` +
        `&categoria=${encodeURIComponent(categoria)}` +
        `&isla=${encodeURIComponent(islaValida)}`
    );

  return (
    <LinearGradient
      colors={["#8D45E9", "#598CEF"]}
      start={{ x: 1, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={styles.background}
    >
      <Stack.Screen options={{ headerShown: false }} />

      <View
        style={[
          styles.container,
          isMobile ? styles.fullWidth : styles.maxWidth,
          { paddingTop: topInset },
        ]}
      >
        <View style={[styles.topSection, { paddingHorizontal: hPad }]}>
          <Pressable
            style={styles.backRow}
            // Destino explicito y no router.back(): a esta pantalla se llega
            // desde el landing, y el historial puede traer cualquier cosa
            // delante si se entro por un enlace.
            onPress={() => router.replace("/(tabs)/hoy-en-la-isla")}
            accessibilityRole="button"
          >
            <Ionicons name="chevron-back" size={20} color="#FDFDFC" />
            <Text style={styles.backText}>REGRESAR</Text>
          </Pressable>

          <Text style={styles.titulo}>{nombreDeTag(categoria)}</Text>
        </View>

        <View style={styles.card}>
          <View style={[styles.cardHeader, { paddingHorizontal: hPad }]}>
            <Text style={styles.sectionTitle}>Seleccionar isla:</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.islandChipsRow}
            >
              {islas.map((nombre) => {
                const activa =
                  normalizarTexto(nombre) === normalizarTexto(islaValida);
                return (
                  <Pressable
                    key={nombre}
                    onPress={() => elegirIsla(nombre)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: activa }}
                    style={[
                      styles.islandChip,
                      activa && { backgroundColor: acento },
                    ]}
                  >
                    <Text
                      style={[
                        styles.islandChipText,
                        activa && styles.islandChipTextSelected,
                      ]}
                    >
                      {nombre}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          <ScrollView
            style={styles.listScroll}
            contentContainerStyle={[
              styles.listContent,
              { paddingHorizontal: hPad, paddingBottom: tabBarInset + 24 },
            ]}
            showsVerticalScrollIndicator={false}
          >
            {eventos.length === 0 ? (
              /* Solo se llega aqui con la categoria entera vacia: los chips
                 de isla salen de los eventos que hay, asi que ninguna isla
                 elegible puede dejar la lista a cero. */
              <Text style={styles.vacio}>
                Todavía no hay eventos de {categoria}
              </Text>
            ) : (
              eventos.map((event) => {
                const pasado = yaPaso(event);
                return (
                  <Pressable
                    key={event.eventID}
                    style={[styles.eventRow, pasado && styles.eventRowPasado]}
                    onPress={() => abrirEvento(event)}
                    accessibilityRole="button"
                  >
                    <View style={[styles.eventBar, { backgroundColor: acento }]} />
                    <View style={styles.eventInfo}>
                      <View style={styles.eventMetaRow}>
                        <Text style={[styles.eventTime, { color: acento }]}>
                          {cabecera(event)}
                        </Text>
                        {pasado ? (
                          // Los pasados van al final de la lista, pero sin
                          // decirlo parecen proximos con una fecha rara.
                          <Text style={styles.yaPaso}>Ya pasó</Text>
                        ) : null}
                      </View>
                      <Text style={styles.eventTitle}>{event.eventName}</Text>
                      <Text style={styles.eventLocation}>{formatearLugar(event)}</Text>
                      <View style={styles.tagRow}>
                        {etiquetasDeEvento(event).map((etiqueta) => (
                          <View
                            key={etiqueta}
                            style={[styles.tagPill, { backgroundColor: `${acento}22` }]}
                          >
                            <Text style={[styles.tagText, { color: acento }]}>
                              {nombreDeTag(etiqueta)}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1 },
  container: { flex: 1, width: "100%" },
  fullWidth: { maxWidth: "100%" },
  maxWidth: { maxWidth: 900, alignSelf: "center" },

  topSection: { gap: 14, paddingBottom: 4 },
  backRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  backText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#FDFDFC",
    letterSpacing: 0.5,
  },
  titulo: {
    fontSize: 28,
    fontWeight: "600",
    color: "#FDFDFC",
  },

  card: {
    flex: 1,
    backgroundColor: "#FDFDFC",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    marginTop: 18,
    paddingTop: 12,
  },
  cardHeader: { paddingTop: 18, gap: 12 },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "400",
    color: "#000000",
    lineHeight: 30,
  },
  islandChipsRow: { gap: 12, paddingBottom: 4 },
  islandChip: {
    paddingHorizontal: 18,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: "#EDEDEC",
  },
  islandChipText: {
    fontSize: 14,
    fontWeight: "400",
    color: "#1B2222",
    lineHeight: 30,
  },
  islandChipTextSelected: { fontWeight: "500", color: "#FDFDFC" },

  listScroll: { flex: 1 },
  listContent: { paddingTop: 20, gap: 24 },
  vacio: {
    fontSize: 15,
    color: "#99A0A0",
    textAlign: "center",
    marginTop: 32,
  },

  eventRow: { flexDirection: "row", alignItems: "flex-start", gap: 14 },
  eventRowPasado: { opacity: 0.55 },
  eventBar: { width: 5, height: 110, borderRadius: 30, marginTop: 4 },
  eventInfo: { flex: 1, gap: 6 },
  eventMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  eventTime: { fontSize: 13, fontWeight: "600" },
  yaPaso: {
    fontSize: 11,
    fontWeight: "600",
    color: "#99A0A0",
    textTransform: "uppercase",
  },
  eventTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#3C3E3E",
    ...(Platform.OS === "web" ? { wordBreak: "break-word" } : null),
  },
  eventLocation: { fontSize: 16, fontWeight: "300", color: "#99A0A0" },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  tagPill: {
    paddingHorizontal: 12,
    height: 26,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  tagText: { fontSize: 12, fontWeight: "500" },
});
