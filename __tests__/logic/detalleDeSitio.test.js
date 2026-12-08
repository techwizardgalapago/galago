import { formatearTiempoMinimo, lineasDeTexto } from "../../src/features/touristSites/detalleDeSitio";

describe("formatearTiempoMinimo", () => {
  it("convierte los segundos de Airtable en horas y minutos", () => {
    expect(formatearTiempoMinimo(5400)).toBe("1 h 30 min");
    expect(formatearTiempoMinimo(7200)).toBe("2 h");
    expect(formatearTiempoMinimo(2700)).toBe("45 min");
  });

  it("no muestra nada si el campo esta vacio o en cero", () => {
    expect(formatearTiempoMinimo(undefined)).toBeNull();
    expect(formatearTiempoMinimo(null)).toBeNull();
    expect(formatearTiempoMinimo(0)).toBeNull();
    expect(formatearTiempoMinimo("abc")).toBeNull();
  });
});

describe("lineasDeTexto", () => {
  it("separa por lineas, quita vacias y viñetas escritas a mano", () => {
    expect(lineasDeTexto("- Lobos marinos\n\n• Iguanas \n* Piqueros\nTortugas")).toEqual([
      "Lobos marinos",
      "Iguanas",
      "Piqueros",
      "Tortugas",
    ]);
  });

  it("devuelve una lista vacia sin texto", () => {
    expect(lineasDeTexto(undefined)).toEqual([]);
    expect(lineasDeTexto("")).toEqual([]);
  });
});
