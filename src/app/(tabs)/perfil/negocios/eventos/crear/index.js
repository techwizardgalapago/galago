// src/app/(tabs)/perfil/negocios/eventos/crear/index.js
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  Image,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useSelector, useDispatch } from 'react-redux';
import { router, useLocalSearchParams } from 'expo-router';
import DateTimePicker from '@react-native-community/datetimepicker';

import AuthBackground from '../../../../../../components/auth/AuthBackground';
import AuthCard from '../../../../../../components/auth/AuthCard';
import AuthButton from '../../../../../../components/auth/AuthButton';
import AuthInput from '../../../../../../components/auth/AuthInput';
import { joinFullName } from '../../../../../../features/users/profileComplition';
import LugarDelEvento from '../../../../../../components/eventos/LugarDelEvento';
import { useMedia } from '../../../../../../hooks/useMedia';

import {
  createEvent,
  uploadEventImage,
  getEventById,
  parseCreatedEventId,
} from '../../../../../../services/eventsService';
import { upsertEventsFromAPIThunk } from '../../../../../../store/slices/eventsSlice';
import { useTabBarInset } from "../../../../../../hooks/useTabBarInset";
import PhotoGallery from '../../../../../../components/PhotoGallery';
import { mensajeDeError } from '../../../../../../services/errores';
import { reducirImagen } from '../../../../../../services/imagenesWeb';
import ProgresoSubida from '../../../../../../components/ProgresoSubida';
import {
  lugarInicial,
  validarLugar,
  camposDelLugar,
  nombreDelOrganizador,
} from '../../../../../../utils/lugarEvento';

const MAX_IMAGENES = 6;

// ---------- Helpers de fecha ----------
const pad = (n) => String(n).padStart(2, '0');

const formatDate = (date) => {
  if (!date) return 'Seleccionar';
  const d = new Date(date);
  if (isNaN(d.getTime())) return 'Seleccionar';
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};

