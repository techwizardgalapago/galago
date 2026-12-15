// src/utils/maps.js
import { Platform } from 'react-native';
import { api } from '../services/api';

// 0. Saca el enlace del texto que la persona pega.
//
// Compartir un sitio desde la APP de Google Maps no copia la URL sola: copia
// el nombre del lugar y debajo el enlace, por ejemplo
//
//   FUNDAR GALAPAGOS
//   https://maps.app.goo.gl/99AHGCnaU95i9JxS6?g_st=aw
//
// Desde Maps en el navegador, en cambio, se copia la URL pelada. Por eso
// 'los links de la app no servian y los de la web si': el texto entero se
// trataba como si fuera una URL, el backend intentaba descargarlo y fallaba.
export const extraerUrl = (texto) => {
  if (typeof texto !== "string") return "";
  const encontrado = texto.match(/https?:\/\/\S+/i);
  if (!encontrado) return texto.trim();
  // Si el enlace venia dentro de una frase, se quita la puntuacion final que
  // se haya pegado al pegarlo ('...goo.gl/abc.' o '(...goo.gl/abc)').
  return encontrado[0].replace(/[.,;:!?)\]}>'"]+$/, "");
};

// 1. Extrae lat/lng de una URL "larga" de Google Maps (varios formatos)
//
// Los decimales son opcionales a proposito: Maps siempre los escribe, pero
// una coordenada redonda ('@-1,-90') es valida y antes se rechazaba por no
// llevar punto.
const N = String.raw`(-?\d+(?:\.\d+)?)`;

// Los formatos, en orden de confianza. El primero que encaje gana.
const PATRONES_COORDENADAS = [
  // !3dlat!4dlng → pin exacto del lugar (mas preciso que el centro del mapa).
  new RegExp(String.raw`!3d${N}.*?!4d${N}`),
  // @lat,lng → centro del viewport (menos preciso, fallback).
  new RegExp(String.raw`@${N},${N}`),
  // Parametros con una coordenada dentro:
  //   search/?api=1&query=lat,lng      dir/?api=1&destination=lat,lng
  //   maps?ll=lat,lng                  maps?q=loc:lat,lng
  //   maps?saddr=/daddr= (rutas de la app vieja)
  new RegExp(
    String.raw`[?&](?:query|ll|q|destination|origin|daddr|saddr)=(?:loc:)?${N},${N}`
  ),
  // /maps/place/lat,lng → se exige que la pareja termine la pieza de la ruta,
  // para no confundir un portal con decimales ('place/24,5+Calle+Mayor').
  new RegExp(String.raw`/place/${N},${N}(?=[/?#]|$)`),
  // geo:lat,lng → el URI de Android, que a veces se pega tal cual.
  new RegExp(String.raw`^geo:${N},${N}`),
];

export function extractLatLngFromGoogleMapsUrl(url) {
  try {
    if (!url) return null;
    const u = url.trim();

    for (const patron of PATRONES_COORDENADAS) {
      const encontrado = u.match(patron);
      if (!encontrado) continue;
      const latitude = parseFloat(encontrado[1]);
      const longitude = parseFloat(encontrado[2]);
      // Fuera de rango no es una coordenada: es otra cosa que se le parece,
      // y plantaria el negocio en cualquier sitio sin dar ningun error.
      if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) continue;
      return { latitude, longitude };
    }

    return null;
  } catch (error) {
    console.error('Error extrayendo lat/lng desde URL:', error);
    return null;
  }
}

// 2. Resolver link corto en native (fetch directo con headers de navegador)
async function resolveShortMapsUrlNative(shortUrl) {
  try {
    const response = await fetch(shortUrl, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    });
    return response.url || shortUrl;
  } catch (error) {
    console.error('Error resolviendo link corto (native):', error);
    return null;
  }
}

// 3. Resolver link corto en web (via backend proxy para evitar CORS)
async function resolveShortMapsUrlWeb(shortUrl) {
  try {
    const resp = await api.get(`/resolve-url?url=${encodeURIComponent(shortUrl)}`);
    return resp.data?.resolved || null;
  } catch (error) {
    console.error('Error resolviendo link corto (web/backend):', error);
    return null;
  }
}

