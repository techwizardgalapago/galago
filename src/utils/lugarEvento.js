// src/utils/lugarEvento.js
//
// El lugar de un evento puede ser:
//   - un Venue de la lista: un negocio de cualquier dueno o un lugar publico
//     (un Venue con `negocio = false`, como un parque), de la isla elegida;
//   - un lugar escrito a mano, cuando no esta en la lista: la casa de alguien,
//     "entre tal y tal calle", la salida de una carrera. Se guarda solo en el
//     evento (`lugarNombre`, `lugarDireccion`, `lugarMapsUrl`, coordenadas).
//
// Quien organiza va aparte del lugar:
//   - un negocio, en `eventOrganizerVenueID`;
//   - o una persona, cuando el evento se crea sin negocio: su usuario va en
//     `eventUsers` y el backend lo marca `sinRevisar` para que GalaGO lo mire.
// Antes lugar y organizador eran el mismo `eventVenueID`, asi que los eventos
// viejos no tienen organizador: se toma su lugar, que entonces siempre era el
// negocio.
import { extraerUrl, getCoordsFromGoogleMapsLink } from './maps';
import { parseAttachmentImages } from '../features/attachments/images';

// Las opciones del single select `islaEvento` de Airtable. En Venues la isla
// (`venueLocation`) lleva "Isla" delante; se comparan sin eso.
export const ISLAS_EVENTO = ['San Cristóbal', 'Isabela', 'Santa Cruz'];

// Valor del selector de lugar cuando se escribe a mano.
export const LUGAR_A_MANO = '__a_mano__';

// Valor del selector "Organiza" cuando el evento se crea sin negocio.
export const ORGANIZA_PERSONA = '__persona__';

export const normalizar = (texto) =>
  String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

// Airtable da los enlaces y los lookups en lista; SQLite los guarda sueltos.
export const primero = (valor) =>
  Array.isArray(valor) ? valor[0] ?? null : valor ?? null;

// "Isla San Cristóbal" -> "San Cristóbal". Vale para `venueLocation` y para
// el lookup `eventIslandLocation`. Si no reconoce la isla devuelve ''.
export const islaDesdeTexto = (texto) => {
  const t = normalizar(primero(texto));
  if (!t) return '';
  return ISLAS_EVENTO.find((isla) => t.includes(normalizar(isla))) || '';
};

export const venueEnIsla = (venue, isla) =>
  !!isla && islaDesdeTexto(venue?.venueLocation) === isla;

// La persona que organiza, si el evento se creo sin negocio.
export const personaDelEvento = (evento) => primero(evento?.eventUsers) || null;

// El negocio que organiza. Un evento de una persona no tiene, aunque se
// celebre en un bar: sin esta comprobacion el bar pasaria por organizador.
export const organizadorDelEvento = (evento) => {
  const negocio = primero(evento?.eventOrganizerVenueID);
  if (negocio) return negocio;
  if (personaDelEvento(evento)) return null;
  return primero(evento?.eventVenueID) || null;
};

// Si el evento es de esta persona: lo organiza ella o uno de sus negocios.
export const esEventoMio = (evento, { userID, venueIDs = [] } = {}) => {
  const persona = personaDelEvento(evento);
  if (persona) return !!userID && persona === userID;
  return venueIDs.includes(organizadorDelEvento(evento));
};

// Estado del formulario para un evento nuevo. Si se llega desde la ficha de
// un negocio, ese negocio organiza y es el lugar, que es lo de siempre. Quien
// no tiene negocios solo puede organizarlo como persona.
export const lugarInicial = ({ preselectedVenueID, myVenues = [] } = {}) => {
  const preseleccionado = myVenues.find((v) => v.venueID === preselectedVenueID);
  const organizador = preseleccionado || (myVenues.length === 1 ? myVenues[0] : null);
  return {
    isla: islaDesdeTexto(organizador?.venueLocation) || ISLAS_EVENTO[0],
    organizadorID: organizador?.venueID || (myVenues.length ? '' : ORGANIZA_PERSONA),
    venueID: preseleccionado?.venueID || '',
    nombre: '',
    direccion: '',
    mapsUrl: '',
  };
};

// Estado del formulario a partir de un evento ya guardado.
export const lugarDesdeEvento = (evento, venues = []) => {
  const venueID = primero(evento?.eventVenueID) || '';
  const aMano = !venueID && !!evento?.lugarNombre;
  const venue = venues.find((v) => v.venueID === venueID);
  return {
    isla:
      primero(evento?.islaEvento) ||
      islaDesdeTexto(venue?.venueLocation) ||
      islaDesdeTexto(evento?.eventIslandLocation) ||
      ISLAS_EVENTO[0],
    organizadorID:
      organizadorDelEvento(evento) || (personaDelEvento(evento) ? ORGANIZA_PERSONA : ''),
    venueID: aMano ? LUGAR_A_MANO : venueID,
    nombre: aMano ? evento.lugarNombre || '' : '',
    direccion: aMano ? evento.lugarDireccion || '' : '',
    mapsUrl: aMano ? evento.lugarMapsUrl || '' : '',
  };
};

// Primer error del lugar, o '' si esta bien.
export const validarLugar = (lugar) => {
  if (!lugar?.organizadorID) return 'Elige quién organiza el evento';
  if (!lugar.isla) return 'Selecciona la isla del evento';
  if (!lugar.venueID) return 'Selecciona el lugar del evento';
  if (lugar.venueID === LUGAR_A_MANO) {
    if (lugar.nombre.trim().length < 3) return 'Escribe el nombre del lugar';
    if (lugar.direccion.trim().length < 3) return 'Escribe la dirección del lugar';
    const enlace = extraerUrl(lugar.mapsUrl);
    if (enlace && !/^https?:\/\//i.test(enlace)) {
      return 'El enlace de Google Maps no es válido';
    }
  }
  return '';
};