const formatTime = (date) => {
  if (!date) return '--:--';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '--:--';
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const toLocalDatetimeString = (date) => {
  if (!date) return '';
  const d = new Date(date);
  const yyyy = d.getFullYear();
  const mm = pad(d.getMonth() + 1);
  const dd = pad(d.getDate());
  const hh = pad(d.getHours());
  const min = pad(d.getMinutes());
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
};

// ---------- Constantes ----------
const EVENT_TAGS = [
  'Live Music',
  'Community Art',
  'Food Experience',
  'Movies',
  'Open Air',
  'Drinks & Cocktails',
];

// Comprime imagen en web antes de subir (evita 413)
// ---------- Componente principal ----------
export default function CrearEventoScreen() {
  const tabBarInset = useTabBarInset();
  const dispatch = useDispatch();
  const { venueID: preselectedVenueID } = useLocalSearchParams();
  const { isDesktop, isWide } = useMedia();
  const isDesktopLayout = isDesktop || isWide;

  const allVenues = useSelector((s) => s.venues?.list || []);
  const authUser = useSelector((s) => s.auth?.user);
  const uid = authUser?.userID;
  // Nombre de quien rellena el formulario: es quien organiza si el evento se
  // crea sin negocio.
  const nombrePersona =
    authUser?.fullName || joinFullName(authUser?.firstName, authUser?.lastName) || '';
  const myVenues = useMemo(() => {
    if (!uid) return [];
    return allVenues.filter((v) => {
      const val = v?.userID;
      return Array.isArray(val) ? val.includes(uid) : val === uid;
    });
  }, [allVenues, uid]);

  // Quien organiza y donde es. Mientras no llegan los negocios del servidor,
  // `lugarInicial` da "sin negocio" (es lo unico posible sin negocios). Cuando
  // llegan, el efecto de abajo pone el que toca, salvo que la persona ya haya
  // elegido organizador a mano.
  const [lugar, setLugarEstado] = useState(() => lugarInicial({ preselectedVenueID, myVenues }));
  const organizadorElegido = useRef(false);
  const setLugar = (nuevo) => {
    if (nuevo.organizadorID !== lugar.organizadorID) organizadorElegido.current = true;
    setLugarEstado(nuevo);
  };
  useEffect(() => {
    if (!myVenues.length || organizadorElegido.current) return;
    setLugarEstado((previo) => {
      const inicial = lugarInicial({ preselectedVenueID, myVenues });
      if (inicial.organizadorID === previo.organizadorID) return previo;
      // Si ya eligio lugar, se respeta (y con el, su isla).
      return previo.venueID
        ? { ...previo, organizadorID: inicial.organizadorID }
        : { ...previo, ...inicial };
    });
  }, [myVenues, preselectedVenueID]);

  const [form, setForm] = useState({
    eventName: '',
    eventDescription: '',
    eventPrice: '0',
    eventCapacity: '',
    telOrganizador: '',
  });

  const [selectedTags, setSelectedTags] = useState([]);

  const toggleTag = (tag) =>
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );

  const [startDate, setStartDate] = useState(new Date());
  const [endDate, setEndDate] = useState(new Date());
  const [images, setImages] = useState([]);
  const [saving, setSaving] = useState(false);
  // null cuando no se esta subiendo nada.
  const [progreso, setProgreso] = useState(null);
  const [error, setError] = useState('');

  // Native date/time picker state
  const [pickerConfig, setPickerConfig] = useState(null); // { field: 'start'|'end', mode: 'date'|'time' }

  const pickImage = async () => {
    const huecosLibres = MAX_IMAGENES - images.length;
    if (huecosLibres === 0) {
      setError(`Un evento admite como máximo ${MAX_IMAGENES} imágenes`);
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
      name: asset.fileName || `event_${Date.now()}_${i}.jpg`,
      type: asset.mimeType || 'image/jpeg',
    }));
    setImages((previas) => [...previas, ...elegidas]);
  };

  const quitarImagen = (uri) =>
    setImages((previas) => previas.filter((img) => img.uri !== uri));

  const handlePickerChange = (event, selected) => {
    if (Platform.OS === 'android') setPickerConfig(null);
    if (event.type === 'dismissed' || !selected) {
      setPickerConfig(null);
      return;
    }
    const { field, mode } = pickerConfig;
    const isStart = field === 'start';
    const current = new Date(isStart ? startDate : endDate);

    if (mode === 'date') {
      current.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
    } else {
      current.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
    }

    if (isStart) setStartDate(new Date(current));
    else setEndDate(new Date(current));

    if (Platform.OS === 'ios') setPickerConfig(null);
  };

  // ---------- Validación ----------
  const validate = () => {
    const errs = [];
    const errorLugar = validarLugar(lugar);
    if (errorLugar) errs.push(errorLugar);
    if (!form.eventName?.trim()) errs.push('Nombre del evento requerido');
    if (!form.eventDescription?.trim()) errs.push('Descripción requerida');
    if (startDate >= endDate) errs.push('La fecha de inicio debe ser antes de la fecha de fin');
    setError(errs[0] || '');
    return errs.length === 0;
  };

  // ---------- Guardar ----------
  const onSave = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      const fields = {
        eventName: form.eventName.trim(),
        eventDescription: form.eventDescription.trim(),
        ...(await camposDelLugar(lugar, { userID: uid })),
        startTime: startDate.toISOString(),
        endTime: endDate.toISOString(),
        eventPrice: form.eventPrice ? Number(form.eventPrice) : 0,
        eventCapacity: form.eventCapacity ? Number(form.eventCapacity) : undefined,
        eventTags: selectedTags.length ? selectedTags : undefined,
        TelOrganizador: form.telOrganizador.trim() || undefined,
        // El nombre del negocio que organiza o, si se crea sin negocio, el de
        // la persona que rellena el formulario.
        organizador: nombreDelOrganizador(lugar, { myVenues, nombrePersona }),
      };

      const eventResp = await createEvent(fields);
      const eventID = parseCreatedEventId(eventResp) || eventResp?.eventID || eventResp?.id;
      if (!eventID) throw new Error('No se recibió el ID del evento creado');

      if (images.length) {
        if (Platform.OS === 'web') {
          setProgreso({ fase: 'preparando' });
          // Todas en una sola peticion: el backend las anade en orden.
          const formData = new FormData();
          for (const img of images) {
            const res = await fetch(img.uri);
            const blob = await res.blob();
            const original = new File([blob], img.name || 'event.jpg', {
              type: blob.type || img.type || 'image/jpeg',
            });
            formData.append('images', await reducirImagen(original));
          }
          await uploadEventImage(eventID, formData, (p) =>
            setProgreso({ fase: 'subiendo', ...p })
          );
        } else {
          await uploadEventImage(eventID, images, (p) =>
            setProgreso({ fase: 'subiendo', ...p })
          );
        }
        setProgreso(null);
      }

      const eventFull = await getEventById(eventID);
      if (eventFull) dispatch(upsertEventsFromAPIThunk([eventFull]));

      router.replace('/(tabs)/perfil/negocios/eventos/crear/confirmacion');
    } catch (e) {
      console.error('Crear evento falló:', e?.response?.data || e);
      setError(mensajeDeError(e, 'No se pudo crear el evento.'));
    } finally {
      setSaving(false);
      setProgreso(null);
    }
  };

  // ---------- Selector de fecha/hora (web) ----------
  const WebDateTimeField = ({ label, value, onChange }) => (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 14, color: '#1B2222' }}>{label}:</Text>
      {Platform.OS === 'web' ? (
        <input
          type="datetime-local"
          value={toLocalDatetimeString(value)}
          onChange={(e) => onChange(e.target.value ? new Date(e.target.value) : value)}
          style={{
            backgroundColor: '#EDEDED',
            borderRadius: 50,
            border: 'none',
            paddingLeft: 16,
            paddingRight: 16,
            height: 40,
            fontSize: 14,
            color: '#1B2222',
            outline: 'none',
            width: '100%',
            boxSizing: 'border-box',
          }}
        />
      ) : (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable
            onPress={() => setPickerConfig({ field: value === startDate ? 'start' : 'end', mode: 'date' })}
            style={nativeDateBtn}
          >
            <Text style={nativeDateBtnText}>{formatDate(value)}</Text>
          </Pressable>
          <Pressable
            onPress={() => setPickerConfig({ field: value === startDate ? 'start' : 'end', mode: 'time' })}
            style={nativeDateBtn}
          >
            <Text style={nativeDateBtnText}>{formatTime(value)}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );

  const nativeDateBtn = {
    flex: 1,
    backgroundColor: '#EDEDED',
    borderRadius: 50,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  };
  const nativeDateBtnText = { fontSize: 14, color: '#1B2222' };

  const leftFields = (
    <>
      <Text style={{ fontSize: 14, color: '#1B2222' }}>Nombre del evento:</Text>
      <AuthInput
        value={form.eventName}
        onChangeText={(t) => setForm((f) => ({ ...f, eventName: t }))}
        placeholder="Nombre del evento"
      />
      <LugarDelEvento
        lugar={lugar}
        onChange={setLugar}
        venues={allVenues}
        myVenues={myVenues}
        nombrePersona={nombrePersona}
      />
      <Text style={{ fontSize: 14, color: '#1B2222' }}>Inicio:</Text>
      {Platform.OS === 'web' ? (
        <input
          type="datetime-local"
          value={toLocalDatetimeString(startDate)}
          onChange={(e) => e.target.value && setStartDate(new Date(e.target.value))}
          style={{ backgroundColor: '#EDEDED', borderRadius: 50, border: 'none', paddingLeft: 16, paddingRight: 16, height: 40, fontSize: 14, color: '#1B2222', outline: 'none', width: '100%', boxSizing: 'border-box' }}
        />
      ) : (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable onPress={() => setPickerConfig({ field: 'start', mode: 'date' })} style={nativeDateBtn}>
            <Text style={nativeDateBtnText}>{formatDate(startDate)}</Text>
          </Pressable>
          <Pressable onPress={() => setPickerConfig({ field: 'start', mode: 'time' })} style={nativeDateBtn}>
            <Text style={nativeDateBtnText}>{formatTime(startDate)}</Text>
          </Pressable>
        </View>
      )}
      <Text style={{ fontSize: 14, color: '#1B2222' }}>Fin:</Text>
      {Platform.OS === 'web' ? (
        <input
          type="datetime-local"
          value={toLocalDatetimeString(endDate)}
          onChange={(e) => e.target.value && setEndDate(new Date(e.target.value))}
          style={{ backgroundColor: '#EDEDED', borderRadius: 50, border: 'none', paddingLeft: 16, paddingRight: 16, height: 40, fontSize: 14, color: '#1B2222', outline: 'none', width: '100%', boxSizing: 'border-box' }}
        />
      ) : (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable onPress={() => setPickerConfig({ field: 'end', mode: 'date' })} style={nativeDateBtn}>
            <Text style={nativeDateBtnText}>{formatDate(endDate)}</Text>
          </Pressable>
          <Pressable onPress={() => setPickerConfig({ field: 'end', mode: 'time' })} style={nativeDateBtn}>
            <Text style={nativeDateBtnText}>{formatTime(endDate)}</Text>
          </Pressable>
        </View>
      )}
      <Text style={{ fontSize: 14, color: '#1B2222' }}>Teléfono organizador:</Text>
      <AuthInput
        value={form.telOrganizador}
        onChangeText={(t) => setForm((f) => ({ ...f, telOrganizador: t }))}
        placeholder="Número de contacto"
        keyboardType="phone-pad"
      />
    </>
  );

  const rightFields = (
    <>
      <Text style={{ fontSize: 14, color: '#1B2222' }}>Precio (0 = Gratis):</Text>
      <AuthInput
        value={form.eventPrice}
        onChangeText={(t) => setForm((f) => ({ ...f, eventPrice: t }))}
        placeholder="0.00"
        keyboardType="decimal-pad"
      />
      <Text style={{ fontSize: 14, color: '#1B2222' }}>Capacidad:</Text>
      <AuthInput
        value={form.eventCapacity}
        onChangeText={(t) => setForm((f) => ({ ...f, eventCapacity: t }))}
        placeholder="Número de personas (opcional)"
        keyboardType="number-pad"
      />
      <Text style={{ fontSize: 14, color: '#1B2222' }}>Tags:</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {EVENT_TAGS.map((tag) => {
          const active = selectedTags.includes(tag);
          return (
            <Pressable
              key={tag}
              onPress={() => toggleTag(tag)}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 7,
                borderRadius: 50,
                backgroundColor: active ? '#F26719' : '#EDEDED',
              }}
            >
              <Text style={{ fontSize: 13, color: active ? '#fff' : '#1B2222' }}>{tag}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={{ fontSize: 14, color: '#1B2222', flex: 1 }}>Imagen:</Text>
        <Pressable
          onPress={pickImage}
          style={{ backgroundColor: '#EDEDED', height: 34, borderRadius: 50, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 }}
        >
          <Text style={{ color: '#99A0A0', fontSize: 14 }}>Seleccionar</Text>
        </Pressable>
      </View>
      <PhotoGallery nuevas={images} onQuitarNueva={quitarImagen} />
    </>
  );

  return (
    <AuthBackground>
      <ScrollView contentContainerStyle={{ paddingTop: 108, flexGrow: 1, justifyContent: 'flex-end' }}>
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
          <View style={{ gap: 25, paddingHorizontal: 30, paddingBottom: 32 }}>
            <View
              style={{
                backgroundColor: 'rgba(255,255,255,0.9)',
                borderBottomLeftRadius: 10,
                borderBottomRightRadius: 10,
                paddingVertical: 16,
                alignItems: 'center',
              }}
            >
              <Text style={{ fontSize: 26, fontWeight: '600', color: '#1B2222', textAlign: 'center' }}>
                Nuevo Evento
              </Text>
            </View>

            {isDesktopLayout ? (
              <View style={{ flexDirection: 'row', gap: 24 }}>
                <View style={{ flex: 1, gap: 25 }}>{leftFields}</View>
                <View style={{ flex: 1, gap: 25 }}>{rightFields}</View>
              </View>
            ) : (
              <View style={{ gap: 25 }}>
                {leftFields}
                {rightFields}
              </View>
            )}

            <Text style={{ fontSize: 14, color: '#1B2222' }}>Descripción del evento:</Text>
            <TextInput
              value={form.eventDescription}
              onChangeText={(t) => setForm((f) => ({ ...f, eventDescription: t }))}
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

      {pickerConfig && Platform.OS !== 'web' ? (
        <DateTimePicker
          value={pickerConfig.field === 'start' ? startDate : endDate}
          mode={pickerConfig.mode}
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={handlePickerChange}
        />
      ) : null}
    </AuthBackground>
  );
}