// 1b. Plus Code (Open Location Code).
//
// Al compartir un sitio desde la app de Google Maps, el link corto a veces
// lleva a una URL sin coordenadas: solo el nombre, un id interno de Google y
// un Plus Code, p. ej. /maps/place/7M6Q%2B5Q7+Mi+Caleta+Inn,...+Puerto+Ayora.
// El Plus Code SI es la ubicacion (precision ~14 m) y se decodifica aqui.
//
// Suele venir recortado ("7M6Q+5Q7", sin las 4 primeras cifras) y para
// completarlo hace falta un punto cercano, a menos de medio grado. Galapagos
// mide mas que eso de este a oeste, asi que se usa el puerto de la isla.
const OLC_ALFABETO = '23456789CFGHJMPQRVWX';
const OLC_RESOLUCIONES = [20, 1, 0.05, 0.0025, 0.000125];

const REFERENCIAS_ISLA = [
  { claves: ['san cristobal', 'baquerizo', 'el progreso'], lat: -0.9, lng: -89.61 },
  { claves: ['isabela', 'villamil'], lat: -0.956, lng: -90.966 },
  { claves: ['santa cruz', 'puerto ayora', 'bellavista', 'baltra'], lat: -0.745, lng: -90.313 },
];

const sinTildes = (texto) =>
  String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

// Punto de referencia a partir de la isla del formulario ("Isla Santa Cruz",
// "Isabela"...) o, si no, del pueblo que trae la propia URL.
const referenciaDeIsla = (...textos) => {
  for (const texto of textos) {
    const t = sinTildes(texto).replace(/\+/g, ' ');
    const ref = REFERENCIAS_ISLA.find((r) => r.claves.some((c) => t.includes(c)));
    if (ref) return ref;
  }
  return null;
};

// Centro de un Plus Code completo (8 cifras antes del '+').
const decodificarCodigoCompleto = (codigo) => {
  const cifras = codigo.replace('+', '');
  let lat = -90;
  let lng = -180;
  let i = 0;
  for (; i < Math.min(cifras.length, 10); i += 2) {
    const res = OLC_RESOLUCIONES[i / 2];
    lat += OLC_ALFABETO.indexOf(cifras[i]) * res;
    lng += OLC_ALFABETO.indexOf(cifras[i + 1] ?? '2') * res;
  }
  let altoLat = OLC_RESOLUCIONES[Math.min(i / 2, 5) - 1];
  let anchoLng = altoLat;
  // Cifras de rejilla (11 en adelante): cada una divide la celda en 5x4.
  for (; i < cifras.length; i += 1) {
    const d = OLC_ALFABETO.indexOf(cifras[i]);
    altoLat /= 5;
    anchoLng /= 4;
    lat += Math.floor(d / 4) * altoLat;
    lng += (d % 4) * anchoLng;
  }
  return { latitude: lat + altoLat / 2, longitude: lng + anchoLng / 2 };
};

// Las primeras `n` cifras del Plus Code de un punto.
const prefijoDe = (lat, lng, n) => {
  let a = lat + 90;
  let b = lng + 180;
  let prefijo = '';
  for (let i = 0; i < n / 2; i += 1) {
    const res = OLC_RESOLUCIONES[i];
    const da = Math.floor(a / res);
    const db = Math.floor(b / res);
    prefijo += OLC_ALFABETO[da] + OLC_ALFABETO[db];
    a -= da * res;
    b -= db * res;
  }
  return prefijo;
};

const redondear = (n) => Math.round(n * 1e7) / 1e7;

export function decodificarPlusCode(codigo, referencia) {
  const [antes, despues = ''] = String(codigo).toUpperCase().split('+');
  if (!antes || antes.length % 2 || antes.length > 8 || despues.length < 2) return null;

  if (antes.length === 8) {
    const c = decodificarCodigoCompleto(`${antes}+${despues}`);
    return { latitude: redondear(c.latitude), longitude: redondear(c.longitude) };
  }

  // Codigo recortado: se completa con las cifras del punto de referencia y
  // luego se corrige si el resultado cayo en la celda vecina.
  if (!referencia) return null;
  const faltan = 8 - antes.length;
  const res = 20 ** (2 - faltan / 2);
  const c = decodificarCodigoCompleto(
    `${prefijoDe(referencia.lat, referencia.lng, faltan)}${antes}+${despues}`
  );
  let { latitude, longitude } = c;
  if (referencia.lat + res / 2 < latitude) latitude -= res;
  else if (referencia.lat - res / 2 > latitude) latitude += res;
  if (referencia.lng + res / 2 < longitude) longitude -= res;
  else if (referencia.lng - res / 2 > longitude) longitude += res;
  return { latitude: redondear(latitude), longitude: redondear(longitude) };
}

