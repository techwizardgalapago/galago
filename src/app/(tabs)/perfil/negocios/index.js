// src/app/(tabs)/perfil/negocios/index.js
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  ActivityIndicator,
  Platform,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { router } from 'expo-router';

import AuthBackground from '../../../../components/auth/AuthBackground';
import AuthCard from '../../../../components/auth/AuthCard';
import AuthButton from '../../../../components/auth/AuthButton';
import PlaceCard from '../../../../components/profile/PlaceCard';
import ProfileEventCard from '../../../../components/profile/ProfileEventCard';
import { useNetworkStatus } from '../../../../hooks/useNetwork';
import {
  fetchVenues,
  fetchUserVenuesRemote,
  fetchUserVenuesByUserId,
} from '../../../../store/slices/venueSlice';
import { fetchEventsRemote } from '../../../../store/slices/eventsSlice';
import { useTabBarInset } from "../../../../hooks/useTabBarInset";
import { isCurator } from '../../../../features/users/roles';
import { ratingDeVenue, conteoDeVenue } from '../../../../features/venues/rating';
import { esEventoMio } from '../../../../utils/lugarEvento';

const isWeb = Platform.OS === 'web';

const formatEventTime = (isoString) => {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return isoString;
  const days = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];
  const months = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]} · ${hh}:${mm}`;
};

const blurActive = () => {
  if (!isWeb) return;
  const el = typeof document !== 'undefined' ? document.activeElement : null;
  if (el && typeof el.blur === 'function') el.blur();
};

const Header = ({ titulo }) => (
  <View style={{ alignItems: 'center', flexDirection: 'row', paddingHorizontal: 30 }}>
    <Text style={{ fontSize: 20, fontWeight: '500', color: '#1B2222', flex: 1 }}>
      {titulo}
    </Text>
    <Pressable
      onPress={() => router.push('/(tabs)/perfil')}
      style={{
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#F2F2F2',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize: 18, color: '#111' }}>×</Text>
    </Pressable>
  </View>
);

const getVenueImageUrl = (venue) => {
  let firstImage = null;
  try {
    if (Array.isArray(venue?.venueImage)) {
      firstImage = venue.venueImage[0] || null;
    } else if (typeof venue?.venueImage === 'string' && venue.venueImage.trim()) {
      const parsed = JSON.parse(venue.venueImage);
      if (Array.isArray(parsed)) firstImage = parsed[0] || null;
    }
  } catch {
    return null;
  }

  return firstImage?.thumbnails?.large?.url || firstImage?.url || null;
};

export default function MisNegociosScreen() {
  const tabBarInset = useTabBarInset();
  const dispatch = useDispatch();
  const authUser = useSelector((s) => s.auth?.user);
  const userVenueIds = authUser?.userVenues || [];
  // Solo los curators registran negocios; a un explorer no se le ofrece.
  const puedeRegistrarNegocio = isCurator(authUser);
  const { list: venues, status } = useSelector((s) => s.venues);
  const isOnline = useNetworkStatus();
  const userID = authUser?.userID;
  const lastRemoteKeyRef = useRef('');
  const [refreshing, setRefreshing] = useState(false);
  const topGap = 108;

  useEffect(() => {
    const idsKey = userVenueIds.join('|');
    if (!isOnline) return;

    if (userVenueIds.length && idsKey !== lastRemoteKeyRef.current) {
      lastRemoteKeyRef.current = idsKey;
      dispatch(fetchUserVenuesRemote(userVenueIds));
      return;
    }

    if (!userVenueIds.length && userID && idsKey !== lastRemoteKeyRef.current) {
      lastRemoteKeyRef.current = userID;
      dispatch(fetchUserVenuesByUserId(userID));
    }
  }, [dispatch, userVenueIds, isOnline, userID]);

  useEffect(() => {
    if (isWeb) return;
    if (isOnline && userVenueIds.length) return;
    if (status === 'idle') {
      dispatch(fetchVenues());
    }
  }, [dispatch, status, isOnline, userVenueIds.length]);

  useFocusEffect(
    useCallback(() => {
      if (!isOnline || !userID) return;
      dispatch(fetchUserVenuesByUserId(userID));
    }, [dispatch, isOnline, userID])
  );

  const onRefresh = useCallback(async () => {
    if (!isOnline) return;
    setRefreshing(true);
    try {
      if (userVenueIds.length) {
        await dispatch(fetchUserVenuesRemote(userVenueIds));
      } else if (userID) {
        await dispatch(fetchUserVenuesByUserId(userID));
      } else {
        await dispatch(fetchVenues());
      }
    } finally {
      setRefreshing(false);
    }
  }, [dispatch, isOnline, userVenueIds, userID]);


  // Robust filter: userID can be array or string
  const myVenues = useMemo(() => {
    const uid = authUser?.userID;
    if (!uid) return [];
    return (venues || []).filter((v) => {
      const val = v?.userID;
      if (Array.isArray(val)) return val.includes(uid);
      return val === uid;
    });
  }, [venues, authUser?.userID]);

  const allEvents = useSelector((s) => s.events?.list || []);
  const eventsStatus = useSelector((s) => s.events?.status);

  useEffect(() => {
    if (eventsStatus === 'idle') dispatch(fetchEventsRemote());
  }, [dispatch, eventsStatus]);

  const myVenueIds = useMemo(() => myVenues.map((v) => v.venueID), [myVenues]);

  const myEvents = useMemo(
    () =>
      // Los que organizo yo, sin negocio, y los de mis negocios, sean en el
      // local o en otro lugar.
      allEvents.filter((ev) => esEventoMio(ev, { userID, venueIDs: myVenueIds })),
    [allEvents, myVenueIds, userID]
  );

  const isLoading = status === 'loading';
  // Quien no gestiona negocios entra aqui a ver sus eventos: no se le habla
  // de negocios que no puede tener.
  const sinNegocios = !isLoading && myVenues.length === 0;

  return (
    <AuthBackground>
      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        contentContainerStyle={{
          paddingTop: topGap,
                   flexGrow: 1,
          justifyContent: 'flex-end',
        }}
      >
        <AuthCard
          style={{
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            borderBottomLeftRadius: 0,
            borderBottomRightRadius: 0,
            paddingTop: 30,
            paddingBottom: 24 + tabBarInset,
          }}
        >
          <View style={{ gap: 50, paddingBottom: 24 }}>
            <Header titulo={puedeRegistrarNegocio ? 'Gestiona Tus Negocios' : 'Mis Eventos'} />

            {isLoading && (
              <View style={{ paddingHorizontal: 30 }}>
                <ActivityIndicator />
              </View>
            )}

            <View style={{ gap: 28 }}>
              {sinNegocios && puedeRegistrarNegocio ? (
                <View style={{ paddingHorizontal: 30 }}>
                  <Text style={{ opacity: 0.6 }}>
                    Aún no tienes negocios registrados.
                  </Text>
                </View>
              ) : null}
              {myVenues.length ? (
                <View style={{ gap: 18 }}>
                  {myVenues.map((item) => (
                    <Pressable
                      key={item.venueID}
                      onPress={() => {
                        blurActive();
                        router.push(`/(tabs)/perfil/negocios/${item.venueID}`);
                      }}
                    >
                      {/*
                        La categoria y el precio venian escritos a mano del
                        maquetado: 'Ecuatoriana' y '$$$$'. No salian de ningun
                        dato, asi que a cada dueno le decian que su negocio
                        recien creado era de comida ecuatoriana y del precio
                        mas alto. Ahora se leen de sus campos, que hoy no
                        existen en Airtable: la etiqueta no se pinta, y el dia
                        que existan aparece sola.

                        La calificacion es aparte: sale provisional igual para
                        todos hasta que exista el sistema de valoraciones. Va
                        por 'ratingDeVenue', que es el unico sitio donde se
                        decide eso.
                      */}
                      <PlaceCard
                        imageUri={getVenueImageUrl(item)}
                        title={item.venueName || 'Sin nombre'}
                        location={item.venueLocation || ''}
                        rating={ratingDeVenue(item)}
                  ratingCount={conteoDeVenue(item)}
                        category={item.venueCategory || ''}
                        priceLevel={item.venuePrice ?? null}
                      />
                    </Pressable>
                  ))}
                </View>
              ) : null}
                <View style={{ paddingHorizontal: 30 }}>
                  <Text style={{ fontSize: 20, fontWeight: '500', color: '#1B2222' }}>
                    Eventos Organizados Por Ti
                  </Text>
                </View>
                {myEvents.length === 0 ? (
                  <View style={{ paddingHorizontal: 30 }}>
                    <Text style={{ fontSize: 14, color: 'rgba(31,34,29,0.4)' }}>
                      Aún no tienes eventos registrados.
                    </Text>
                  </View>
                ) : (
                  myEvents.map((ev) => (
                    <Pressable
                      key={ev.eventID}
                      onPress={() =>
                        router.push(`/(tabs)/perfil/negocios/eventos/${ev.eventID}`)
                      }
                    >
                      <ProfileEventCard
                        time={formatEventTime(ev.startTime)}
                        title={ev.eventName || ''}
                        location={ev.eventVenueName || ev.direccionVenues || ''}
                      />
                    </Pressable>
                  ))
                )}
            </View>

            <View
              style={{
                flexDirection: 'row',
                gap: 10,
                paddingHorizontal: 30,
                justifyContent: 'center',
              }}
            >
              <AuthButton
                label="Nuevo evento"
                onPress={() => router.push('/(tabs)/perfil/negocios/eventos/crear')}
                style={{ flex: 1, backgroundColor: '#F26719' }}
                textStyle={{ color: 'white' }}
              />
              {puedeRegistrarNegocio ? (
                <AuthButton
                  label="Registrar negocio"
                  onPress={() => router.push('/(tabs)/perfil/negocios/crear')}
                  style={{ flex: 1, backgroundColor: '#EDEDEC' }}
                  textStyle={{ color: '#1B2222' }}
                />
              ) : null}
            </View>
          </View>
        </AuthCard>
      </ScrollView>
    </AuthBackground>
  );
}
