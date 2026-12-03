// src/app/(tabs)/perfil/negocios/crear/index.js
import React, { useMemo, useState } from 'react';
import {
  Platform,
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  Switch,
  Image,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useSelector, useDispatch } from 'react-redux';
import { router } from 'expo-router';

import AuthBackground from '../../../../../components/auth/AuthBackground';
import AuthCard from '../../../../../components/auth/AuthCard';
import AuthButton from '../../../../../components/auth/AuthButton';
import AuthInput from '../../../../../components/auth/AuthInput';
import Select from '../../../../../components/Select';
import { useMedia } from '../../../../../hooks/useMedia';

import {
  createVenue,
  createVenueSchedules,
  uploadVenueImage,
  parseCreatedVenueId,
  getVenueById,
} from '../../../../../services/venuesService';

import { upsertVenuesFromAPIThunk } from '../../../../../store/slices/venueSlice';
import { getCoordsFromGoogleMapsLink } from '../../../../../utils/maps';
import { useTabBarInset } from "../../../../../hooks/useTabBarInset";
import PhotoGallery from '../../../../../components/PhotoGallery';
import { mensajeDeError } from '../../../../../services/errores';
import { reducirImagen } from '../../../../../services/imagenesWeb';
import ProgresoSubida from '../../../../../components/ProgresoSubida';

// ---------- Constantes ----------
const MAX_IMAGENES = 6;

const VENUE_CATEGORIES = [
  'Restaurante',
  'Café',
  'Hotel',
  'Hostal',
  'Club',
  'Bar',
  'Teatro',
  'Spa',
  'Museo',
  'Centro Turístico',
  'Casa Cultural',
  'Parque',
  'Tienda',
  'Souvenirs',
  'Otro',
];

// Deben coincidir EXACTAMENTE con las opciones del select en Airtable: el
// backend escribe sin typecast, asi que un valor que no este en la lista
// de la tabla se rechaza al guardar.
const VENUE_LOCATIONS = ['Isla San Cristóbal', 'Isla Isabela', 'Isla Santa Cruz'];

const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

const ALLOWED_TIMES = [
  '00:00','00:30','01:00','01:30','02:00','02:30','03:00','03:30',
  '04:00','04:30','05:00','05:30','06:00','06:30','07:00','07:30',
  '08:00','08:30','09:00','09:30','10:00','10:30','11:00','11:30',
  '12:00','12:30','13:00','13:30','14:00','14:30','15:00','15:30',
  '16:00','16:30','17:00','17:30','18:00','18:30','19:00','19:30',
  '20:00','20:30','21:00','21:30','22:00','22:30','23:00','23:30',
];

// ---------- Estilos base ----------
const buttonStyle = { backgroundColor: '#0a6', paddingVertical: 14, borderRadius: 12 };
const selectFullStyle = { maxWidth: '100%', height: 40 };

// ---------- Componentes auxiliares ----------
const TimeSelect = ({ value, onChange }) => (
  <Select
    value={value}
    onChange={onChange}
    options={ALLOWED_TIMES}
    placeholder={null}
    style={{ flex: 1, maxWidth: 96 }}
  />
);

const buildDefaultSchedules = () =>
  WEEKDAYS.map((d) => ({
    weekDay: d,
    enabled: false,
    segments: [{ openingTime_: '08:00', closingTime_: '22:00' }],
  }));

const validateDaySegments = (segments = []) => {
  const toMinutes = (hhmm) => {
    const [h, m] = (hhmm || '').split(':').map(Number);
    return h * 60 + (m || 0);
  };
  const list = segments
    .map((s) => ({
      from: toMinutes(s.openingTime_),
      to: toMinutes(s.closingTime_),
    }))
    .sort((a, b) => a.from - b.from);

  for (const seg of list) {
    if (!(seg.from < seg.to)) return 'Rango inválido (apertura debe ser menor al cierre).';
  }
  for (let i = 1; i < list.length; i++) {
    if (list[i].from < list[i - 1].to) return 'Rangos superpuestos en el mismo día.';
  }
  return '';
};


