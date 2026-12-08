import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  Image,
  ScrollView,
  StyleSheet,
  Platform,
  Linking,
  Dimensions,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  ActivityIndicator,
} from "react-native";
import { Stack, router, useLocalSearchParams, useNavigation } from "expo-router";
import { useDispatch, useSelector } from "react-redux";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";

import { selectVenueByIdFromState } from "../../../../../store/slices/venueSlice";
import { fetchSchedulesByVenue } from "../../../../../store/slices/schedulesByVenueSlice";
import { toggleFavorite } from "../../../../../store/slices/authSlice";
import { getVenueById } from "../../../../../services/venuesService";
import CachedImage from "../../../../../components/CachedImage";
import VisorDeFotos from "../../../../../components/VisorDeFotos";
import Estrellas from "../../../../../components/Estrellas";
import { ratingDeVenue, conteoDeVenue } from "../../../../../features/venues/rating";
import {
  getVenueRatings,
  getMyVenueRating,
  rateVenue,
} from "../../../../../services/ratingsService";
import { useTabBarInset } from "../../../../../hooks/useTabBarInset";
import { useMedia } from "../../../../../hooks/useMedia";
import { volverAOtraPestana } from "../../../../../utils/navegacion";

// -------- Constantes --------

const WEEKDAYS_ORDER = [
  "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo",
];
const EMPTY_SCHEDULES = [];
const { width: SCREEN_WIDTH } = Dimensions.get("window");
// El tope de 333 esta pensado para un telefono; en la columna de 720 de
// escritorio dejaba la foto pequena y perdida. Se mantiene la proporcion 3:2.
const IMAGE_MAX = Platform.OS === "web" ? 560 : 333;
const IMAGE_WIDTH = Math.min(SCREEN_WIDTH - 60, IMAGE_MAX);
const IMAGE_HEIGHT = Math.round((IMAGE_WIDTH * 2) / 3);

// -------- Helpers (misma lógica que perfil/negocios/[venueID]) --------

const normalizeWeekDay = (value) => {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return WEEKDAYS_ORDER[value] || null;
  const raw = String(value)
    .trim()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
  const map = {
    lunes: "Lunes", martes: "Martes", miercoles: "Miércoles",
    jueves: "Jueves", viernes: "Viernes", sabado: "Sábado", domingo: "Domingo",
    monday: "Lunes", tuesday: "Martes", wednesday: "Miércoles",
    thursday: "Jueves", friday: "Viernes", saturday: "Sábado", sunday: "Domingo",
  };
  if (map[raw]) return map[raw];
  const asNum = Number(raw);
  if (!Number.isNaN(asNum)) return WEEKDAYS_ORDER[asNum] || null;
  return null;
};

// La fecha de una opinion. Solo dia y mes: la hora exacta no le dice nada a
// quien esta leyendo si vale la pena entrar.
const formatearFecha = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const meses = [
    "ene", "feb", "mar", "abr", "may", "jun",
    "jul", "ago", "sep", "oct", "nov", "dic",
  ];
  return `${d.getDate()} ${meses[d.getMonth()]} ${d.getFullYear()}`;
};

