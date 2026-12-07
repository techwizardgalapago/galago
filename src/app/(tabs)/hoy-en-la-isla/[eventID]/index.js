import {
  View,
  Text,
  ScrollView,
  Pressable,
  Image,
  StyleSheet,
  Platform,
  Linking,
  Modal,
} from "react-native";
import { useState } from "react";
import { useLocalSearchParams, router } from "expo-router";
import { useSelector, useDispatch } from "react-redux";
import { toggleFavorite } from "../../../../store/slices/authSlice";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";

import { useMedia } from "../../../../hooks/useMedia";
import CachedImage from "../../../../components/CachedImage";
import PhotoCarousel from "../../../../components/PhotoCarousel";
import { parseAttachmentImages } from "../../../../features/attachments/images";
import { useTabBarInset } from "../../../../hooks/useTabBarInset";
import {
  hrefDeCategoria,
  parseTags,
  nombreDeTag,
} from "../../../../features/events/categorias";
import {
  primero,
  organizadorDelEvento,
  urlDeMapsDelEvento,
  imagenDelOrganizador,
} from "../../../../utils/lugarEvento";
import { avatarPorClave } from "../../../../features/users/avatares";
import { getCategoryForVenue } from "../../../../features/venues/categoriaDeVenue";



const formatTimeValue = (value) => {
  if (!value) return "";
  if (typeof value === "string") {
    const match = value.match(/(\d{2}:\d{2})/);
    if (match) return match[1];
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(11, 16);
};

const formatTimeRange = (event) => {
  const start = formatTimeValue(event.startTime);
  const end = formatTimeValue(event.endTime);
  if (start && end) return `${start} - ${end}`;
  return start || end || "";
};

const formatDayDate = (startTime) => {
  if (!startTime) return "";
  const date = new Date(startTime);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
};

// Los eventos creados antes guardaban aqui el id del usuario. Un
// `recXXXXXXXXXXXXXX` no le dice nada a quien lee la ficha, asi que se trata
// como si no hubiera organizador y la fila no se pinta.
const ID_AIRTABLE = /^rec[A-Za-z0-9]{14}$/;
const nombreOrganizador = (valor) => {
  const texto = `${valor ?? ""}`.trim();
  return ID_AIRTABLE.test(texto) ? "" : texto;
};

// Aire bajo la descripcion, por encima de la barra de pestañas.
const ESPACIO_FINAL = 56;

const INFO_ROWS = [
  { label: "Día", getValue: (e) => formatDayDate(e.startTime) },
  { label: "Hora", getValue: (e) => formatTimeRange(e), highlight: true },
  { label: "Lugar", getValue: (e) => e.eventVenueName || "", isVenue: true },
  { label: "Dirección", getValue: (e) => e.direccionVenues || "" },
  {
    label: "Precio",
    getValue: (e) =>
      e.eventPrice ? `$${Number(e.eventPrice).toFixed(2)}` : "Gratis",
    highlight: true,
  },
  {
    label: "Organiza",
    getValue: (e) => nombreOrganizador(e.organizador),
    isOrganizador: true,
  },
];

export default function EventDetailScreen() {
  const tabBarInset = useTabBarInset();
  const { eventID, tab, from, categoria, isla } = useLocalSearchParams();
  // Ruta de vuelta, construida con lo que llego por parametro y no con el
  // historial: al historial le da igual de donde entraste, y si cambias de
  // pestaña mientras estas aqui te devolveria al ultimo sitio visitado.
  const backHref = (() => {
    const pestana = typeof tab === "string" ? tab : null;
    const origen = typeof from === "string" ? from : null;
    if (origen === "perfil") {
      return `/(tabs)/perfil${pestana ? `?tab=${pestana}` : ""}`;
    }
    // Desde la lista de una categoria se vuelve a esa lista, con la isla que
    // estuviera filtrando: devolver al landing haria empezar de cero.
    if (origen === "categoria" && typeof categoria === "string" && categoria) {
      return hrefDeCategoria(categoria, typeof isla === "string" ? isla : null);
    }
    return `/(tabs)/hoy-en-la-isla${pestana ? `?tab=${pestana}` : ""}`;
  })();
  const dispatch = useDispatch();
  const allEvents = useSelector((state) => state.events.list);
  const event = allEvents.find((e) => e.eventID === eventID);
  const authUser = useSelector((s) => s.auth?.user);
  const isFavorited = (authUser?.favoriteEvents || []).includes(eventID);
  const { isMobile } = useMedia();
  const contentWidth = isMobile ? { width: "100%" } : { width: "100%", maxWidth: 720 };
  const [whatsappConfirmVisible, setWhatsappConfirmVisible] = useState(false);
  const [mapsConfirmVisible, setMapsConfirmVisible] = useState(false);
  // Los Venues: el del lugar, para sus coordenadas, y el del negocio que
  // organiza, para su logo en el circulo de arriba.
  const allVenues = useSelector((s) => s.venues?.list);
  const venueDelLugar = useSelector((s) => {
    const id = primero(event?.eventVenueID);
    return id ? (s.venues?.list || []).find((v) => v.venueID === id) || null : null;
  });
  const imagenOrganizador = imagenDelOrganizador(event, allVenues || []);

  if (!event) {
    return (
      <View style={styles.notFound}>
        <Text>Evento no encontrado</Text>
      </View>
    );
  }

  // El aro de arriba es de quien organiza; las fotos del evento van en la
  // galería de abajo, a tamaño útil.
  const fotos = parseAttachmentImages(event.eventImage);
  const tags = parseTags(event.eventTags);
  const category = tags[0] ? nombreDeTag(tags[0]).toUpperCase() : "";

  const mapsUrl = urlDeMapsDelEvento(event, venueDelLugar);

  // Si organiza un negocio, su nombre lleva a la ficha del negocio; al volver
  // de alli se regresa a este evento. Uno organizado por una persona no.
  const negocioOrganizadorID = organizadorDelEvento(event);
  const abrirNegocioOrganizador = () => {
    const negocio = (allVenues || []).find((v) => v.venueID === negocioOrganizadorID);
    const pestana = typeof tab === "string" ? `&tab=${tab}` : "";
    router.push(
      `/(tabs)/locales/${getCategoryForVenue(negocio)}/${negocioOrganizadorID}?from=evento&evento=${eventID}${pestana}`
    );
  };

  // Las filas de la tabla que llevan a otro sitio.
  const enlaceDeFila = (row, value) => {
    if (row.isVenue && mapsUrl) {
      return {
        onPress: () => setMapsConfirmVisible(true),
        icono: "location-outline",
        etiqueta: `Ver ${value} en Google Maps`,
      };
    }
    if (row.isOrganizador && negocioOrganizadorID) {
      return {
        onPress: abrirNegocioOrganizador,
        icono: "storefront-outline",
        etiqueta: `Ver la ficha de ${value}`,
      };
    }
    return null;
  };
  const abrirMaps = () => {
    if (!mapsUrl) return;
    if (Platform.OS === "web") {
      window.open(mapsUrl, "_blank", "noopener");
      return;
    }
    Linking.openURL(mapsUrl);
  };

  const shareOnWhatsApp = () => {
    const msg = `${event.eventName} - ${formatTimeRange(event)}${event.eventVenueName ? ` en ${event.eventVenueName}` : ""}`;
    Linking.openURL(`whatsapp://send?text=${encodeURIComponent(msg)}`);
  };

  return (
    <LinearGradient
      colors={["#ED8924", "#009CAD", "#904CCC"]}
      start={{ x: 0.85, y: 0 }}
      end={{ x: 0.15, y: 1 }}
      style={styles.background}
    >
      <View style={styles.centerContainer}>
      {/* Action bar — absolute, above the card */}
      <View style={[styles.actionBar, contentWidth]}>
        <Pressable style={styles.circleBtn} onPress={() => router.replace(backHref)}>
          <Ionicons name="arrow-back" size={22} color="#1B2222" />
        </Pressable>
        <View style={styles.rightActions}>
          <Pressable
            style={[styles.circleBtn, styles.circleBtnBlue]}
            onPress={() => dispatch(toggleFavorite({ type: 'event', id: eventID }))}
          >
            <Ionicons name={isFavorited ? 'bookmark' : 'bookmark-outline'} size={22} color="#FDFDFC" />
          </Pressable>
          <Pressable
            style={[styles.circleBtn, styles.circleBtnGreen]}
            onPress={() => setWhatsappConfirmVisible(true)}
          >
            <Ionicons name="logo-whatsapp" size={22} color="#FDFDFC" />
          </Pressable>
          <Pressable style={[styles.circleBtn, styles.circleBtnOrange]}>
            <Ionicons name="share-outline" size={22} color="#FDFDFC" />
          </Pressable>
        </View>
      </View>

      {/* White card */}
      <View style={[styles.card, contentWidth]}>
        <ScrollView
          // El margen se SUMA a la altura de la barra flotante. Antes la
          // sustituia: la descripcion acababa justo debajo de la barra y no
          // se podia subir mas para leer el final con aire.
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: tabBarInset + ESPACIO_FINAL },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.imageRing}>
              <LinearGradient
                colors={["#F38FBB", "#FAA7CC"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.ringGradient}
              />
              {/* Quien organiza: el logo del negocio o el gosito de la
                  persona (ver imagenDelOrganizador). */}
              <View
                style={[
                  styles.imageInner,
                  imagenOrganizador?.gosito !== undefined && styles.imageInnerGosito,
                ]}
              >
                {imagenOrganizador?.uri ? (
                  <CachedImage
                    source={{ uri: imagenOrganizador.uri }}
                    style={styles.eventImage}
                  />
                ) : imagenOrganizador?.gosito !== undefined ? (
                  <Image
                    source={avatarPorClave(imagenOrganizador.gosito).imagen}
                    style={styles.gosito}
                    resizeMode="contain"
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                  />
                ) : (
                  <View style={[styles.eventImage, styles.imageFallback]} />
                )}
              </View>
            </View>
            <Text style={styles.eventTitle}>{event.eventName}</Text>
            {category ? (
              <Text style={styles.eventCategory}>{category}</Text>
            ) : null}
          </View>

          {/* Tags */}
          {tags.length > 0 && (
            <View style={styles.tagsRow}>
              {tags.map((tag) => (
                <View key={tag} style={styles.tagPill}>
                  <Text style={styles.tagText}>{nombreDeTag(tag)}</Text>
                </View>
              ))}
            </View>
          )}

          {/* Galería de fotos */}
          {fotos.length > 0 && (
            <View style={styles.galeriaWrapper}>
              <PhotoCarousel
                images={fotos}
                style={styles.galeria}
                imageStyle={styles.galeriaImagen}
              />
            </View>
          )}

          {/* Info table */}
          <View style={styles.tableWrapper}>
            <View style={styles.table}>
              {INFO_ROWS.map((row, index) => {
                const value = row.getValue(event);
                if (!value) return null;
                const isShaded = index % 2 === 1;
                const enlace = enlaceDeFila(row, value);
                return (
                  <View
                    key={row.label}
                    style={[
                      styles.tableRow,
                      isShaded && styles.tableRowShaded,
                      index === 0 && styles.tableRowFirst,
                    ]}
                  >
                    <View style={styles.tableCell}>
                      <Text style={styles.tableLabel}>{row.label}</Text>
                    </View>
                    {enlace ? (
                      <Pressable
                        onPress={enlace.onPress}
                        accessibilityRole="link"
                        accessibilityLabel={enlace.etiqueta}
                        style={[styles.tableCell, styles.tableCellValue, styles.lugarLink]}
                      >
                        <Text style={[styles.tableValue, styles.tableValueVenue, styles.lugarLinkTexto]}>
                          {value}
                        </Text>
                        <Ionicons name={enlace.icono} size={16} color="#0063A5" />
                      </Pressable>
                    ) : (
                      <View style={[styles.tableCell, styles.tableCellValue]}>
                        <Text
                          style={[
                            styles.tableValue,
                            row.isVenue && styles.tableValueVenue,
                          ]}
                        >
                          {value}
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          </View>

          {/* Description */}
          {event.eventDescription ? (
            <View style={styles.descSection}>
              <Text style={styles.descHeading}>Descripción</Text>
              <Text style={styles.descBody}>{event.eventDescription}</Text>
            </View>
          ) : null}
        </ScrollView>
      </View>
      </View>

      {/* Modal confirmación Google Maps */}
      <Modal
        visible={mapsConfirmVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setMapsConfirmVisible(false)}
      >
        <Pressable
          style={styles.backdrop}
          onPress={() => setMapsConfirmVisible(false)}
        />
        <View style={styles.confirmSheet}>
          <Text style={styles.confirmTitle}>Abrir Google Maps?</Text>
          <View style={styles.confirmActions}>
            <Pressable
              style={styles.cancelButton}
              onPress={() => setMapsConfirmVisible(false)}
            >
              <Text style={styles.cancelButtonText}>Cancelar</Text>
            </Pressable>
            <Pressable
              style={styles.openButton}
              onPress={() => {
                setMapsConfirmVisible(false);
                abrirMaps();
              }}
            >
              <Text style={styles.openButtonText}>Abrir</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Modal confirmación WhatsApp */}
      <Modal
        visible={whatsappConfirmVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setWhatsappConfirmVisible(false)}
      >
        <Pressable
          style={styles.backdrop}
          onPress={() => setWhatsappConfirmVisible(false)}
        />
        <View style={styles.confirmSheet}>
          <Text style={styles.confirmTitle}>Contactar por WhatsApp?</Text>
          <View style={styles.confirmActions}>
            <Pressable
              style={styles.cancelButton}
              onPress={() => setWhatsappConfirmVisible(false)}
            >
              <Text style={styles.cancelButtonText}>Cancelar</Text>
            </Pressable>
            <Pressable
              style={styles.openButton}
              onPress={() => {
                setWhatsappConfirmVisible(false);
                shareOnWhatsApp();
              }}
            >
              <Text style={styles.openButtonText}>Abrir</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  background: {
    flex: 1,
    paddingTop: Platform.OS === "ios" ? 44 : 24,
  },
  notFound: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  centerContainer: {
    flex: 1,
    alignItems: Platform.OS === "web" ? "center" : "stretch",
  },
  actionBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 30,
    paddingVertical: 14,
  },
  circleBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#EDEDEC",
    alignItems: "center",
    justifyContent: "center",
  },
  circleBtnBlue: { backgroundColor: "#0068AD" },
  circleBtnGreen: { backgroundColor: "#259D4E" },
  circleBtnOrange: { backgroundColor: "#F26719" },
  rightActions: {
    flexDirection: "row",
    gap: 17,
  },
  card: {
    flex: 1,
    backgroundColor: "#FDFDFC",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: "hidden",
  },
  scrollContent: {
    paddingTop: 33,
    gap: 24,
  },
  header: {
    alignItems: "center",
    gap: 24,
    paddingHorizontal: 30,
  },
  imageRing: {
    width: 63,
    height: 63,
    alignItems: "center",
    justifyContent: "center",
  },
  ringGradient: {
    position: "absolute",
    width: 63,
    height: 63,
    borderRadius: 31.5,
    borderWidth: 1.5,
    borderColor: "#1B2222",
  },
  imageInner: {
    width: 57,
    height: 57,
    borderRadius: 28.5,
    overflow: "hidden",
    backgroundColor: "#DDE1E1",
  },
  eventImage: {
    width: "100%",
    height: "100%",
  },
  // Mismo fondo que el circulo del perfil, para que el gosito se vea igual.
  imageInnerGosito: {
    backgroundColor: "#9FD4F2",
    alignItems: "center",
    justifyContent: "center",
  },
  gosito: {
    width: "86%",
    height: "86%",
  },
  imageFallback: {
    backgroundColor: "#DDE1E1",
  },
  eventTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1B2222",
    textAlign: "center",
  },
  eventCategory: {
    fontSize: 14,
    color: "#8F8F90",
    textAlign: "center",
  },
  tagsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    paddingHorizontal: 30,
    gap: 8,
  },
  tagPill: {
    backgroundColor: "rgba(230,83,0,0.1)",
    borderRadius: 15,
    paddingHorizontal: 12,
    paddingVertical: 0,
  },
  tagText: {
    fontSize: 12,
    fontWeight: "500",
    color: "#E65300",
    lineHeight: 26,
  },
  tableWrapper: {
    paddingHorizontal: 30,
  },
  // Mismo margen lateral que la tabla de abajo, para que la foto no se salga
  // de la columna de texto.
  galeriaWrapper: {
    paddingHorizontal: 30,
  },
  galeria: {
    width: "100%",
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: "#F0F0F0",
  },
  galeriaImagen: {
    width: "100%",
    aspectRatio: 333 / 200,
  },
  table: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#D5D6D6",
    overflow: "hidden",
  },
  tableRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#D5D6D6",
  },
  tableRowFirst: {
    borderTopWidth: 0,
  },
  tableRowShaded: {
    backgroundColor: "rgba(0,0,0,0.06)",
  },
  tableCell: {
    width: "35%",
    padding: 10,
    paddingHorizontal: 12,
  },
  tableCellValue: {
    width: "65%",
    borderLeftWidth: 1,
    borderLeftColor: "#D5D6D6",
  },
  tableLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#000000",
  },
  tableValue: {
    fontSize: 14,
    fontWeight: "300",
    color: "#000000",
  },
  tableValueVenue: {
    color: "#0063A5",
  },
  lugarLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  // Que un nombre largo baje de linea y no empuje el icono fuera.
  lugarLinkTexto: {
    flexShrink: 1,
  },
  descSection: {
    paddingHorizontal: 30,
    gap: 16,
  },
  descHeading: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1B2222",
  },
  descBody: {
    fontSize: 14,
    fontWeight: "300",
    color: "#1B2222",
    lineHeight: 16,
  },

  // WhatsApp confirm modal
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  confirmSheet: {
    backgroundColor: "#FDFDFC",
    borderTopLeftRadius: 15,
    borderTopRightRadius: 15,
    paddingTop: 22,
    paddingBottom: 40,
    paddingHorizontal: 22,
    gap: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 8,
  },
  confirmTitle: {
    fontSize: 18,
    fontWeight: "400",
    color: "#000000",
    textAlign: "center",
    lineHeight: 23,
  },
  confirmActions: {
    flexDirection: "row",
    gap: 6,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: "#EDEDEC",
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 25,
  },
  cancelButtonText: {
    fontSize: 14,
    fontWeight: "400",
    color: "#1B2222",
  },
  openButton: {
    flex: 1,
    backgroundColor: "#259D4E",
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 30,
  },
  openButtonText: {
    fontSize: 14,
    fontWeight: "500",
    color: "#FDFDFC",
  },
});