// ---------- Componente principal ----------
export default function CrearNegocioScreen() {
  const tabBarInset = useTabBarInset();
  const dispatch = useDispatch();
  const authUser = useSelector((s) => s.auth?.user);
  const { isDesktop, isWide } = useMedia();
  const isDesktopLayout = isDesktop || isWide;
  const topGap = 108;

  const [form, setForm] = useState({
    venueName: '',
    venueCategory: VENUE_CATEGORIES[0],
    venueLocation: VENUE_LOCATIONS[0],
    venueAddress: '',
    venueDescription: '',
    latitude: '',   // se llenará al guardar si hay link válido
    longitude: '',
    negocio: true,
    venueContact: '',
  });

  const [schedules, setSchedules] = useState(buildDefaultSchedules());
  const [images, setImages] = useState([]); // { uri, name, type }
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // null cuando no se esta subiendo nada.
  const [progreso, setProgreso] = useState(null);

  // Link de Google Maps
  const [mapsUrl, setMapsUrl] = useState('');

  const anyDayEnabled = useMemo(
    () => schedules.some((d) => d.enabled),
    [schedules]
  );

  const pickImage = async () => {
    const huecosLibres = MAX_IMAGENES - images.length;
    if (huecosLibres === 0) {
      setError(`Un local admite como máximo ${MAX_IMAGENES} imágenes`);
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.9,
      allowsEditing: false,
      allowsMultipleSelection: true,
      selectionLimit: huecosLibres,
    });
    if (res.canceled) return;
    // Se recorta igualmente: en web `selectionLimit` no siempre se respeta.
    const elegidas = (res.assets ?? []).slice(0, huecosLibres).map((asset, i) => ({
      uri: asset.uri,
      name: asset.fileName || `venue_${Date.now()}_${i}.jpg`,
      type: asset.mimeType || 'image/jpeg',
    }));
    setImages((previas) => [...previas, ...elegidas]);
  };

  const quitarImagen = (uri) =>
    setImages((previas) => previas.filter((img) => img.uri !== uri));

  // ---------- Helpers de horarios ----------
  const quickFillDay = (dayIdx, open = '08:00', close = '22:00') => {
    setSchedules((prev) => {
      const copy = [...prev];
      copy[dayIdx] = {
        ...copy[dayIdx],
        enabled: true,
        segments: [{ openingTime_: open, closingTime_: close }],
      };
      return copy;
    });
  };

  const copyMondayToAll = () => {
    const monday = schedules[0];
    if (!monday?.enabled) return;
    setSchedules((prev) =>
      prev.map((d, i) =>
        i === 0
          ? d
          : {
              ...d,
              enabled: true,
              segments: monday.segments.map((s) => ({
                openingTime_: s.openingTime_,
                closingTime_: s.closingTime_,
              })),
            }
      )
    );
  };

  const markDayClosed = (dayIdx) => {
    setSchedules((prev) => {
      const copy = [...prev];
      copy[dayIdx] = {
        ...copy[dayIdx],
        enabled: false,
        segments: [{ openingTime_: '08:00', closingTime_: '22:00' }],
      };
      return copy;
    });
  };

  const setDayEnabled = (dayIdx, v) => {
    setSchedules((prev) => {
      const copy = [...prev];
      const day = { ...copy[dayIdx] };
      day.enabled = v;
      if (v && (!day.segments || day.segments.length === 0)) {
        day.segments = [{ openingTime_: '08:00', closingTime_: '22:00' }];
      }
      copy[dayIdx] = day;
      return copy;
    });
  };

  const setSegmentValue = (dayIdx, segIdx, patch) => {
    setSchedules((prev) => {
      const copy = [...prev];
      const day = { ...copy[dayIdx] };
      const segs = [...day.segments];
      segs[segIdx] = { ...segs[segIdx], ...patch };
      day.segments = segs;
      copy[dayIdx] = day;
      return copy;
    });
  };

  const addSegment = (dayIdx) => {
    setSchedules((prev) => {
      const copy = [...prev];
      const day = { ...copy[dayIdx] };
      day.segments = [
        ...day.segments,
        { openingTime_: '15:00', closingTime_: '20:00' },
      ];
      copy[dayIdx] = day;
      return copy;
    });
  };

  const removeSegment = (dayIdx, segIdx) => {
    setSchedules((prev) => {
      const copy = [...prev];
      const day = { ...copy[dayIdx] };
      const segs = day.segments.filter((_, i) => i !== segIdx);
      day.segments = segs.length
        ? segs
        : [{ openingTime_: '08:00', closingTime_: '22:00' }];
      copy[dayIdx] = day;
      return copy;
    });
  };

  // ---------- Validaciones ----------
  const validate = () => {
    const errs = [];
    if (!form.venueName?.trim()) errs.push('Nombre del negocio es requerido');
    if (!form.venueCategory?.trim()) errs.push('Categoría requerida');
    if (!form.venueLocation?.trim()) errs.push('Ubicación requerida');
    if (!form.venueDescription?.trim()) errs.push('Descripción requerida');

    for (const day of schedules) {
      if (!day.enabled) continue;
      const msg = validateDaySegments(day.segments);
      if (msg) {
        errs.push(`(${day.weekDay}) ${msg}`);
        break;
      }
    }

    setError(errs[0] || '');
    return errs.length === 0;
  };

  const isAllowed = (t) => ALLOWED_TIMES.includes(t);

  // ---------- Guardar ----------
  const onSave = async () => {
    if (!validate()) return;
    setSaving(true);

    try {
      let latitudeStr = form.latitude;
      let longitudeStr = form.longitude;

      // 1) Resolver coords desde el link de Google Maps si:
      // - hay link Y
      // - no se llenaron coords manualmente
      if (mapsUrl && (!latitudeStr || !longitudeStr)) {
        const coords = await getCoordsFromGoogleMapsLink(mapsUrl, {
          isla: form.venueLocation,
        });
        if (!coords) {
          // Los enlaces cortos de la app si sirven: lo que fallaba era que
          // se pegaba el texto entero que comparte Maps, con el nombre del
          // sitio delante del enlace. Ya se recorta, asi que el mensaje deja
          // de mandar a buscar un navegador de escritorio.
          setError(
            'No pude leer la ubicación de ese enlace. Comprueba que sea un enlace de Google Maps, o escribe la latitud y la longitud a mano.'
          );
          setSaving(false);
          return;
        }
        latitudeStr = String(coords.latitude);
        longitudeStr = String(coords.longitude);
      }

      // 2) Construir fields para crear venue
      const fields = {
        venueCategory: form.venueCategory,
        venueLocation: form.venueLocation,
        venueAddress: form.venueAddress || '',
        latitude: latitudeStr ? Number(latitudeStr) : undefined,
        longitude: longitudeStr ? Number(longitudeStr) : undefined,
        venueName: form.venueName,
        venueDescription: form.venueDescription,
        negocio: !!form.negocio,
        userID: [authUser?.userID] || null,
        venueContact: form.venueContact || '',
      };

      const venueResp = await createVenue(fields);
      const venueID =
        parseCreatedVenueId(venueResp) || venueResp?.venueID || venueResp?.id;
      if (!venueID) throw new Error('No se recibió el ID del venue creado');

      // 3) Crear horarios
      const payload = [];
      for (const day of schedules) {
        if (!day.enabled) continue;
        for (const seg of day.segments) {
          if (!isAllowed(seg.openingTime_) || !isAllowed(seg.closingTime_)) {
            setError(
              `Horario inválido para ${day.weekDay}. Usa tiempos como 08:00, 12:30, 22:00.`
            );
            setSaving(false);
            return;
          }
          payload.push({
            fields: {
              linkedVenue: [venueID],
              weekDay: day.weekDay,
              openingTime_: seg.openingTime_,
              closingTime_: seg.closingTime_,
            },
          });
        }
      }

      if (payload.length > 0) {
        await createVenueSchedules(payload);
      }

      // 4) Subir las fotos si las hay.
      //
      // No es fatal: el negocio ya esta creado y no se va a perder por una
      // foto. Pero tampoco se calla, como hacia antes: el fallo se arrastra
      // hasta la pantalla de confirmacion, porque un negocio que se guarda
      // sin sus fotos y sin avisar es justo lo que paso en produccion.
      let falloFotos = '';
      if (images.length) {
        try {
          if (Platform.OS === 'web') {
            setProgreso({ fase: 'preparando' });
            const formData = new FormData();
            for (const img of images) {
              const res = await fetch(img.uri);
              const blob = await res.blob();
              const original = new File([blob], img.name || 'venue.jpg', {
                type: blob.type || img.type || 'image/jpeg',
              });
              formData.append('images', await reducirImagen(original));
            }
            await uploadVenueImage(venueID, formData, (p) =>
              setProgreso({ fase: 'subiendo', ...p })
            );
          } else {
            await uploadVenueImage(venueID, images, (p) =>
              setProgreso({ fase: 'subiendo', ...p })
            );
          }
        } catch (imgErr) {
          console.warn('No se pudieron subir las imagenes del negocio:', imgErr);
          falloFotos = mensajeDeError(imgErr, 'No se pudieron subir las fotos.');
        } finally {
          setProgreso(null);
        }
      }

      // 5) Actualizar Redux con el venue completo
      const venueFull = await getVenueById(venueID);
      if (venueFull && upsertVenuesFromAPIThunk) {
        dispatch(upsertVenuesFromAPIThunk([venueFull]));
      }

      // Por parametro, no por historial: la confirmacion tiene que poder
      // decir que las fotos no entraron.
      router.replace({
        pathname: '/(tabs)/perfil/negocios/crear/confirmacion',
        params: falloFotos ? { errorFotos: falloFotos } : undefined,
      });
    } catch (e) {
      console.error('Crear negocio falló:', e);
      setError(mensajeDeError(e, 'No se pudo registrar el negocio.'));
    } finally {
      setSaving(false);
    }
  };

  // ---------- Render ----------
  return (
    <AuthBackground>
      <ScrollView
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
            paddingTop: 20,
            paddingBottom: 24 + tabBarInset,
          }}
        >
          <View
            style={{
              gap: 25,
              paddingHorizontal: 30,
              paddingBottom: 32,
            }}
          >
            <View
              style={{
                backgroundColor: 'rgba(255,255,255,0.9)',
                borderBottomLeftRadius: 10,
                borderBottomRightRadius: 10,
                paddingVertical: 16,
                alignItems: 'center',
              }}
            >
              <Text
                style={{
                  fontSize: 26,
                  fontWeight: '600',
                  color: '#1B2222',
                  textAlign: 'center',
                  marginBottom: 4,
                }}
              >
                Registra tu negocio
              </Text>
              <Text
                style={{
                  fontSize: 14,
                  color: '#1B2222',
                  textAlign: 'center',
                  opacity: 0.9,
                }}
              >
                (para más información contactese con nuestro equipo)
              </Text>
            </View>
            {isDesktopLayout ? (
              <View style={{ flexDirection: 'row', gap: 24 }}>
              <View style={{ flex: 1, gap: 25 }}>
                <Text style={{ fontSize: 14, color: '#1B2222' }}>
                  Nombre del establecimiento:
                </Text>
                <AuthInput
                  value={form.venueName}
                  onChangeText={(t) => setForm((f) => ({ ...f, venueName: t }))}
                  placeholder="Nombre del establecimiento"
                />
                <Text style={{ fontSize: 14, color: '#1B2222' }}>Dirección:</Text>
                <AuthInput
                  value={form.venueAddress}
                  onChangeText={(t) =>
                    setForm((f) => ({ ...f, venueAddress: t }))
                  }
                    placeholder="Dirección"
                  />
                  <Text style={{ fontSize: 14, color: '#1B2222' }}>
                    Información de contacto:
                  </Text>
                  <AuthInput
                    value={form.venueContact}
                    onChangeText={(t) =>
                      setForm((f) => ({ ...f, venueContact: t }))
                    }
                    placeholder="Número de contacto"
                    keyboardType="phone-pad"
                  />
                </View>
                <View style={{ flex: 1, gap: 25 }}>
                  <Text style={{ fontSize: 14, color: '#1B2222' }}>Ubicación:</Text>
                  <Select
                    value={form.venueLocation}
                    onChange={(val) =>
                      setForm((f) => ({ ...f, venueLocation: val }))
                    }
                    options={VENUE_LOCATIONS}
                    placeholder="Seleccionar"
                    style={selectFullStyle}
                  />
                  <Text style={{ fontSize: 14, color: '#1B2222' }}>Categoria:</Text>
                  <Select
                    value={form.venueCategory}
                    onChange={(val) =>
                      setForm((f) => ({ ...f, venueCategory: val }))
                    }
                    options={VENUE_CATEGORIES}
                    placeholder="Seleccionar"
                    style={selectFullStyle}
                  />
                  <Text style={{ fontSize: 14, color: '#1B2222' }}>
                    Ubicación (link de Google Maps):
                  </Text>
                  <AuthInput
                    value={mapsUrl}
                    onChangeText={setMapsUrl}
                    placeholder="Pega el link de Google Maps"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={{ fontSize: 14, color: '#1B2222', flex: 1 }}>
                      Imágenes:
                    </Text>
                    <Pressable
                      onPress={pickImage}
                      style={{
                        backgroundColor: '#EDEDED',
                        height: 34,
                        borderRadius: 50,
                        alignItems: 'center',
                        justifyContent: 'center',
                        paddingHorizontal: 16,
                      }}
                    >
                      <Text style={{ color: '#000', fontSize: 14 }}>
                        Seleccionar
                      </Text>
                    </Pressable>
                  </View>
                  <PhotoGallery nuevas={images} onQuitarNueva={quitarImagen} />
                </View>
              </View>
            ) : (
              <>
                <Text style={{ fontSize: 14, color: '#1B2222' }}>
                  Nombre del establecimiento:
                </Text>
                <AuthInput
                  value={form.venueName}
                  onChangeText={(t) => setForm((f) => ({ ...f, venueName: t }))}
                  placeholder="Nombre del establecimiento"
                />
                <Text style={{ fontSize: 14, color: '#1B2222' }}>Dirección:</Text>
                <AuthInput
                  value={form.venueAddress}
                  onChangeText={(t) =>
                    setForm((f) => ({ ...f, venueAddress: t }))
                  }
                  placeholder="Dirección"
                />
                <Text style={{ fontSize: 14, color: '#1B2222' }}>
                  Información de contacto:
                </Text>
                <AuthInput
                  value={form.venueContact}
                  onChangeText={(t) =>
                    setForm((f) => ({ ...f, venueContact: t }))
                  }
                  placeholder="Número de contacto"
                  keyboardType="phone-pad"
                />
                <Text style={{ fontSize: 14, color: '#1B2222' }}>Ubicación:</Text>
                <Select
                  value={form.venueLocation}
                  onChange={(val) =>
                    setForm((f) => ({ ...f, venueLocation: val }))
                  }
                  options={VENUE_LOCATIONS}
                  placeholder="Seleccionar"
                  style={selectFullStyle}
                />
                <Text style={{ fontSize: 14, color: '#1B2222' }}>Categoria:</Text>
                <Select
                  value={form.venueCategory}
                  onChange={(val) =>
                    setForm((f) => ({ ...f, venueCategory: val }))
                  }
                  options={VENUE_CATEGORIES}
                  placeholder="Seleccionar"
                  style={selectFullStyle}
                />
                <Text style={{ fontSize: 14, color: '#1B2222' }}>
                  Ubicación (link de Google Maps):
                </Text>
                <AuthInput
                  value={mapsUrl}
                  onChangeText={setMapsUrl}
                  placeholder="Pega el link de Google Maps"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ fontSize: 14, color: '#1B2222', flex: 1 }}>
                    Imágenes:
                  </Text>
                  <Pressable
                    onPress={pickImage}
                    style={{
                      backgroundColor: '#EDEDED',
                      height: 34,
                      borderRadius: 50,
                      alignItems: 'center',
                      justifyContent: 'center',
                      paddingHorizontal: 16,
                    }}
                  >
                    <Text style={{ color: '#99A0A0', fontSize: 14 }}>
                      Seleccionar
                    </Text>
                  </Pressable>
                </View>
                <PhotoGallery nuevas={images} onQuitarNueva={quitarImagen} />
              </>
            )}

            <Text style={{ fontSize: 14, color: '#1B2222' }}>
              Horarios de apertura:
            </Text>
            <Pressable
              onPress={copyMondayToAll}
              style={{
                backgroundColor: '#EDEDED',
                borderRadius: 10,
                paddingHorizontal: 12,
                height: 30,
                alignSelf: 'flex-start',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontSize: 12, color: '#1B2222' }}>
                Copiar lunes a todos
              </Text>
            </Pressable>

            {schedules.map((day, dayIdx) => (
              <View key={day.weekDay} style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ fontSize: 14, color: '#1B2222', flex: 1 }}>
                    {day.weekDay}:
                  </Text>
                  <Switch
                    value={day.enabled}
                    onValueChange={(v) => setDayEnabled(dayIdx, v)}
                  />
                </View>
                {day.enabled ? (
                  <>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Pressable
                        onPress={() => quickFillDay(dayIdx)}
                        style={{
                          backgroundColor: '#EDEDED',
                          borderRadius: 10,
                          paddingHorizontal: 12,
                          height: 30,
                          justifyContent: 'center',
                        }}
                      >
                        <Text style={{ fontSize: 12, color: '#1B2222' }}>
                          Rellenar 08:00–22:00
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => markDayClosed(dayIdx)}
                        style={{
                          backgroundColor: '#EDEDED',
                          borderRadius: 10,
                          paddingHorizontal: 12,
                          height: 30,
                          justifyContent: 'center',
                        }}
                      >
                        <Text style={{ fontSize: 12, color: '#1B2222' }}>
                          Marcar cerrado
                        </Text>
                      </Pressable>
                    </View>
                    {day.segments.map((seg, segIdx) => (
                      <View
                        key={segIdx}
                        style={{ flexDirection: 'row', gap: 10 }}
                      >
                        <TimeSelect
                          value={seg.openingTime_}
                          onChange={(val) =>
                            setSegmentValue(dayIdx, segIdx, {
                              openingTime_: val,
                            })
                          }
                        />
                        <TimeSelect
                          value={seg.closingTime_}
                          onChange={(val) =>
                            setSegmentValue(dayIdx, segIdx, {
                              closingTime_: val,
                            })
                          }
                        />
                        {day.segments.length > 1 ? (
                          <Pressable
                            onPress={() => removeSegment(dayIdx, segIdx)}
                            style={{
                              backgroundColor: '#EDEDED',
                              borderRadius: 10,
                              paddingHorizontal: 10,
                              justifyContent: 'center',
                            }}
                          >
                            <Text style={{ fontSize: 12, color: '#1B2222' }}>
                              Eliminar
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ))}
                    <Pressable
                      onPress={() => addSegment(dayIdx)}
                      style={{
                        backgroundColor: '#EDEDED',
                        borderRadius: 10,
                        paddingHorizontal: 12,
                        height: 30,
                        alignSelf: 'flex-start',
                        justifyContent: 'center',
                      }}
                    >
                      <Text style={{ fontSize: 12, color: '#1B2222' }}>
                        + Añadir franja
                      </Text>
                    </Pressable>
                  </>
                ) : null}
              </View>
            ))}

            <Text style={{ fontSize: 14, color: '#1B2222' }}>
              Descripción del local:
            </Text>
            <TextInput
              value={form.venueDescription}
              onChangeText={(t) =>
                setForm((f) => ({ ...f, venueDescription: t }))
              }
              placeholder="Descripción"
              multiline
              style={{
                backgroundColor: '#EDEDED',
                borderRadius: 10,
                paddingHorizontal: 16,
                paddingVertical: 14,
                minHeight: 94,
                textAlignVertical: 'top',
              }}
            />

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={{ fontSize: 14, color: '#1B2222' }}>¿Es negocio?</Text>
              <Switch
                value={form.negocio}
                onValueChange={(v) =>
                  setForm((f) => ({ ...f, negocio: v }))
                }
              />
            </View>

        {!!error && <Text style={{ color: '#c00' }}>{error}</Text>}

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <AuthButton
            label="Regresar"
            variant="outline"
            onPress={() => router.back()}
            style={{ flex: 1, backgroundColor: '#9B9B9B' }}
            textStyle={{ color: '#1B2222' }}
          />
          <AuthButton
            label={saving ? 'Guardando…' : 'Crear'}
            onPress={onSave}
            disabled={saving}
            style={{ flex: 1, backgroundColor: '#F49DB6' }}
            textStyle={{ color: '#1B2222' }}
          />
          </View>
          <ProgresoSubida progreso={progreso} />
          </View>
        </AuthCard>
      </ScrollView>
    </AuthBackground>
  );
}
