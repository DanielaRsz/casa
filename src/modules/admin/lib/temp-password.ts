// Sin caracteres ambiguos (0/O, 1/l/I) para dictarla o copiarla a mano sin errores.
const LETTERS = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const ALL = LETTERS + DIGITS;

function pick(alphabet: string, random: number): string {
  return alphabet[random % alphabet.length] ?? "a";
}

/** Contraseña temporal aleatoria de 12 caracteres, con al menos una letra y un número. */
export function generateTempPassword(length = 12): string {
  const random = new Uint32Array(length);
  crypto.getRandomValues(random);
  const chars = Array.from(random, (value) => pick(ALL, value));
  // Garantiza la política de Supabase (letras y números) en posiciones aleatorias.
  const [a = 0, b = 0, c = 0, d = 1] = Array.from(crypto.getRandomValues(new Uint32Array(4)));
  const letterAt = a % length;
  const digitAt = (letterAt + 1 + (b % (length - 1))) % length;
  chars[letterAt] = pick(LETTERS, c);
  chars[digitAt] = pick(DIGITS, d);
  return chars.join("");
}
