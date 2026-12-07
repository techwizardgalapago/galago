// Tocar una foto de una ficha la abre entera, a pantalla completa.

import { render, screen, fireEvent } from "@testing-library/react-native";

import PhotoCarousel from "../../src/components/PhotoCarousel";
import VisorDeFotos from "../../src/components/VisorDeFotos";

jest.mock("../../src/utils/imageCache", () => ({
  cacheImage: jest.fn(() => Promise.resolve(null)),
  getCachedUri: jest.fn(() => null),
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

// jest-expo simula Image.getSize a la antigua (con callback) y RN 0.79 lo
// llama esperando una promesa; aqui se simula directamente.
beforeEach(() => {
  jest
    .spyOn(require("react-native").Image, "getSize")
    .mockImplementation((_url, ok) => ok(320, 240));
});
afterEach(() => jest.restoreAllMocks());

const FOTOS = [
  { url: "https://cdn/1.jpg", filename: "1.jpg" },
  { url: "https://cdn/2.jpg", filename: "2.jpg" },
  { url: "https://cdn/3.jpg", filename: "3.jpg" },
];

describe("visor de fotos", () => {
  it("el carrusel abre la foto tocada y la X la cierra", () => {
    render(<PhotoCarousel images={FOTOS} />);
    expect(screen.queryByLabelText("Cerrar")).toBeNull();

    fireEvent.press(screen.getByLabelText("Ver foto 2 completa"));
    expect(screen.getByText("2 / 3")).toBeTruthy();

    fireEvent.press(screen.getByLabelText("Cerrar"));
    expect(screen.queryByText("2 / 3")).toBeNull();
  });

  it("las flechas pasan de foto y dan la vuelta", () => {
    render(<VisorDeFotos visible fotos={FOTOS.map((f) => f.url)} inicial={2} onClose={() => {}} />);
    expect(screen.getByText("3 / 3")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Foto siguiente"));
    expect(screen.getByText("1 / 3")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Foto anterior"));
    expect(screen.getByText("3 / 3")).toBeTruthy();
  });

  it("con una sola foto no hay contador ni flechas", () => {
    render(<VisorDeFotos visible fotos={["https://cdn/1.jpg"]} onClose={() => {}} />);
    expect(screen.queryByText("1 / 1")).toBeNull();
    expect(screen.queryByLabelText("Foto siguiente")).toBeNull();
    expect(screen.getByLabelText("Cerrar")).toBeTruthy();
  });
});

describe("fondo de las fotos sin fondo", () => {
  const { Image } = require("react-native");

  it("pone un recuadro blanco del tamano en que se ve la foto", () => {
    // Una foto apaisada 2000x1000 en una pantalla de 750x1334 (la de jest).
    jest
      .spyOn(Image, "getSize")
      .mockImplementation((_url, ok) => ok(2000, 1000));
    render(<VisorDeFotos visible fotos={["https://cdn/logo.png"]} onClose={() => {}} />);

    const caja = screen.getByTestId("foto-ajustada");
    const estilo = Array.isArray(caja.props.style)
      ? Object.assign({}, ...caja.props.style)
      : caja.props.style;
    expect(estilo.backgroundColor).toBe("#FFFFFF");
    // Cabe de ancho: ocupa todo el ancho y la mitad de eso de alto.
    expect(estilo.height).toBeCloseTo(estilo.width / 2);
  });
});
