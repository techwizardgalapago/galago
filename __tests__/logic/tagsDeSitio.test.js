import {
  TAGS_DE_SITIO,
  sitioCasaConTag,
  sitioCasaConTags,
} from "../../src/features/touristSites/tagsDeSitio";

const tag = (label) => TAGS_DE_SITIO.find((t) => t.label === label);

describe("tags de los sitios turisticos", () => {
  it("son los cinco del filtro, en orden", () => {
    expect(TAGS_DE_SITIO.map((t) => t.label)).toEqual([
      "Senderismo",
      "Snorkel",
      "Playa",
      "Fauna y flora",
      "Educativo",
    ]);
  });

  it("casa por las etiquetas de Airtable, con o sin '#' y sin importar mayusculas", () => {
    expect(sitioCasaConTag({ siteTags: ["#snorkel"] }, tag("Snorkel"))).toBe(true);
    expect(sitioCasaConTag({ siteTags: ["Snorkel"] }, tag("Snorkel"))).toBe(true);
    expect(sitioCasaConTag({ siteTags: ["#buceo"] }, tag("Snorkel"))).toBe(false);
  });

  it("un tag acepta varias etiquetas", () => {
    expect(sitioCasaConTag({ siteTags: ["#fauna"] }, tag("Fauna y flora"))).toBe(true);
    expect(sitioCasaConTag({ siteTags: ["#flora"] }, tag("Fauna y flora"))).toBe(true);
    expect(sitioCasaConTag({ siteTags: ["#historia"] }, tag("Educativo"))).toBe(true);
    expect(sitioCasaConTag({ siteTags: ["#educativo"] }, tag("Educativo"))).toBe(true);
  });

  it("casa por el tipo de sitio cuando ya lo implica", () => {
    expect(sitioCasaConTag({ siteCategory: "Playa" }, tag("Playa"))).toBe(true);
    expect(sitioCasaConTag({ siteCategory: "Sendero" }, tag("Senderismo"))).toBe(true);
    expect(sitioCasaConTag({ siteCategory: "Reserva" }, tag("Fauna y flora"))).toBe(true);
    expect(sitioCasaConTag({ siteCategory: "Mirador" }, tag("Playa"))).toBe(false);
    expect(sitioCasaConTag({}, tag("Playa"))).toBe(false);
  });

  it("sin tags no filtra; con varios basta con uno", () => {
    const tortugaBay = { siteCategory: "Playa", siteTags: ["#fauna", "#snorkel"] };
    const mirador = { siteCategory: "Mirador", siteTags: [] };
    expect(sitioCasaConTags(mirador, [])).toBe(true);
    expect(sitioCasaConTags(tortugaBay, [tag("Senderismo"), tag("Snorkel")])).toBe(true);
    expect(sitioCasaConTags(mirador, [tag("Senderismo"), tag("Snorkel")])).toBe(false);
  });
});
