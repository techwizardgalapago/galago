// Motivos de viaje del perfil. El `valor` es lo que se guarda y tiene que
// coincidir con las opciones del multiple select `reasonForTravel` de Airtable,
// que estan en ingles; lo que ve la persona es la traduccion.
import { IDIOMA_APP } from "../idioma";

export const MOTIVOS_VIAJE = [
  { valor: "Holidays & Leisure", es: "Vacaciones y ocio" },
  { valor: "Scientific Research", es: "Investigación científica" },
  { valor: "Conservation & Environmental Management", es: "Conservación y gestión ambiental" },
  { valor: "Educational Programs", es: "Programas educativos" },
  { valor: "Tourism Industry Work", es: "Trabajo en turismo" },
  { valor: "Volunteer & Nonprofit Work", es: "Voluntariado y ONG" },
  { valor: "Arts & Cultural Projects", es: "Proyectos artísticos y culturales" },
  { valor: "Local Resident", es: "Residente local" },
];

// Opciones para el Select: se ve la traduccion, se guarda el valor. En
// ingles el valor ya es el texto.
export const opcionesDeMotivo = (idioma = IDIOMA_APP) =>
  MOTIVOS_VIAJE.map((m) => ({ label: m[idioma] || m.valor, value: m.valor }));

export const nombreDeMotivo = (valor, idioma = IDIOMA_APP) => {
  const motivo = MOTIVOS_VIAJE.find((m) => m.valor === valor);
  return motivo?.[idioma] || valor || "";
};