// Campos para la API. Al editar (`limpiar`) se vacia lo del lugar que se deja:
// el enlace con [] y los textos con null, que es como Airtable los borra. Al
// crear no se manda nada vacio. `userID` es quien rellena el formulario: hace
// falta cuando organiza como persona.
export const camposDelLugar = async (lugar, { limpiar = false, userID } = {}) => {
  let campos;
  if (lugar.organizadorID === ORGANIZA_PERSONA) {
    if (!userID) throw new Error('Inicia sesión para crear el evento');
    campos = {
      eventUsers: [userID],
      ...(limpiar ? { eventOrganizerVenueID: [] } : {}),
    };
  } else {
    campos = {
      eventOrganizerVenueID: [lugar.organizadorID],
      ...(limpiar ? { eventUsers: [] } : {}),
    };
  }
  const sinLugarAMano = {
    islaEvento: null,
    lugarNombre: null,
    lugarDireccion: null,
    lugarMapsUrl: null,
    lugarLatitud: null,
    lugarLongitud: null,
  };

  if (lugar.venueID !== LUGAR_A_MANO) {
    return { ...campos, eventVenueID: [lugar.venueID], ...(limpiar ? sinLugarAMano : {}) };
  }

  const aMano = {
    ...campos,
    ...(limpiar ? { ...sinLugarAMano, eventVenueID: [] } : {}),
    islaEvento: lugar.isla,
    lugarNombre: lugar.nombre.trim(),
    lugarDireccion: lugar.direccion.trim(),
  };

  const enlace = extraerUrl(lugar.mapsUrl);
  if (enlace) {
    aMano.lugarMapsUrl = enlace;
    // El enlace es opcional y sirve aunque no se lean las coordenadas (se
    // abre en Maps), asi que un enlace que no se entiende no frena el evento.
    try {
      const coords = await getCoordsFromGoogleMapsLink(enlace, { isla: lugar.isla });
      if (coords && Number.isFinite(coords.latitude) && Number.isFinite(coords.longitude)) {
        aMano.lugarLatitud = coords.latitude;
        aMano.lugarLongitud = coords.longitude;
      }
    } catch (e) {
      console.warn('No se pudieron leer las coordenadas del enlace:', e?.message || e);
    }
  }
  return aMano;
};

const numero = (v) => {
  const n = typeof v === 'number' ? v : Number(primero(v));
  return v == null || v === '' || !Number.isFinite(n) ? null : n;
};

// A donde lleva en Google Maps tocar el lugar en la ficha de un evento. En
// orden de precision:
//   1. el link de Maps que pego quien escribio el lugar a mano: es el pin del
//      sitio exacto, con su nombre;
//   2. las coordenadas, del lugar a mano o del Venue de la lista;
//   3. una busqueda con el nombre, la direccion y la isla.
// `venue` es el Venue enlazado, si se tiene a mano. Devuelve '' si no hay
// nada con que buscar.
export const urlDeMapsDelEvento = (evento, venue = null) => {
  if (!evento) return '';
  const aMano = !primero(evento.eventVenueID) && !!evento.lugarNombre;

  if (aMano && evento.lugarMapsUrl) {
    const enlace = extraerUrl(evento.lugarMapsUrl);
    if (/^https?:\/\//i.test(enlace)) return enlace;
  }

  const lat = aMano ? numero(evento.lugarLatitud) : numero(venue?.latitude);
  const lng = aMano
    ? numero(evento.lugarLongitud)
    : numero(venue?.longitude ?? venue?.longitud);
  if (lat != null && lng != null) {
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  }

  const partes = [
    primero(evento.eventVenueName) || evento.lugarNombre,
    primero(evento.direccionVenues) || evento.lugarDireccion,
    primero(evento.eventIslandLocation),
  ]
    .map((p) => String(p ?? '').trim())
    .filter(Boolean);
  if (!partes.length) return '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    [...partes, 'Galápagos'].join(', ')
  )}`;
};

// Lo que se guarda en `organizador` y se ve como "Organiza" en la ficha: el
// nombre del negocio o, si se crea sin negocio, el de la persona.
export const nombreDelOrganizador = (lugar, { myVenues = [], nombrePersona = '' } = {}) => {
  const nombre =
    lugar?.organizadorID === ORGANIZA_PERSONA
      ? nombrePersona
      : myVenues.find((v) => v.venueID === lugar?.organizadorID)?.venueName;
  return String(nombre ?? '').trim() || undefined;
};

// La imagen del circulo de arriba en la ficha del evento: quien lo organiza.
//   - un negocio: su primera foto, que es su portada y hace de logo (los
//     Venues no tienen campo de logo);
//   - una persona: su gosito. El evento lo trae en `avatarOrganizador`, un
//     lookup de Airtable de `eventUsers` -> `userAvatar`. Sin el, el gosito
//     por defecto.
// Si el negocio no tiene fotos o no se tiene a mano, la portada del evento.
// Devuelve { uri } para una foto, { gosito } con la clave del avatar, o null.
export const imagenDelOrganizador = (evento, venues = []) => {
  if (!evento) return null;
  if (personaDelEvento(evento)) {
    return { gosito: String(primero(evento.avatarOrganizador) ?? '').trim() };
  }
  const negocioID = organizadorDelEvento(evento);
  const negocio = negocioID ? venues.find((v) => v?.venueID === negocioID) : null;
  const logo = parseAttachmentImages(negocio?.venueImage)[0]?.url;
  if (logo) return { uri: logo };
  const portada = parseAttachmentImages(evento.eventImage)[0]?.url;
  return portada ? { uri: portada } : null;
};
