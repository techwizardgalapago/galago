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
