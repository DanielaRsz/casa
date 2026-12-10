const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Centavos → texto en pesos mexicanos, por ejemplo 150000 → "$1,500.00". */
export function formatMXN(cents: number): string {
  return mxn.format(cents / 100);
}

// "1500", "1,500", "$1,500.50" o "99.9"; nunca coma decimal ni más de 2 decimales.
const MXN_PATTERN = /^\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/;

/**
 * Texto o número capturado por el usuario → centavos enteros.
 * Devuelve null si no es un importe válido o si no es mayor que cero.
 */
export function parseMXNToCents(input: string | number): number | null {
  if (typeof input === "number") {
    if (!Number.isFinite(input)) {
      return null;
    }
    const cents = Math.round(input * 100);
    return cents > 0 ? cents : null;
  }

  const match = MXN_PATTERN.exec(input.trim());
  if (!match) {
    return null;
  }
  const pesos = Number((match[1] ?? "").replaceAll(",", ""));
  const centavos = Number((match[2] ?? "").padEnd(2, "0"));
  const cents = pesos * 100 + centavos;
  return cents > 0 ? cents : null;
}
