export type DetectionKind = "refri" | "productos" | "ticket";

const COMMON = `Para cada producto devuelve:
- name: nombre en español de México, como se compra (p. ej. «Leche entera», «Jitomate»).
- normalized_name: el nombre en minúsculas, sin acentos y en singular (p. ej. «leche entera»).
- quantity y unit: unit es una de pieza, g, kg, ml, l, paquete.
- uncertain: true si el nombre, la cantidad o el precio no se leen con claridad; si no, false.
Si no hay ningún producto claro, devuelve items: [].
Responde solo con el JSON pedido.`;

/** Prompt de detección (FR-006, FR-007, FR-009). Nunca pide ni devuelve datos personales (FR-011). */
export function detectionPrompt(kind: DetectionKind, today: string): string {
  if (kind === "ticket") {
    return `Esta imagen es un recorte de un ticket de compra de un supermercado en México.
Extrae SOLO las líneas de producto con su precio. Ignora el encabezado, el pie, los totales, el
IVA, los datos de pago y de tarjeta, el RFC, las direcciones y cualquier nombre de persona: nunca
los devuelvas.

${COMMON}
- unit_price_cents: el precio por 1 unidad base (kg para g o kg, l para ml o l, pieza o paquete)
  en centavos de peso mexicano. Si la línea dice «2 x $18.50», quantity=2, unit=pieza y
  unit_price_cents=1850. Si el producto se vende por peso, calcula el precio por kg.
- expires_on: null.`;
  }
  const where =
    kind === "refri"
      ? `Esta foto es del interior de un refrigerador (o congelador) de un hogar en México. Revisa
cada repisa, los cajones de verduras y la puerta. Identifica los ingredientes disponibles: frutas,
verduras, carnes, lácteos, huevos, bebidas, salsas y sobras en recipientes (si se ve el contenido,
nómbralo, p. ej. «Frijoles cocidos»; si no se distingue, omítelo).`
      : "Identifica los alimentos y productos de despensa visibles en la foto.";
  return `${where} Hoy es ${today}.
Cuenta las piezas o estima el contenido por la etiqueta (p. ej. un litro de leche = 1 l; un
paquete de tortillas = 1 paquete; una docena de huevos = 12 pieza). No incluyas objetos que no
sean comida.

${COMMON}
- expires_on: caducidad en formato YYYY-MM-DD; si se ve impresa, úsala; si no, sugiere una
  razonable a partir de hoy según el tipo de producto (p. ej. jitomate unos 7 días, arroz unos
  365). null si no aplica.
- unit_price_cents: null.`;
}
