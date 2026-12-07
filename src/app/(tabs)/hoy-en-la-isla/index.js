import { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  Animated,
  Platform,
  Image,
  TextInput,
  KeyboardAvoidingView,
  Modal,
} from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";

import { useMedia } from "../../../hooks/useMedia";
import { useEvents } from "../../../hooks/useEvents";
import CachedImage from "../../../components/CachedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { parseAttachmentImages } from "../../../features/attachments/images";
import { useTabBarInset } from "../../../hooks/useTabBarInset";
import {
  categoriasPopulares,
  nombreDeTag,
  hrefDeCategoria,
  parseTags,
} from "../../../features/events/categorias";

const TABS = [
  { key: "hoy", label: "Hoy en la isla" },
  { key: "agenda", label: "Agenda" },
  { key: "regeneracion", label: "Regeneración" },
];

const FEATURED_EVENTS_FALLBACK = [
  {
    title: "Festival De Arte En La Playa",
    location: "La Nube, Isla Santa Cruz",
    date: "14",
    month: "OCT",
    image: null,
  },
  {
    title: "Rolls, Sake y Caña",
    location: "Noe Sushi Bar, Isla Isabela",
    date: "14",
    month: "OCT",
    image: null,
  },
];

const CATEGORY_CHIPS_FALLBACK = [
  { label: "Gastronomía", color: "#ED8924" },
  { label: "Arte & Cultura", color: "#EA78BF" },
  { label: "Vida Nocturna", color: "#904CCC" },
  { label: "Actividades", color: "#009CAD" },
];

const DAY_LETTERS = ["D", "L", "M", "M", "J", "V", "S"];

const makeDayItem = (date) => ({
  key: `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`,
  day: DAY_LETTERS[date.getDay()],
  number: `${date.getDate()}`,
  month: date
    .toLocaleString("es-ES", { month: "short" })
    .replace(".", "")
    .toUpperCase(),
});

const TAB_STYLES = {
  hoy: {
    accent: "#ED8924",
    gradient: ["#0083A9", "#008EAD", "#2EB0A4"],
  },
  agenda: {
    accent: "#F26719",
    gradient: ["#1E7BB6", "#1A9BB3", "#53BEA8"],
  },
  regeneracion: {
    accent: "#6B8F1F",
    gradient: ["#5C8915", "#87AA18"],
  },
};

const normalizeToken = (value) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

// La portada es la primera foto. Se usa el parser compartido para que el
// origen de la URL sea el mismo que en la galeria.
const getImageUrl = (value) => parseAttachmentImages(value)[0]?.url || "";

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

const formatLocation = (event) => {
  const venue = event.eventVenueName || "";
  const island = event.eventIslandLocation || "";
  if (venue && island) return `${venue}, ${island}`;
  return venue || island || "";
};

const formatTimeRange = (event) => {
  const start = formatTimeValue(event.startTime);
  const end = formatTimeValue(event.endTime);
  if (start && end) return `${start} - ${end}`;
  return start || end || "";
};