const parseImages = (venueImage) => {
  try {
    if (Array.isArray(venueImage)) return venueImage;
    if (typeof venueImage === "string" && venueImage.trim()) {
      const parsed = JSON.parse(venueImage);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    /* ignore */
  }
  return [];
};

const getImageUrl = (imgObj) =>
  imgObj?.thumbnails?.large?.url || imgObj?.url || null;

// -------- Componente principal --------

export default function VenueDetailScreen() {
  const tabBarInset = useTabBarInset();
  const { isMobile } = useMedia();
  // Igual que el detalle de lugar turistico: en web la tarjeta se estiraba a
  // todo el navegador mientras el resto de la app vive en una columna de 720.
  const contentWidth = isMobile
    ? { width: "100%" }
    : { width: "100%", maxWidth: 720, alignSelf: "center" };
  const { venueID, category, from, tab, island, evento } = useLocalSearchParams();
  // Ruta de vuelta por parametro, no por historial: asi se regresa a donde se
  // entro aunque el usuario haya cambiado de pestaña mientras estaba aqui.
  const backHref = (() => {
    if (from === "perfil") {
      return `/(tabs)/perfil${typeof tab === "string" ? `?tab=${tab}` : ""}`;
    }
    // Desde 'Organiza' en la ficha de un evento se vuelve a ese evento.
    if (from === "evento" && typeof evento === "string" && evento) {
      return `/(tabs)/hoy-en-la-isla/${evento}${typeof tab === "string" ? `?tab=${tab}` : ""}`;
    }
    // Se devuelve la isla que estaba seleccionada en el listado, para no
    // reiniciar el filtro al volver.
    const isla =
      typeof island === "string" && island
        ? `?island=${encodeURIComponent(island)}`
        : "";
    return `/(tabs)/locales/${category}${isla}`;
  })();
  // Si se vino de otra pestaña (un evento o el perfil), al volver se borra el
  // historial de Descubre: al tocar Descubre despues sale siempre la lista.
  const navigation = useNavigation();
  const volver = () =>
    from === "perfil" || from === "evento"
      ? volverAOtraPestana(navigation, backHref)
      : router.replace(backHref);
  const dispatch = useDispatch();

  const venueGuardado = useSelector((s) => selectVenueByIdFromState(s, venueID));
  // El local pedido a la API, por si aun no esta en los datos de la app (en
  // web, al abrir la pagina directamente, los locales tardan en cargar) o no
  // esta entre ellos. Hasta que responde se muestra 'Cargando', no 'No se
  // encontro el local'.
  const [venueRemoto, setVenueRemoto] = useState(null);
  const [venueConsultado, setVenueConsultado] = useState(false);
  const venue = venueGuardado || venueRemoto;
  const authUser = useSelector((s) => s.auth?.user);
  const isFavorited = (authUser?.favoriteVenues || []).includes(venueID);
  const schedulesByVenue = useSelector(
    (s) => s.schedulesByVenue?.schedulesByVenueID?.[venueID] || EMPTY_SCHEDULES
  );

  const [remoteSchedules, setRemoteSchedules] = useState(EMPTY_SCHEDULES);
  const [imageIndex, setImageIndex] = useState(0);
  const imageScrollRef = useRef(null);

  const [ratingModalVisible, setRatingModalVisible] = useState(false);
  const [selectedStars, setSelectedStars] = useState(0);
  const [ratingComment, setRatingComment] = useState("");
  const [opiniones, setOpiniones] = useState([]);
  const [miOpinion, setMiOpinion] = useState(null);
  const [enviandoRating, setEnviandoRating] = useState(false);
  const [errorRating, setErrorRating] = useState("");
  const [avisoRating, setAvisoRating] = useState("");
  const [mapsConfirmVisible, setMapsConfirmVisible] = useState(false);
  const [whatsappConfirmVisible, setWhatsappConfirmVisible] = useState(false);

  // Carga de schedules locales (native) y remotos
  useEffect(() => {
    if (!venueID || Platform.OS === "web") return;
    dispatch(fetchSchedulesByVenue(venueID));
  }, [dispatch, venueID]);

  useEffect(() => {
    if (!venueID) return;
    let active = true;
    setVenueConsultado(false);
    setVenueRemoto(null);
    getVenueById(venueID)
      .then((res) => {
        if (!active) return;
        const record = res?.fields ? res.fields : res;
        const next = Array.isArray(record?.VenueSchedules)
          ? record.VenueSchedules
          : [];
        setRemoteSchedules(next);
        setVenueRemoto(record?.venueName ? { venueID, ...record } : null);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setVenueConsultado(true);
      });
    return () => { active = false; };
  }, [venueID]);

  // Imágenes para el carousel
  const images = useMemo(() => {
    const parsed = parseImages(venue?.venueImage);
    const urls = parsed.map(getImageUrl).filter(Boolean);
    return urls.length ? urls : [null];
  }, [venue?.venueImage]);

  // La foto abierta a pantalla completa, o null.
  const [fotoAbierta, setFotoAbierta] = useState(null);
  const fotosReales = images.filter(Boolean);

  const goNextImage = () => {
    const next = (imageIndex + 1) % images.length;
    setImageIndex(next);
    imageScrollRef.current?.scrollTo({ x: next * IMAGE_WIDTH, animated: true });
  };

  const goPrevImage = () => {
    const prev = (imageIndex - 1 + images.length) % images.length;
    setImageIndex(prev);
    imageScrollRef.current?.scrollTo({ x: prev * IMAGE_WIDTH, animated: true });
  };

  // Normalización de horarios
  const normalizedSchedules = useMemo(() => {
    const rawFromVenue =
      Array.isArray(venue?.VenueSchedules) && venue.VenueSchedules.length
        ? venue.VenueSchedules
        : [];
    const raw = rawFromVenue.length
      ? rawFromVenue
      : remoteSchedules.length
      ? remoteSchedules
      : schedulesByVenue;

    const orderMap = WEEKDAYS_ORDER.reduce((acc, d, idx) => {
      acc[d] = idx;
      return acc;
    }, {});

    return (raw || [])
      .map((r) => {
        const item = r?.fields ? r.fields : r;
        const weekDay = normalizeWeekDay(
          item.weekDay ?? item.dayOfWeek ?? item.day
        );
        if (!weekDay) return null;
        return {
          weekDay,
          openingTime_:
            item.openingTime_ ?? item.openingTime ?? item.openTime ?? null,
          closingTime_:
            item.closingTime_ ?? item.closingTime ?? item.closeTime ?? null,
        };
      })
      .filter(Boolean)
      .sort((a, b) => (orderMap[a.weekDay] ?? 99) - (orderMap[b.weekDay] ?? 99));
  }, [venue?.VenueSchedules, schedulesByVenue, remoteSchedules]);

  const schedulesByDay = useMemo(() => {
    const map = {};
    normalizedSchedules.forEach(({ weekDay, openingTime_, closingTime_ }) => {
      if (!map[weekDay]) map[weekDay] = [];
      map[weekDay].push({ openingTime_, closingTime_ });
    });
    return map;
  }, [normalizedSchedules]);

  // Tags (igual que perfil/negocios/[venueID])
  //
  // Mientras un local no tenga valoraciones publicadas la nota sale
  // provisional; 'ratingDeVenue' es el unico sitio donde se decide eso. Sin
  // local todavia no se pinta nada.
  const rating = venue ? ratingDeVenue(venue) : null;
  const conteoRating = venue ? conteoDeVenue(venue) : 0;
  const priceValue = venue?.venuePriceRange ?? venue?.priceRange;
  const ecoFriendly = venue?.ecoFriendly ?? venue?.isEcoFriendly;
  const acceptsCard =
    venue?.acceptsCard ?? venue?.acceptsCardPayments ?? venue?.cardAccepted;

  const normalizedPrice =
    typeof priceValue === "number"
      ? "$".repeat(Math.max(1, Math.min(4, Math.round(priceValue))))
      : typeof priceValue === "string" && priceValue.trim()
      ? priceValue.trim()
      : null;

  // Acciones
  const lat =
    typeof venue?.latitude === "number"
      ? venue.latitude
      : Number(venue?.latitude);
  const lng =
    typeof venue?.longitude === "number"
      ? venue.longitude
      : Number(venue?.longitud ?? venue?.longitude);

  const openMaps = useCallback(async () => {
    const hasCoords = Number.isFinite(lat) && Number.isFinite(lng);
    const label = encodeURIComponent(venue?.venueName || "Ubicación");
    const appleUrl = hasCoords ? `maps://?q=${lat},${lng}` : `maps://?q=${label}`;
    const googleUrl = hasCoords
      ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
      : `https://www.google.com/maps/search/?api=1&query=${label}`;
    if (Platform.OS === "web") {
      window.open(googleUrl, "_blank", "noopener");
      return;
    }
    const canOpen = await Linking.canOpenURL(appleUrl);
    Linking.openURL(canOpen ? appleUrl : googleUrl);
  }, [lat, lng, venue?.venueName]);

  const openWhatsApp = useCallback(async () => {
    const rawPhone = `${venue?.venueContact ?? ""}`.trim();
    if (!rawPhone) return;
    const normalized = rawPhone.replace(/[^\d+]/g, "");
    const phone = normalized.startsWith("+") ? normalized.slice(1) : normalized;
    const message = encodeURIComponent(
      `Hola, te escribo por ${venue?.venueName || "tu negocio"}.`
    );
    const appUrl = `whatsapp://send?phone=${phone}&text=${message}`;
    const webUrl = `https://wa.me/${phone}?text=${message}`;
    if (Platform.OS === "web") {
      window.open(webUrl, "_blank", "noopener");
      return;
    }
    const canOpen = await Linking.canOpenURL(appUrl);
    Linking.openURL(canOpen ? appUrl : webUrl);
  }, [venue?.venueContact, venue?.venueName]);

  // -------- Valoraciones --------

  const miUserID = authUser?.userID || null;

  // El dueño no califica su propio negocio. El backend lo rechaza igual, pero
  // enseñarle el boton para que luego le digan que no es peor que no
  // enseñarselo.
  const esMiNegocio = useMemo(() => {
    if (!miUserID) return false;
    const duenos = venue?.userID;
    if (Array.isArray(duenos)) return duenos.includes(miUserID);
    return duenos === miUserID;
  }, [venue?.userID, miUserID]);

  const cargarOpiniones = useCallback(async () => {
    if (!venueID) return;
    try {
      const lista = await getVenueRatings(venueID);
      setOpiniones(lista);
    } catch {
      // Sin opiniones la ficha sigue sirviendo: no se tumba la pantalla.
      setOpiniones([]);
    }
  }, [venueID]);

  useEffect(() => {
    cargarOpiniones();
  }, [cargarOpiniones]);

  // La propia hace falta para poder decir 'la tuya esta en revision' y para
  // que el formulario se abra con lo que ya habia escrito en lugar de en
  // blanco.
  useEffect(() => {
    if (!venueID || !miUserID) {
      setMiOpinion(null);
      return;
    }
    let activo = true;
    getMyVenueRating(venueID)
      .then((mia) => {
        if (!activo) return;
        setMiOpinion(mia);
        if (mia) {
          setSelectedStars(mia.ratingStars || 0);
          setRatingComment(mia.ratingComment || "");
        }
      })
      .catch(() => {});
    return () => {
      activo = false;
    };
  }, [venueID, miUserID]);

  const abrirRating = useCallback(() => {
    if (!miUserID) {
      router.push("/(auth)/login");
      return;
    }
    setErrorRating("");
    setRatingModalVisible(true);
  }, [miUserID]);

  const publicarRating = useCallback(async () => {
    if (selectedStars < 1) {
      setErrorRating("Elige cuántas estrellas le das.");
      return;
    }
    const comentario = ratingComment.trim();
    if (comentario.length < 5) {
      setErrorRating("Cuéntanos en una frase cómo te fue.");
      return;
    }

    setErrorRating("");
    setEnviandoRating(true);
    try {
      const guardada = await rateVenue({
        venueID,
        estrellas: selectedStars,
        comentario,
      });
      setMiOpinion(guardada);
      setRatingModalVisible(false);
      // Nace oculta: si no se dice, parece que no se guardo nada.
      setAvisoRating("Gracias. Tu opinión se publicará cuando la revisemos.");
      cargarOpiniones();
    } catch (error) {
      const status = error?.response?.status;
      if (status === 403) {
        setErrorRating("No puedes calificar tu propio negocio.");
      } else if (status === 401) {
        setRatingModalVisible(false);
        router.push("/(auth)/login");
      } else {
        setErrorRating("No se pudo guardar tu opinión. Inténtalo de nuevo.");
      }
    } finally {
      setEnviandoRating(false);
    }
  }, [selectedStars, ratingComment, venueID, cargarOpiniones]);

  if (!venue) {
    return (
      <LinearGradient
        colors={["#8D45E9", "#598CEF"]}
        start={{ x: 1, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={styles.background}
      >
        <Stack.Screen options={{ headerShown: false }} />
        <View style={styles.notFound}>
          {venueConsultado ? (
            <>
              <Text style={styles.notFoundText}>No se encontró el local.</Text>
              <Pressable onPress={volver} style={styles.notFoundBack}>
                <Text style={styles.notFoundBackText}>Regresar</Text>
              </Pressable>
            </>
          ) : (
            <>
              <ActivityIndicator color='#FFFFFF' />
              <Text style={styles.notFoundText}>Cargando…</Text>
            </>
          )}
        </View>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient
      colors={["#8D45E9", "#598CEF"]}
      start={{ x: 1, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={styles.background}
    >
      <Stack.Screen options={{ headerShown: false }} />

      {/* Tarjeta blanca scrollable */}
      <View style={[styles.card, contentWidth]}>
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: tabBarInset }]}
          showsVerticalScrollIndicator={false}
        >
          {/* Carousel de imágenes */}
          <View style={styles.carouselWrapper}>
            <ScrollView
              ref={imageScrollRef}
              horizontal
              pagingEnabled
              scrollEnabled={images.length > 1}
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) => {
                const idx = Math.round(
                  e.nativeEvent.contentOffset.x / IMAGE_WIDTH
                );
                setImageIndex(idx);
              }}
              style={{ width: IMAGE_WIDTH }}
            >
              {images.map((url, i) =>
                url ? (
                  <Pressable
                    key={i}
                    onPress={() => setFotoAbierta(i)}
                    accessibilityRole="imagebutton"
                    accessibilityLabel={`Ver foto ${i + 1} completa`}
                  >
                    <CachedImage
                      source={{ uri: url }}
                      style={styles.heroImage}
                      resizeMode="cover"
                    />
                  </Pressable>
                ) : (
                  <View key={i} style={styles.heroPlaceholder} />
                )
              )}
            </ScrollView>
            {images.length > 1 && imageIndex < images.length - 1 && (
              <Pressable style={styles.arrowRight} onPress={goNextImage}>
                <Ionicons name="chevron-forward" size={20} color="#1B2222" />
              </Pressable>
            )}
            {images.length > 1 && imageIndex > 0 && (
              <Pressable style={styles.arrowLeft} onPress={goPrevImage}>
                <Ionicons name="chevron-back" size={20} color="#1B2222" />
              </Pressable>
            )}
          </View>

          <VisorDeFotos
            visible={fotoAbierta !== null}
            fotos={fotosReales}
            inicial={fotoAbierta ?? 0}
            onClose={() => setFotoAbierta(null)}
          />

          {/* Nombre y categoría */}
          <View style={styles.titleBlock}>
            <Text style={styles.title}>{venue.venueName || "Sin nombre"}</Text>
            {!!venue.venueCategory && (
              <Text style={styles.subtitle}>{venue.venueCategory}</Text>
            )}
          </View>

          {/* Tags */}
          <View style={styles.tagRow}>
            {ecoFriendly ? (
              <View style={[styles.tag, styles.tagGreen]}>
                <Text style={styles.tagTextLight}>
                  {typeof ecoFriendly === "string" ? ecoFriendly : "Eco-Friendly"}
                </Text>
              </View>
            ) : null}
            {acceptsCard ? (
              <View style={[styles.tag, styles.tagOrange]}>
                <Text style={styles.tagText}>
                  {typeof acceptsCard === "string" ? acceptsCard : "acepta tarjeta"}
                </Text>
              </View>
            ) : null}
            {normalizedPrice ? (
              <View style={[styles.tag, styles.tagOrange]}>
                <Text style={styles.tagText}>
                  {normalizedPrice.slice(0, 2)}
                  <Text style={styles.tagTextMuted}>
                    {"$".repeat(Math.max(0, 4 - normalizedPrice.length))}
                  </Text>
                </Text>
              </View>
            ) : null}
            {Number.isFinite(rating) ? (
              <View style={[styles.tag, styles.tagOrange]}>
                <Estrellas rating={rating} conteo={conteoRating} />
              </View>
            ) : null}
          </View>

          {/* Descripción */}
          {!!venue.venueDescription && (
            <Text style={styles.description}>{venue.venueDescription}</Text>
          )}

          {/* Tabla de horarios */}
          <View style={styles.table}>
            {WEEKDAYS_ORDER.map((day, index) => {
              const segments = schedulesByDay[day] || [];
              const value = segments.length
                ? segments
                    .map(
                      (s) =>
                        `${s.openingTime_ ?? "--:--"} - ${s.closingTime_ ?? "--:--"}`
                    )
                    .join("  ")
                : "Cerrado";
              return (
                <View
                  key={day}
                  style={[
                    styles.tableRow,
                    index % 2 === 1 && styles.tableRowAlt,
                  ]}
                >
                  <View style={styles.tableDay}>
                    <Text style={styles.tableDayText}>{day}</Text>
                  </View>
                  <View style={styles.tableValue}>
                    <Text style={styles.tableValueText}>{value}</Text>
                  </View>
                </View>
              );
            })}
          </View>

          {/* Opiniones */}
          <View style={styles.opinionesBlock}>
            <Text style={styles.opinionesTitulo}>
              {conteoRating > 0
                ? `Opiniones (${conteoRating})`
                : "Opiniones"}
            </Text>

            {avisoRating ? (
              <Text style={styles.opinionesAviso}>{avisoRating}</Text>
            ) : miOpinion && miOpinion.ratingStatus !== "publicada" ? (
              <Text style={styles.opinionesAviso}>
                Tu opinión está en revisión.
              </Text>
            ) : null}

            {opiniones.length === 0 ? (
              <Text style={styles.opinionesVacio}>
                Todavía nadie ha opinado sobre este lugar.
              </Text>
            ) : (
              opiniones.map((opinion) => (
                <View key={opinion.ratingID} style={styles.opinion}>
                  <View style={styles.opinionCabecera}>
                    <Text style={styles.opinionAutor} numberOfLines={1}>
                      {opinion.ratingAuthor || "Visitante"}
                    </Text>
                    <Estrellas
                      rating={opinion.ratingStars}
                      size={12}
                      mostrarNumero={false}
                    />
                  </View>
                  <Text style={styles.opinionTexto}>
                    {opinion.ratingComment}
                  </Text>
                  {opinion.ratingCreatedAt ? (
                    <Text style={styles.opinionFecha}>
                      {formatearFecha(opinion.ratingCreatedAt)}
                    </Text>
                  ) : null}
                </View>
              ))
            )}
          </View>

          {/* Espaciado para la barra de acciones sticky */}
          <View style={{ height: 100 }} />
        </ScrollView>
      </View>

      {/* Barra de acciones sticky */}
      <View style={[styles.actionBar, { bottom: tabBarInset }]}>
        <Pressable style={styles.actionBack} onPress={volver}>
          <Ionicons name="arrow-back" size={20} color="#1B2222" />
        </Pressable>

        <View style={styles.actionButtons}>
          {esMiNegocio ? null : (
            <Pressable
              style={[styles.actionBtn, styles.actionYellow]}
              onPress={abrirRating}
              accessibilityLabel={
                miOpinion ? "Editar tu calificación" : "Calificar este lugar"
              }
            >
              <Ionicons
                name={miOpinion ? "star" : "star-outline"}
                size={22}
                color="#FDFDFC"
              />
            </Pressable>
          )}
          <Pressable
            style={[styles.actionBtn, styles.actionBlue]}
            onPress={() => setMapsConfirmVisible(true)}
          >
            <Ionicons name="map" size={22} color="#FDFDFC" />
          </Pressable>
          <Pressable
            style={[styles.actionBtn, styles.actionGreen]}
            onPress={() => setWhatsappConfirmVisible(true)}
          >
            <Ionicons name="logo-whatsapp" size={22} color="#FDFDFC" />
          </Pressable>
          {/* Guardar en sitios guardados */}
          <Pressable
            style={[styles.actionBtn, styles.actionOrange]}
            onPress={() =>
              dispatch(toggleFavorite({ type: "venue", id: venueID, data: venue }))
            }
          >
            <Ionicons
              name={isFavorited ? "bookmark" : "bookmark-outline"}
              size={22}
              color="#FDFDFC"
            />
          </Pressable>
        </View>
      </View>
      {/* Modal confirmación Maps */}
      <Modal
        visible={mapsConfirmVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setMapsConfirmVisible(false)}
      >
        <Pressable
          style={styles.ratingBackdrop}
          onPress={() => setMapsConfirmVisible(false)}
        />
        <View style={styles.mapsConfirmSheet}>
          <Text style={styles.mapsConfirmTitle}>Abrir Google Maps?</Text>
          <View style={styles.ratingActions}>
            <Pressable
              style={styles.cancelButton}
              onPress={() => setMapsConfirmVisible(false)}
            >
              <Text style={styles.cancelButtonText}>Cancelar</Text>
            </Pressable>
            <Pressable
              style={styles.publishButton}
              onPress={() => {
                setMapsConfirmVisible(false);
                openMaps();
              }}
            >
              <Text style={styles.publishButtonText}>Abrir</Text>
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
          style={styles.ratingBackdrop}
          onPress={() => setWhatsappConfirmVisible(false)}
        />
        <View style={styles.mapsConfirmSheet}>
          <Text style={styles.mapsConfirmTitle}>Contactar por WhatsApp?</Text>
          <View style={styles.ratingActions}>
            <Pressable
              style={styles.cancelButton}
              onPress={() => setWhatsappConfirmVisible(false)}
            >
              <Text style={styles.cancelButtonText}>Cancelar</Text>
            </Pressable>
            <Pressable
              style={styles.publishButton}
              onPress={() => {
                setWhatsappConfirmVisible(false);
                openWhatsApp();
              }}
            >
              <Text style={styles.publishButtonText}>Abrir</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Modal de rating */}
      <Modal
        visible={ratingModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setRatingModalVisible(false)}
      >
        <Pressable
          style={styles.ratingBackdrop}
          onPress={() => setRatingModalVisible(false)}
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.ratingSheetWrapper}
        >
          <View style={styles.ratingSheet}>
            {/* Puntaje */}
            <View style={styles.ratingSection}>
              <Text style={styles.ratingSectionLabel}>Tu Puntaje</Text>
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Pressable key={n} onPress={() => setSelectedStars(n)}>
                    <Ionicons
                      name={n <= selectedStars ? "star" : "star-outline"}
                      size={24}
                      color={n <= selectedStars ? "#FFBE3B" : "#C4C4C4"}
                    />
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Comentario */}
            <View style={styles.ratingSection}>
              <Text style={styles.ratingSectionLabel}>Comentario</Text>
              <View style={styles.commentBox}>
                <TextInput
                  style={styles.commentInput}
                  placeholder="Cuéntanos tu experiencia..."
                  placeholderTextColor="#99A0A0"
                  multiline
                  maxLength={240}
                  value={ratingComment}
                  onChangeText={setRatingComment}
                  textAlignVertical="top"
                />
                <Text style={styles.commentCount}>{ratingComment.length}/240</Text>
              </View>
            </View>

            {errorRating ? (
              <Text style={styles.ratingError}>{errorRating}</Text>
            ) : null}

            {/* Botones */}
            <View style={styles.ratingActions}>
              <Pressable
                style={styles.cancelButton}
                disabled={enviandoRating}
                onPress={() => {
                  setRatingModalVisible(false);
                  setErrorRating("");
                  // No se borra lo escrito: si la persona ya tenia una
                  // opinion, al reabrir sigue estando la suya.
                  setSelectedStars(miOpinion?.ratingStars || 0);
                  setRatingComment(miOpinion?.ratingComment || "");
                }}
              >
                <Text style={styles.cancelButtonText}>Cancelar</Text>
              </Pressable>
              <Pressable
                style={[
                  styles.publishButton,
                  enviandoRating && styles.publishButtonDisabled,
                ]}
                disabled={enviandoRating}
                onPress={publicarRating}
              >
                <Text style={styles.publishButtonText}>
                  {enviandoRating ? "Enviando..." : "Publicar"}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  background: {
    flex: 1,
  },
  card: {
    flex: 1,
    backgroundColor: "#FDFDFC",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    marginTop: Platform.OS === "ios" ? 54 : 34,
    overflow: "hidden",
  },
  scrollContent: {
    paddingTop: 20,
    paddingHorizontal: 30,
    alignItems: "center",
    gap: 18,
  },

  // Carousel
  carouselWrapper: {
    width: IMAGE_WIDTH,
    height: IMAGE_HEIGHT,
    borderRadius: 10,
    overflow: "visible",
    position: "relative",
  },
  heroImage: {
    width: IMAGE_WIDTH,
    height: IMAGE_HEIGHT,
    borderRadius: 10,
  },
  heroPlaceholder: {
    width: IMAGE_WIDTH,
    height: IMAGE_HEIGHT,
    borderRadius: 10,
    backgroundColor: "#DDE1E1",
  },
  arrowRight: {
    position: "absolute",
    right: -8,
    top: "50%",
    marginTop: -16,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.9)",
    alignItems: "center",
    justifyContent: "center",
  },
  arrowLeft: {
    position: "absolute",
    left: -8,
    top: "50%",
    marginTop: -16,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.9)",
    alignItems: "center",
    justifyContent: "center",
  },

  // Título
  titleBlock: {
    alignItems: "center",
    gap: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1B2222",
    textAlign: "center",
  },
  subtitle: {
    fontSize: 14,
    fontWeight: "400",
    color: "#8F8F90",
    textAlign: "center",
  },

  // Tags
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "center",
  },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    borderRadius: 15,
    height: 26,
  },
  tagOrange: {
    backgroundColor: "rgba(230,83,0,0.1)",
  },
  tagGreen: {
    backgroundColor: "rgba(135,170,24,0.7)",
  },
  tagText: {
    fontSize: 12,
    fontWeight: "500",
    color: "#E65300",
    lineHeight: 26,
  },
  tagTextLight: {
    fontSize: 12,
    fontWeight: "500",
    color: "#FDFDFC",
    lineHeight: 26,
  },
  tagTextMuted: {
    fontSize: 12,
    fontWeight: "500",
    color: "rgba(230,83,0,0.5)",
  },

  // Descripción
  description: {
    fontSize: 14,
    fontWeight: "300",
    color: "#1B2222",
    lineHeight: 15.7,
    width: "100%",
  },

  // Tabla de horarios
  table: {
    width: "100%",
    borderWidth: 1,
    borderColor: "#D5D6D6",
    borderRadius: 10,
    overflow: "hidden",
  },
  tableRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#D5D6D6",
  },
  tableRowAlt: {
    backgroundColor: "rgba(0,0,0,0.06)",
  },
  tableDay: {
    width: 93,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRightWidth: 1,
    borderRightColor: "#D5D6D6",
  },
  tableDayText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#000",
    lineHeight: 18.2,
  },
  tableValue: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  tableValueText: {
    fontSize: 14,
    fontWeight: "300",
    color: "#000",
    lineHeight: 18.2,
  },

  // Barra de acciones sticky
  actionBar: {
    position: "absolute",
    // El `bottom` se fija en el elemento con la altura de la barra de
    // pestañas: esta flota tambien en bottom 0 y se dibuja despues, asi que
    // con 0 aqui quedaria tapada por completo.
    bottom: 0,
    // Acotada como el resto del contenido. Con position absolute alignSelf no
    // aplica: se centra con left/right a 0 y margenes automaticos.
    left: 0,
    right: 0,
    maxWidth: 720,
    marginHorizontal: "auto",
    backgroundColor: "rgba(255,255,255,0.9)",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 30,
    paddingTop: 16,
    paddingBottom: Platform.OS === "ios" ? 30 : 20,
  },
  actionBack: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#EDEDEC",
    alignItems: "center",
    justifyContent: "center",
  },
  actionButtons: {
    flexDirection: "row",
    gap: 14,
    alignItems: "center",
  },
  actionBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
  },
  actionYellow: { backgroundColor: "#FFBE3B" },
  actionBlue: { backgroundColor: "#0068AD" },
  actionGreen: { backgroundColor: "#259D4E" },
  actionOrange: { backgroundColor: "#F26719" },

  // Not found
  notFound: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
  },
  notFoundText: {
    fontSize: 16,
    color: "#FDFDFC",
    fontWeight: "500",
  },
  notFoundBack: {
    paddingHorizontal: 24,
    paddingVertical: 10,
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: 20,
  },
  notFoundBackText: {
    color: "#FDFDFC",
    fontSize: 15,
  },

  // Maps confirm modal
  mapsConfirmSheet: {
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
  mapsConfirmTitle: {
    fontSize: 18,
    fontWeight: "400",
    color: "#000000",
    textAlign: "center",
    lineHeight: 23,
  },

  // Rating modal
  ratingBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  ratingSheetWrapper: {
    backgroundColor: "transparent",
  },
  ratingSheet: {
    backgroundColor: "#FDFDFC",
    borderTopLeftRadius: 15,
    borderTopRightRadius: 15,
    paddingTop: 22,
    paddingBottom: 40,
    paddingHorizontal: 22,
    gap: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 8,
  },
  ratingSection: {
    gap: 14,
  },
  ratingSectionLabel: {
    fontSize: 18,
    fontWeight: "400",
    color: "#000000",
    lineHeight: 23,
  },
  starsRow: {
    flexDirection: "row",
    gap: 10,
  },
  commentBox: {
    backgroundColor: "#EDEDEC",
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 28,
    minHeight: 137,
  },
  commentInput: {
    fontSize: 14,
    fontWeight: "400",
    color: "#1B2222",
    lineHeight: 18,
    flex: 1,
    minHeight: 90,
  },
  commentCount: {
    fontSize: 9,
    fontWeight: "500",
    color: "#99A0A0",
    textAlign: "right",
    marginTop: 4,
  },
  ratingActions: {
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
  publishButton: {
    flex: 1,
    backgroundColor: "#259D4E",
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 30,
  },
  publishButtonText: {
    fontSize: 14,
    fontWeight: "500",
    color: "#FDFDFC",
  },
  publishButtonDisabled: {
    opacity: 0.6,
  },
  ratingError: {
    fontSize: 13,
    fontWeight: "400",
    color: "#C0392B",
    marginTop: 4,
  },

  // Opiniones
  opinionesBlock: {
    width: "100%",
    marginTop: 24,
    gap: 12,
  },
  opinionesTitulo: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1B2222",
  },
  opinionesAviso: {
    fontSize: 13,
    fontWeight: "400",
    color: "#E65300",
  },
  opinionesVacio: {
    fontSize: 14,
    fontWeight: "300",
    color: "#99A0A0",
  },
  opinion: {
    width: "100%",
    borderWidth: 1,
    borderColor: "#D5D6D6",
    borderRadius: 10,
    padding: 12,
    gap: 6,
  },
  opinionCabecera: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  opinionAutor: {
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
    color: "#1B2222",
  },
  opinionTexto: {
    fontSize: 14,
    fontWeight: "300",
    color: "#1B2222",
    lineHeight: 19,
  },
  opinionFecha: {
    fontSize: 12,
    fontWeight: "300",
    color: "#99A0A0",
  },
});