const OLC_EN_TEXTO = /(?:^|[/=\s+,])([2-9CFGHJMPQRVWX]{2,8})(?:%2B|\+)([2-9CFGHJMPQRVWX]{2,7})(?=$|[^2-9A-Z])/;

export function extractLatLngFromPlusCode(url, isla) {
  if (!url) return null;
  const encontrado = String(url).match(OLC_EN_TEXTO);
  if (!encontrado) return null;
  let ruta = String(url);
  try {
    ruta = decodeURIComponent(ruta);
  } catch {
    // Si la URL trae un % suelto se busca el pueblo en el texto tal cual.
  }
  return decodificarPlusCode(
    `${encontrado[1]}+${encontrado[2]}`,
    referenciaDeIsla(isla, ruta)
  );
}

// 1c. Grados, minutos y segundos dentro del nombre del sitio.
//
// Cuando el negocio se dio de alta en Google por coordenadas y no por
// direccion, la ficha se llama con ellas y el link resuelto queda asi:
//
//   /maps/place/KachiTanta+-+Galapagos,+0°54'14.7"S+89°36'36.4"W,...
//   /data=!4m2!3m1!1s0x9000e96fd7df446f:0x32c9fd94fb77c81f!18m1!1e1
//
// No hay !3d!4d, ni @lat,lng, ni Plus Code: el unico sitio donde estan las
// coordenadas es el nombre. Son exactas, asi que se leen antes que el Plus
// Code, que ademas necesita adivinar la isla cuando viene recortado.
const DMS_EN_TEXTO =
  /(\d{1,3})\s*°\s*(\d{1,2})\s*['′]\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*["″])?\s*([NSEW])/gi;

export function extractLatLngFromDMS(texto) {
  if (!texto) return null;
  let contenido = String(texto);
  try {
    contenido = decodeURIComponent(contenido);
  } catch {
    // Si la URL trae un % suelto se busca en el texto tal cual.
  }

  let latitude = null;
  let longitude = null;

  for (const trozo of contenido.matchAll(DMS_EN_TEXTO)) {
    const grados = Number(trozo[1]);
    const minutos = Number(trozo[2]);
    // Los segundos pueden faltar, y con locale espanol llevan coma.
    const segundos = Number(String(trozo[3] ?? '0').replace(',', '.'));
    // 90°70' no es una coordenada: es otra cosa que se le parece.
    if (minutos >= 60 || segundos >= 60) continue;

    const hemisferio = trozo[4].toUpperCase();
    const valor = grados + minutos / 60 + segundos / 3600;
    const firmado = hemisferio === 'S' || hemisferio === 'W' ? -valor : valor;

    if (hemisferio === 'N' || hemisferio === 'S') {
      if (latitude === null && valor <= 90) latitude = firmado;
    } else if (longitude === null && valor <= 180) longitude = firmado;
  }

  if (latitude === null || longitude === null) return null;
  return { latitude: redondear(latitude), longitude: redondear(longitude) };
}

// 4. Función completa: acepta link corto o largo, cualquier plataforma.
// `isla` (opcional) es la isla elegida en el formulario; hace falta para los
// Plus Codes recortados (ver arriba).
export async function getCoordsFromGoogleMapsLink(texto, { isla } = {}) {
  if (!texto) return null;

  // Lo primero: quedarse solo con el enlace. Lo que llega puede ser el texto
  // que comparte la app de Maps, con el nombre del sitio delante.
  const url = extraerUrl(texto);
  if (!url) return null;

  const isShort =
    url.includes('maps.app.goo.gl') ||
    url.includes('goo.gl/maps');

  let finalUrl = url;

  if (isShort) {
    const resolved =
      Platform.OS === 'web'
        ? await resolveShortMapsUrlWeb(url)
        : await resolveShortMapsUrlNative(url);

    if (resolved) finalUrl = resolved;
  }

  return (
    extractLatLngFromGoogleMapsUrl(finalUrl) ||
    extractLatLngFromDMS(finalUrl) ||
    extractLatLngFromPlusCode(finalUrl, isla) ||
    // El texto que comparte la app a veces trae las coordenadas o el Plus
    // Code fuera del link.
    extractLatLngFromDMS(texto) ||
    extractLatLngFromPlusCode(texto, isla)
  );
}
