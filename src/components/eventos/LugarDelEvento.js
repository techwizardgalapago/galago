// src/components/eventos/LugarDelEvento.js
//
// La parte del formulario de evento que dice quien organiza y donde es. La
// usan Crear y Editar evento. La logica (validar, armar los campos de la API)
// esta en utils/lugarEvento.js.
import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';

import Select from '../Select';
import AuthInput from '../auth/AuthInput';
import {
  ISLAS_EVENTO,
  LUGAR_A_MANO,
  ORGANIZA_PERSONA,
  normalizar,
  venueEnIsla,
} from '../../utils/lugarEvento';

// Con muchos lugares la lista se haria eterna: se ensenan unos pocos y el
// buscador se encarga del resto.
const MAX_RESULTADOS = 8;

const tipoDeLugar = (venue) => (venue?.negocio ? 'Negocio' : 'Lugar público');

// La opcion de organizar como persona va primero y lo dice claro: el evento
// no lo crea un negocio sino alguien particular.
const OPCION_PERSONA = { label: 'Crear evento sin negocio (lo organizo yo)', value: ORGANIZA_PERSONA };

// `nombrePersona` es el nombre de quien rellena el formulario, para la nota
// que ve quien no tiene negocios.
export default function LugarDelEvento({
  lugar,
  onChange,
  venues = [],
  myVenues = [],
  nombrePersona = '',
}) {
  const [busqueda, setBusqueda] = useState('');
  const cambiar = (parcial) => onChange({ ...lugar, ...parcial });

  const organizadorOptions = [
    OPCION_PERSONA,
    ...myVenues.map((v) => ({ label: v.venueName || 'Sin nombre', value: v.venueID })),
  ];

  const lugaresDeLaIsla = useMemo(
    () =>
      venues
        .filter((v) => v?.venueID && venueEnIsla(v, lugar.isla))
        .sort((a, b) => (a.venueName || '').localeCompare(b.venueName || '', 'es')),
    [venues, lugar.isla]
  );

  const resultados = useMemo(() => {
    const q = normalizar(busqueda);
    const lista = q
      ? lugaresDeLaIsla.filter(
          (v) => normalizar(v.venueName).includes(q) || normalizar(v.venueAddress).includes(q)
        )
      : lugaresDeLaIsla;
    return lista.slice(0, MAX_RESULTADOS);
  }, [lugaresDeLaIsla, busqueda]);

  const elegido = lugaresDeLaIsla.find((v) => v.venueID === lugar.venueID);

  // Al cambiar de isla, un lugar de la otra isla deja de valer. El escrito a
  // mano se queda: la isla es uno de sus datos.
  const cambiarIsla = (isla) => {
    const sigueValiendo =
      lugar.venueID === LUGAR_A_MANO ||
      venues.some((v) => v.venueID === lugar.venueID && venueEnIsla(v, isla));
    cambiar({ isla, venueID: sigueValiendo ? lugar.venueID : '' });
  };

  const elegir = (venueID) => {
    setBusqueda('');
    cambiar({ venueID });
  };

  return (
    <>
      <Text style={styles.label}>Organiza:</Text>
      {myVenues.length ? (
        <Select
          value={lugar.organizadorID}
          onChange={(organizadorID) => cambiar({ organizadorID })}
          options={organizadorOptions}
          placeholder="Elegir quién organiza"
          style={styles.select}
        />
      ) : (
        // Sin negocios no hay nada que elegir: lo organiza la persona.
        <Text style={styles.nota}>
          Tú, a título personal{nombrePersona ? ` (${nombrePersona})` : ''}. El evento no
          queda a nombre de ningún negocio.
        </Text>
      )}

      <Text style={styles.label}>Isla:</Text>
      <Select
        value={lugar.isla}
        onChange={cambiarIsla}
        options={ISLAS_EVENTO}
        placeholder="Seleccionar isla"
        style={styles.select}
      />

      <Text style={styles.label}>Lugar:</Text>
      {lugar.venueID ? (
        <View style={styles.elegido}>
          <View style={styles.elegidoTexto}>
            {lugar.venueID === LUGAR_A_MANO ? (
              <>
                <Text style={styles.elegidoNombre}>Lugar escrito a mano</Text>
                <Text style={styles.elegidoDetalle}>No está en la lista</Text>
              </>
            ) : (
              <>
                <Text style={styles.elegidoNombre} numberOfLines={1}>
                  {elegido?.venueName || 'Lugar'}
                </Text>
                <Text style={styles.elegidoDetalle} numberOfLines={1}>
                  {[tipoDeLugar(elegido), elegido?.venueAddress].filter(Boolean).join(' · ')}
                </Text>
              </>
            )}
          </View>
          <Pressable onPress={() => cambiar({ venueID: '' })} style={styles.cambiarBtn}>
            <Text style={styles.cambiarBtnText}>Cambiar</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.buscador}>
          <AuthInput
            value={busqueda}
            onChangeText={setBusqueda}
            placeholder={`Buscar en ${lugar.isla || 'la isla'}`}
            style={styles.input}
          />
          <View style={styles.lista}>
            {resultados.map((v) => (
              <Pressable key={v.venueID} onPress={() => elegir(v.venueID)} style={styles.fila}>
                <Text style={styles.filaNombre} numberOfLines={1}>
                  {v.venueName || 'Sin nombre'}
                </Text>
                <Text style={styles.filaDetalle} numberOfLines={1}>
                  {[tipoDeLugar(v), v.venueAddress].filter(Boolean).join(' · ')}
                </Text>
              </Pressable>
            ))}
            {!resultados.length && (
              <Text style={styles.vacio}>
                {busqueda ? 'Ningún lugar coincide.' : 'No hay lugares en esta isla.'}
              </Text>
            )}
            <Pressable onPress={() => elegir(LUGAR_A_MANO)} style={[styles.fila, styles.filaAMano]}>
              <Text style={styles.filaAManoText}>No está en la lista: escribir la dirección</Text>
            </Pressable>
          </View>
        </View>
      )}

      {lugar.venueID === LUGAR_A_MANO && (
        <>
          <Text style={styles.label}>Nombre del lugar:</Text>
          <AuthInput
            value={lugar.nombre}
            onChangeText={(nombre) => cambiar({ nombre })}
            placeholder="Ej.: Salida de la carrera, casa de Ana"
            style={styles.input}
          />
          <Text style={styles.label}>Dirección:</Text>
          <TextInput
            value={lugar.direccion}
            onChangeText={(direccion) => cambiar({ direccion })}
            placeholder="Ej.: Av. Charles Darwin, entre Española y Teodoro Wolf"
            placeholderTextColor="#99A0A0"
            multiline
            style={styles.direccion}
          />
          <Text style={styles.label}>Ubicación (link de Google Maps, opcional):</Text>
          <AuthInput
            value={lugar.mapsUrl}
            onChangeText={(mapsUrl) => cambiar({ mapsUrl })}
            placeholder="Pega el link de Google Maps"
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  label: {
    fontSize: 14,
    color: '#1B2222',
  },
  select: {
    maxWidth: '100%',
    height: 40,
  },
  nota: {
    fontSize: 14,
    color: '#5E6666',
    lineHeight: 20,
  },
  input: {
    width: '100%',
    alignSelf: 'stretch',
  },
  buscador: {
    gap: 8,
  },
  lista: {
    backgroundColor: '#F6F6F6',
    borderRadius: 10,
    overflow: 'hidden',
  },
  fila: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E4E4E4',
  },
  filaNombre: {
    fontSize: 14,
    color: '#1B2222',
  },
  filaDetalle: {
    fontSize: 12,
    color: '#7A8282',
    marginTop: 2,
  },
  filaAMano: {
    borderBottomWidth: 0,
  },
  filaAManoText: {
    fontSize: 14,
    color: '#F26719',
  },
  vacio: {
    fontSize: 13,
    color: '#7A8282',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  elegido: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#EDEDED',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  elegidoTexto: {
    flex: 1,
  },
  elegidoNombre: {
    fontSize: 14,
    color: '#1B2222',
  },
  elegidoDetalle: {
    fontSize: 12,
    color: '#7A8282',
    marginTop: 2,
  },
  cambiarBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 50,
    backgroundColor: '#FFFFFF',
  },
  cambiarBtnText: {
    fontSize: 13,
    color: '#1B2222',
  },
  direccion: {
    backgroundColor: '#EDEDED',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 64,
    fontSize: 14,
    color: '#1B2222',
    textAlignVertical: 'top',
  },
});
