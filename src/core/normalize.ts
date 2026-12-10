/**
 * Clave normalizada de un producto: minúsculas, sin acentos, espacios colapsados y plurales
 * simples en singular. Permite reconocer "Huevos", "huevo" y "HUEVO" como el mismo producto en
 * fotos, alacena, precios recordados y listas de compras.
 */
export function normalizeName(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0)
    .map(singularize)
    .join(" ");
}

/** Singular aproximado en español; solo afecta palabras de 4 letras o más. */
function singularize(word: string): string {
  if (word.length < 4 || !word.endsWith("s")) {
    return word;
  }
  // nueces → nuez, peces → pez
  if (word.endsWith("ces")) {
    return `${word.slice(0, -3)}z`;
  }
  if (word.endsWith("es")) {
    const stem = word.slice(0, -2);
    const last = stem.at(-1) ?? "";
    // limones → limon, flores → flor, redes → red, relojes → reloj
    if ("nrdj".includes(last)) {
      return stem;
    }
    // frijoles → frijol, nopales → nopal; pero chiles → chile
    if (last === "l" && stem.at(-2) !== "i") {
      return stem;
    }
  }
  // tomates → tomate, huevos → huevo, chiles → chile
  return word.slice(0, -1);
}