export default function HoyEnLaIslaScreen() {
  const tabBarInset = useTabBarInset();
  // La cabecera va bajo la barra de estado y la Dynamic Island: sin esto
  // el titulo queda cortado. El minimo conserva el espaciado que ya tenia
  // en pantallas sin muesca.
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 34);
  const { isMobile } = useMedia();
  // La pestaña viaja en la URL para poder volver a ella desde el detalle de un
  // evento. Sin esto, regresar siempre caia en "hoy" aunque hubieras entrado
  // desde Agenda.
  const params = useLocalSearchParams();
  const [activeTab, setActiveTab] = useState(() =>
    TABS.some((t) => t.key === params.tab) ? params.tab : "hoy"
  );
  const [activeDay, setActiveDay] = useState(null);
  const tabTranslateX = useRef(new Animated.Value(0)).current;
  const tabLayouts = useRef({});
  const [tabContainerWidth, setTabContainerWidth] = useState(0);
  const [tabLayoutsReady, setTabLayoutsReady] = useState(false);
  const dayScrollRef = useRef(null);
  const dayLayouts = useRef({});
  const [dayScrollWidth, setDayScrollWidth] = useState(0);
  const [activeFeaturedIndex, setActiveFeaturedIndex] = useState(0);
  const [searchActive, setSearchActive] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef(null);
  const [filterVisible, setFilterVisible] = useState(false);
  const [pendingIsland, setPendingIsland] = useState("Todo");
  const [pendingTags, setPendingTags] = useState([]);
  const [activeIsland, setActiveIsland] = useState("Todo");
  const [activeTags, setActiveTags] = useState([]);
  const { events: allEvents } = useEvents();

  const ISLANDS = ["Todo", "San Cristóbal", "Isabela", "Santa Cruz"];

  const allTags = useMemo(() => {
    const seen = new Set();
    allEvents.forEach((event) => {
      parseTags(event.eventTags).forEach((t) => {
        const clean = t.trim();
        if (clean) seen.add(clean);
      });
    });
    return Array.from(seen);
  }, [allEvents]);

  // Hoy en la isla no ofrece filtros: no se muestra el boton y tampoco se
  // aplican. Si se ocultara solo el boton, un filtro puesto en Agenda seguiria
  // recortando esta pestana sin forma de verlo ni quitarlo.
  const mostrarFiltros = activeTab !== "hoy";

  const filteredBase = useMemo(() => {
    let base =
      activeTab === "regeneracion"
        ? allEvents.filter((event) =>
            parseTags(event.eventTags).some((tag) =>
              normalizeToken(tag).includes("regeneracion")
            )
          )
        : allEvents;

    if (mostrarFiltros && activeIsland !== "Todo") {
      base = base.filter((event) =>
        normalizeToken(String(event.eventIslandLocation ?? "")).includes(
          normalizeToken(activeIsland)
        )
      );
    }

    if (mostrarFiltros && activeTags.length > 0 && activeTab !== 'regeneracion') {
      base = base.filter((event) => {
        const tags = parseTags(event.eventTags).map((t) => normalizeToken(t));
        return activeTags.some((at) => tags.includes(normalizeToken(at)));
      });
    }

    return base;
  }, [allEvents, activeTab, activeIsland, activeTags, mostrarFiltros]);

  const searchResults = useMemo(() => {
    const q = normalizeToken(searchQuery.trim().toLowerCase());
    if (!q) return filteredBase;
    return filteredBase.filter((event) => {
      const name = normalizeToken(String(event.eventName ?? "").toLowerCase());
      const venue = normalizeToken(String(event.eventVenueName ?? "").toLowerCase());
      const location = normalizeToken(String(event.eventIslandLocation ?? "").toLowerCase());
      // Se busca por el tag guardado y por su nombre traducido: quien busca
      // 'cine' tiene que encontrar los eventos con 'Movies'.
      const tags = parseTags(event.eventTags).flatMap((t) => [
        normalizeToken(String(t).toLowerCase()),
        normalizeToken(nombreDeTag(t).toLowerCase()),
      ]);
      return (
        name.includes(q) ||
        venue.includes(q) ||
        location.includes(q) ||
        tags.some((t) => t.includes(q))
      );
    });
  }, [filteredBase, searchQuery]);

  const tabStyle = TAB_STYLES[activeTab] || TAB_STYLES.agenda;
  const inactiveColor =
    activeTab === "regeneracion"
      ? "rgba(107, 143, 31, 0.5)"
      : "rgba(242, 103, 25, 0.5)";
  const tagBackground =
    activeTab === "regeneracion"
      ? "rgba(107, 143, 31, 0.12)"
      : "rgba(242, 103, 25, 0.1)";
  const isHoyTab = activeTab === "hoy";

  const events = useMemo(() => {
    if (activeTab === "hoy") return filteredBase;

    return filteredBase.filter((event) => {
      if (!event.startTime) return true;
      const date = new Date(event.startTime);
      if (Number.isNaN(date.getTime())) return true;
      return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}` === activeDay;
    });
  }, [activeDay, activeTab, filteredBase]);

  useEffect(() => {
    if (!allEvents.length) {
      console.log("HoyEnLaIslaScreen - no events in redux");
      return;
    }
    const sample = allEvents[0];
    const startDay = sample?.startTime
      ? new Date(sample.startTime).getDate()
      : null;
    console.log("HoyEnLaIslaScreen - events summary", {
      total: allEvents.length,
      activeTab,
      activeDay,
      sampleStartDay: startDay,
      filteredCount: events.length,
    });
  }, [activeDay, activeTab, allEvents, events.length]);

  useEffect(() => {
    if (activeTab === 'regeneracion') {
      setActiveTags([]);
      setPendingTags([]);
    }
  }, [activeTab]);

  const featuredEvents = useMemo(() => {
    if (!allEvents.length) return FEATURED_EVENTS_FALLBACK;

    const now = Date.now();
    const toMs = (value) => {
      if (!value) return 0;
      const t = new Date(value).getTime();
      return Number.isFinite(t) ? t : 0;
    };

    const active = allEvents.filter((event) => !event.deleted);
    const upcoming = active
      .filter((e) => toMs(e.startTime) >= now)
      .sort((a, b) => toMs(a.startTime) - toMs(b.startTime));
    const past = active
      .filter((e) => toMs(e.startTime) < now)
      .sort((a, b) => toMs(b.startTime) - toMs(a.startTime));

    return [...upcoming, ...past]
      .slice(0, 2)
      .map((event) => ({
        // Sin el id la tarjeta no sabia a que evento llevar y no abria nada.
        eventID: event.eventID,
        title: event.eventName || "Evento destacado",
        location: formatLocation(event),
        date: (() => {
          const date = new Date(event.startTime || Date.now());
          return Number.isNaN(date.getTime()) ? "" : `${date.getDate()}`.padStart(2, "0");
        })(),
        month: (() => {
          const date = new Date(event.startTime || Date.now());
          if (Number.isNaN(date.getTime())) return "";
          return date
            .toLocaleString("es-ES", { month: "short" })
            .replace(".", "")
            .toUpperCase();
        })(),
        image: getImageUrl(event.eventImage),
      }));
  }, [allEvents]);

  const categories = useMemo(() => {
    // Las de respaldo son solo decorado mientras no han llegado los eventos:
    // no llevan a ningun sitio porque no hay nada que listar todavia.
    const populares = categoriasPopulares(allEvents, 4);
    return populares.length ? populares : CATEGORY_CHIPS_FALLBACK;
  }, [allEvents]);

  const dayItems = useMemo(() => {
    const toMs = (value) => {
      if (!value) return 0;
      const t = new Date(value).getTime();
      return Number.isFinite(t) ? t : 0;
    };

    // Collect unique calendar days that have events
    const seen = new Set();
    const eventDates = [];
    allEvents.forEach((event) => {
      const ms = toMs(event.startTime);
      if (!ms) return;
      const d = new Date(ms);
      const id = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      if (!seen.has(id)) {
        seen.add(id);
        eventDates.push(new Date(d.getFullYear(), d.getMonth(), d.getDate()));
      }
    });
    eventDates.sort((a, b) => a - b);

    // Always include today so the user lands on the current date
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayId = `${today.getFullYear()}-${today.getMonth()}-${today.getDate()}`;
    if (!seen.has(todayId)) {
      seen.add(todayId);
      eventDates.push(new Date(today));
      eventDates.sort((a, b) => a - b);
    }

    // Pad to at least 7 days: fill forward from the last date
    let cursor = new Date(eventDates[eventDates.length - 1].getTime() + 86400000);
    while (eventDates.length < 7) {
      const id = `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;
      if (!seen.has(id)) {
        seen.add(id);
        eventDates.push(new Date(cursor));
      }
      cursor = new Date(cursor.getTime() + 86400000);
    }

    return eventDates.map(makeDayItem);
  }, [allEvents]);

  useEffect(() => {
    if (!dayItems.length) return;
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${today.getMonth()}-${today.getDate()}`;
    const match = dayItems.find((d) => d.key === todayKey);
    setActiveDay((prev) => {
      // Keep current selection if it still exists in the new list
      if (prev && dayItems.some((d) => d.key === prev)) return prev;
      return match ? match.key : dayItems[0].key;
    });
  }, [dayItems]);

  useEffect(() => {
    if (!activeDay || !dayScrollWidth) return;
    const layout = dayLayouts.current[activeDay];
    if (!layout) return;
    const x = layout.x - dayScrollWidth / 2 + layout.width / 2;
    dayScrollRef.current?.scrollTo({ x: Math.max(0, x), animated: true });
  }, [activeDay, dayScrollWidth]);

  useEffect(() => {
    if (!isMobile || !tabLayoutsReady) return;
    const layout = tabLayouts.current[activeTab];
    if (!layout || !tabContainerWidth) return;
    const centerOffset = tabContainerWidth / 2 - layout.x - layout.width / 2;
    Animated.spring(tabTranslateX, {
      toValue: centerOffset,
      useNativeDriver: true,
      bounciness: 0,
    }).start();
  }, [activeTab, isMobile, tabContainerWidth, tabLayoutsReady]);

  const contentWidth = isMobile ? styles.fullWidth : styles.maxWidth;
  const hPad = isMobile ? 16 : 30;
  const CardWrapper = Platform.OS === "ios" ? KeyboardAvoidingView : View;

  return (
    <LinearGradient colors={tabStyle.gradient} style={styles.background}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={[styles.container, contentWidth, { paddingTop: topInset }]}>
        <View style={[styles.topSection, { paddingHorizontal: hPad }]}>
          <Image
            source={require("../../../../assets/logo-galago-blanco.png")}
            style={styles.logo}
            resizeMode="contain"
            accessibilityRole="image"
            accessibilityLabel="GalaGO"
          />
          {isMobile ? (
            <View
              style={[styles.tabsScrollView, { marginHorizontal: -hPad }]}
              onLayout={(e) => setTabContainerWidth(e.nativeEvent.layout.width)}
            >
              <Animated.View
                style={[
                  styles.tabsRow,
                  isMobile && { gap: 14 },
                  { transform: [{ translateX: tabTranslateX }] },
                ]}
              >
                {TABS.map((tab) => {
                  const isActive = tab.key === activeTab;
                  return (
                    <Pressable
                      key={tab.key}
                      onPress={() => setActiveTab(tab.key)}
                      onLayout={(e) => {
                        tabLayouts.current[tab.key] = e.nativeEvent.layout;
                        if (Object.keys(tabLayouts.current).length === TABS.length) {
                          setTabLayoutsReady(true);
                        }
                      }}
                    >
                      <Text
                        style={[
                          styles.tabText,
                          isActive ? styles.tabTextActive : styles.tabTextInactive,
                          isMobile && { fontSize: 20 },
                        ]}
                      >
                        {tab.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </Animated.View>
            </View>
          ) : (
            <View style={styles.tabsRow}>
              {TABS.map((tab) => {
                const isActive = tab.key === activeTab;
                return (
                  <Pressable
                    key={tab.key}
                    onPress={() => setActiveTab(tab.key)}
                  >
                    <Text
                      style={[
                        styles.tabText,
                        isActive ? styles.tabTextActive : styles.tabTextInactive,
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          <View style={styles.searchRow}>
            <View style={styles.searchButton}>
              <Ionicons name="search" size={18} color="#99A0A0" />
              {searchActive ? (
                <TextInput
                  ref={searchInputRef}
                  style={styles.searchInput}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Buscar"
                  placeholderTextColor="#99A0A0"
                  autoFocus
                  returnKeyType="search"
                />
              ) : (
                <Pressable
                  style={styles.searchTouchable}
                  onPress={() => setSearchActive(true)}
                >
                  <Text style={styles.searchText}>Buscar</Text>
                </Pressable>
              )}
              {searchActive && (
                <Pressable
                  style={styles.exitButton}
                  onPress={() => {
                    setSearchActive(false);
                    setSearchQuery("");
                  }}
                >
                  <Ionicons name="close" size={14} color="#99A0A0" />
                </Pressable>
              )}
            </View>
            {mostrarFiltros && (
              <Pressable
                style={[
                  styles.filterButton,
                  (activeIsland !== "Todo" || (activeTab !== 'regeneracion' && activeTags.length > 0)) && styles.filterButtonActive,
                ]}
                onPress={() => {
                  setPendingIsland(activeIsland);
                  setPendingTags(activeTags);
                  setFilterVisible(true);
                }}
              >
                <Ionicons
                  name="options-outline"
                  size={18}
                  color={(activeIsland !== "Todo" || (activeTab !== 'regeneracion' && activeTags.length > 0)) ? "#FDFDFC" : "#99A0A0"}
                />
              </Pressable>
            )}
          </View>
        </View>
        <CardWrapper
          style={styles.card}
          {...(Platform.OS === "ios" ? { behavior: "padding" } : {})}
        >
          {searchActive ? (
            <ScrollView
              contentContainerStyle={[styles.searchResultsContent, { paddingBottom: tabBarInset }]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.sectionTitle}>Resultados</Text>
              {searchResults.length === 0 ? (
                <Text style={styles.noResults}>Sin resultados</Text>
              ) : (
                searchResults.map((event, index) => (
                  <Pressable key={`${event.eventID}-${index}`} style={styles.eventRow} onPress={() => router.push(`/(tabs)/hoy-en-la-isla/${event.eventID}?tab=${activeTab}`)}>
                    <View style={[styles.eventBar, { backgroundColor: tabStyle.accent }]} />
                    <View style={styles.eventInfo}>
                      <Text style={[styles.eventTime, { color: tabStyle.accent }]}>
                        {formatTimeRange(event)}
                      </Text>
                      <Text style={styles.eventTitle}>{event.eventName}</Text>
                      <Text style={styles.eventLocation}>{formatLocation(event)}</Text>
                      <View style={styles.tagRow}>
                        {parseTags(event.eventTags).map((tag) => (
                          <View
                            key={tag}
                            style={[styles.tagPill, { backgroundColor: tagBackground }]}
                          >
                            <Text style={[styles.tagText, { color: tabStyle.accent }]}>
                              {nombreDeTag(tag)}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  </Pressable>
                ))
              )}
            </ScrollView>
          ) : isHoyTab ? (
            <ScrollView
              contentContainerStyle={[styles.hoyContent, { paddingBottom: tabBarInset }]}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>
                  Categorías de eventos populares
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.categoryRow}
                >
                  {categories.map((chip) => (
                    <Pressable
                      key={chip.label}
                      style={[styles.categoryChip, { backgroundColor: chip.color }]}
                      onPress={() =>
                        router.push(hrefDeCategoria(chip.label))
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`Ver todos los eventos de ${nombreDeTag(chip.label)}`}
                    >
                      <Text style={styles.categoryText}>{nombreDeTag(chip.label)}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Eventos Destacados</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.featuredRow}
                  scrollEventThrottle={16}
                  onScroll={(e) => {
                    const cardStepWidth = 290 + 12;
                    const index = Math.round(e.nativeEvent.contentOffset.x / cardStepWidth);
                    setActiveFeaturedIndex(Math.max(0, Math.min(index, featuredEvents.length - 1)));
                  }}
                >
                  {featuredEvents.map((event) => (
                    // Las de respaldo (sin eventID) son decorado mientras
                    // llegan los eventos y no llevan a ningun sitio.
                    <Pressable
                      key={event.eventID || event.title}
                      style={styles.featuredCard}
                      disabled={!event.eventID}
                      accessibilityRole={event.eventID ? "button" : undefined}
                      accessibilityLabel={event.eventID ? `Ver evento ${event.title}` : undefined}
                      onPress={() =>
                        router.push(`/(tabs)/hoy-en-la-isla/${event.eventID}?tab=${activeTab}`)
                      }
                    >
                      {event.image ? (
                        <CachedImage
                          source={{ uri: event.image }}
                          style={styles.featuredImage}
                        />
                      ) : (
                        <View style={styles.featuredImageFallback} />
                      )}
                      <View style={styles.featuredDate}>
                        <Text style={styles.featuredDateDay}>{event.date}</Text>
                        <Text style={styles.featuredDateMonth}>{event.month}</Text>
                      </View>
                      <LinearGradient
                        colors={[
                          "rgba(27,34,34,0)",
                          "rgba(27,34,34,0.8)",
                        ]}
                        style={styles.featuredOverlay}
                      >
                        <Text style={styles.featuredLocation}>
                          {event.location}
                        </Text>
                        <Text style={styles.featuredTitle}>{event.title}</Text>
                      </LinearGradient>
                    </Pressable>
                  ))}
                </ScrollView>
                <View style={styles.carouselRow}>
                  {featuredEvents.map((_, index) => (
                    <View
                      key={index}
                      style={[
                        styles.carouselDot,
                        index === activeFeaturedIndex && styles.carouselDotActive,
                      ]}
                    />
                  ))}
                </View>
              </View>
            </ScrollView>
          ) : (
            <>
              <ScrollView
                ref={dayScrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.dayPickerScroll}
                contentContainerStyle={styles.dayRow}
                onLayout={(e) => setDayScrollWidth(e.nativeEvent.layout.width)}
              >
                {dayItems.map((day) => {
                  const isActive = day.key === activeDay;
                  return (
                    <Pressable
                      key={day.key}
                      style={styles.dayItem}
                      onPress={() => setActiveDay(day.key)}
                      onLayout={(e) => {
                        dayLayouts.current[day.key] = e.nativeEvent.layout;
                      }}
                    >
                      <Text
                        style={[
                          styles.dayLabel,
                          { color: isActive ? tabStyle.accent : inactiveColor },
                        ]}
                      >
                        {day.day}
                      </Text>
                      <Text
                        style={[
                          styles.dayNumber,
                          { color: isActive ? tabStyle.accent : inactiveColor },
                        ]}
                      >
                        {day.number}
                      </Text>
                      <Text
                        style={[
                          styles.dayMonth,
                          { color: isActive ? tabStyle.accent : inactiveColor },
                        ]}
                      >
                        {day.month}
                      </Text>
                      {isActive ? (
                        <View
                          style={[
                            styles.dayDot,
                            { backgroundColor: tabStyle.accent },
                          ]}
                        />
                      ) : null}
                    </Pressable>
                  );
                })}
              </ScrollView>
              <ScrollView
                style={styles.eventsScroll}
                contentContainerStyle={[styles.eventsContent, { paddingBottom: tabBarInset }]}
                showsVerticalScrollIndicator={false}
              >
                {events.map((event, index) => (
                  <Pressable key={`${event.eventID ?? event.title}-${index}`} style={styles.eventRow} onPress={() => router.push(`/(tabs)/hoy-en-la-isla/${event.eventID}?tab=${activeTab}`)}>
                    <View
                      style={[
                        styles.eventBar,
                        { backgroundColor: tabStyle.accent },
                      ]}
                    />
                    <View style={styles.eventInfo}>
                      <Text
                        style={[
                          styles.eventTime,
                          { color: tabStyle.accent },
                        ]}
                      >
                        {formatTimeRange(event)}
                      </Text>
                      <Text style={styles.eventTitle}>{event.eventName}</Text>
                      <Text style={styles.eventLocation}>
                        {formatLocation(event)}
                      </Text>
                      <View style={styles.tagRow}>
                        {parseTags(event.eventTags).map((tag) => (
                          <View
                            key={tag}
                            style={[
                              styles.tagPill,
                              { backgroundColor: tagBackground },
                            ]}
                          >
                            <Text
                              style={[
                                styles.tagText,
                                { color: tabStyle.accent },
                              ]}
                            >
                              {nombreDeTag(tag)}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          )}
        </CardWrapper>
      </View>

      <Modal
        visible={filterVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterVisible(false)}
      >
        <Pressable style={styles.filterBackdrop} onPress={() => setFilterVisible(false)} />
        <View style={styles.filterSheet}>
          <Text style={styles.filterTitle}>Filtros</Text>

          <Text style={styles.filterSectionLabel}>Isla</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.islandRow}
          >
            {ISLANDS.map((island) => {
              const selected =
                normalizeToken(pendingIsland) === normalizeToken(island);
              return (
                <Pressable
                  key={island}
                  style={[styles.islandChip, selected && styles.islandChipSelected]}
                  onPress={() => setPendingIsland(island)}
                >
                  <Text style={[styles.islandChipText, selected && styles.islandChipTextSelected]}>
                    {island}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {activeTab !== 'regeneracion' && (
            <>
              <Text style={styles.filterSectionLabel}>Tags</Text>
              <View style={styles.tagsWrap}>
                {allTags.map((tag) => {
                  const selected = pendingTags.includes(tag);
                  return (
                    <Pressable
                      key={tag}
                      style={[styles.filterTagChip, selected && { backgroundColor: tabStyle.accent }]}
                      onPress={() =>
                        setPendingTags((prev) =>
                          prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
                        )
                      }
                    >
                      <Text style={[styles.filterTagText, selected && styles.filterTagTextSelected]}>
                        {nombreDeTag(tag)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}

          <View style={styles.filterActions}>
            <Pressable
              style={styles.applyButton}
              onPress={() => {
                setActiveIsland(pendingIsland);
                setActiveTags(pendingTags);
                setFilterVisible(false);
              }}
            >
              <Text style={styles.applyButtonText}>Aplicar filtros</Text>
            </Pressable>
            <Pressable
              style={styles.resetButton}
              onPress={() => {
                setPendingIsland("Todo");
                setPendingTags([]);
                setActiveIsland("Todo");
                setActiveTags([]);
                setFilterVisible(false);
              }}
            >
              <Text style={styles.resetButtonText}>Borrar filtros</Text>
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
  },
  container: {
    flex: 1,
    paddingHorizontal: 0,
    paddingBottom: Platform.OS === "web" ? 0 : 0,
  },
  fullWidth: {
    width: "100%",
  },
  maxWidth: {
    width: "100%",
    maxWidth: 720,
    ...(Platform.OS === "web"
      ? { marginLeft: "auto", marginRight: "auto" }
      : { alignSelf: "center" }),
  },
  topSection: {
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 30,
  },
  logo: {
    // El PNG es 600x138 (4.35:1). Se fija el alto y el ancho en proporcion
    // para que no dependa de la resolucion del archivo.
    width: 139,
    height: 32,
  },
  tabsScrollView: {
    marginHorizontal: -30,
    overflow: "hidden",
  },
  tabsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 26,
  },
  tabText: {
    fontSize: 28,
    fontWeight: "700",
    textTransform: "uppercase",
    lineHeight: 34,
  },
  tabTextActive: {
    color: "#FDFDFC",
  },
  tabTextInactive: {
    color: "rgba(253, 253, 252, 0.45)",
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    width: "100%",
    marginTop: 2,
  },
  searchButton: {
    flex: 1,
    height: 45,
    borderRadius: 30,
    backgroundColor: "#FDFDFC",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    gap: 8,
  },
  searchText: {
    fontSize: 18,
    color: "#99A0A0",
  },
  filterButton: {
    width: 45,
    height: 45,
    borderRadius: 22.5,
    backgroundColor: "#FDFDFC",
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    flex: 1,
    backgroundColor: "#FDFDFC",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    marginTop: 18,
    paddingTop: 12,
  },
  hoyContent: {
    paddingTop: 10,
    paddingBottom: 24,
    gap: 28,
  },
  section: {
    gap: 14,
  },
  sectionTitle: {
    fontSize: 18,
    color: "#1B2222",
    lineHeight: 30,
    paddingHorizontal: 30,
  },
  categoryRow: {
    paddingHorizontal: 30,
    gap: 8,
    justifyContent: "center",
    minWidth: "100%",
  },
  categoryChip: {
    borderRadius: 30,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  categoryText: {
    color: "#FDFDFC",
    fontSize: 12,
    fontWeight: "600",
  },
  featuredRow: {
    paddingHorizontal: 30,
    gap: 12,
    justifyContent: "center",
    minWidth: "100%",
  },
  featuredCard: {
    width: 290,
    height: 230,
    borderRadius: 20,
    overflow: "hidden",
  },
  featuredImage: {
    width: "100%",
    height: "100%",
  },
  featuredImageFallback: {
    width: "100%",
    height: "100%",
    backgroundColor: "#DDE1E1",
  },
  featuredDate: {
    position: "absolute",
    top: 12,
    right: 12,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 8,
    alignItems: "center",
    backgroundColor: "rgba(27,34,34,0.35)",
  },
  featuredDateDay: {
    fontSize: 18,
    fontWeight: "600",
    color: "#FDFDFC",
  },
  featuredDateMonth: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FDFDFC",
  },
  featuredOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingBottom: 14,
    paddingTop: 12,
    gap: 6,
  },
  featuredLocation: {
    fontSize: 13,
    color: "#FDFDFC",
  },
  featuredTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#FDFDFC",
  },
  carouselRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  carouselDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#D0D3D3",
  },
  carouselDotActive: {
    backgroundColor: "#ED8924",
    width: 7,
    height: 7,
  },
  dayRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: 30,
    paddingTop: 12,
    paddingBottom: 6,
    gap: 18,
    justifyContent: "center",
    minWidth: "100%",
  },
  dayItem: {
    alignItems: "center",
    width: 36,
    gap: 2,
  },
  dayLabel: {
    fontSize: 14,
    fontWeight: "400",
  },
  dayNumber: {
    fontSize: 26,
    fontWeight: "700",
  },
  dayMonth: {
    fontSize: 14,
    fontWeight: "400",
  },
  dayDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 2,
  },
  dayPickerScroll: {
    flexGrow: 0,
  },
  eventsScroll: {
    flex: 1,
  },
  eventsContent: {
    paddingHorizontal: 30,
    paddingTop: 10,
    paddingBottom: 24,
    gap: 24,
  },
  eventRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
  },
  eventBar: {
    width: 5,
    height: 110,
    borderRadius: 30,
    marginTop: 4,
  },
  eventInfo: {
    flex: 1,
    gap: 6,
  },
  eventTime: {
    fontSize: 13,
    fontWeight: "600",
  },
  eventTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#3C3E3E",
  },
  eventLocation: {
    fontSize: 16,
    fontWeight: "300",
    color: "#99A0A0",
  },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 8,
  },
  tagPill: {
    paddingHorizontal: 12,
    height: 26,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  tagText: {
    fontSize: 12,
    fontWeight: "500",
  },
  searchTouchable: {
    flex: 1,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 18,
    color: "#3C3E3E",
    paddingVertical: 0,
  },
  exitButton: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#EDEDED",
    alignItems: "center",
    justifyContent: "center",
  },
  searchResultsContent: {
    paddingHorizontal: 30,
    paddingTop: 20,
    paddingBottom: 24,
    gap: 24,
  },
  noResults: {
    fontSize: 15,
    color: "#99A0A0",
    textAlign: "center",
    marginTop: 32,
  },
  filterButtonActive: {
    backgroundColor: "#F26719",
  },
  filterBackdrop: {
    // Cubre toda la ventana, no solo el hueco sobre la hoja: al limitar el
    // ancho de la hoja, las franjas laterales quedaban sin oscurecer.
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  filterSheet: {
    backgroundColor: "#FDFDFC",
    // Mismo ancho que la columna de contenido: el Modal ocupa toda la ventana,
    // asi que en web la hoja se estiraba de lado a lado.
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    marginTop: "auto",
    borderTopLeftRadius: 15,
    borderTopRightRadius: 15,
    paddingTop: 24,
    paddingBottom: 40,
    gap: 0,
  },
  filterTitle: {
    fontSize: 22,
    fontWeight: "600",
    color: "#000000",
    textAlign: "center",
    marginBottom: 16,
  },
  filterSectionLabel: {
    fontSize: 18,
    color: "#000000",
    paddingHorizontal: 30,
    paddingVertical: 10,
  },
  islandRow: {
    paddingHorizontal: 30,
    gap: 12,
    paddingBottom: 16,
  },
  islandChip: {
    paddingHorizontal: 18,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: "#EDEDEC",
  },
  islandChipSelected: {
    backgroundColor: "#EA78BF",
  },
  islandChipText: {
    fontSize: 14,
    fontWeight: "400",
    color: "#1B2222",
    lineHeight: 30,
  },
  islandChipTextSelected: {
    fontWeight: "500",
    color: "#FDFDFC",
  },
  tagsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 30,
    gap: 8,
    paddingBottom: 24,
  },
  filterTagChip: {
    paddingHorizontal: 14,
    paddingVertical: 2,
    borderRadius: 50,
    backgroundColor: "#EDEDED",
  },
  filterTagText: {
    fontSize: 14,
    color: "#1B2222",
    lineHeight: 30,
  },
  filterTagTextSelected: {
    color: "#FDFDFC",
  },
  filterActions: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 22,
    gap: 24,
  },
  applyButton: {
    flex: 1,
    backgroundColor: "#259D4E",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 15,
  },
  applyButtonText: {
    fontSize: 18,
    fontWeight: "500",
    color: "#FDFDFC",
  },
  resetButton: {
    flex: 1,
    backgroundColor: "#EDEDEC",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 15,
  },
  resetButtonText: {
    fontSize: 18,
    fontWeight: "400",
    color: "#1B2222",
  },
});
