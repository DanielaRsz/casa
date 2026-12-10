import { HEALTH_CONDITIONS, CONDITION_RULES } from "@/modules/health/conditions";
import { normalizeName } from "@/core/normalize";
import { findTerm, foodTokens } from "@/modules/menu/lib/restrictions";

/**
 * Guardia de privacidad de los prompts (LIFE OS, Fase 0; constitución III).
 *
 * La capa gratuita de Gemini permite al proveedor usar lo que se le envía. Por eso un prompt
 * NUNCA debe llevar nombres, correos, padecimientos, alergias, restricciones médicas ni datos
 * corporales. Los constructores de prompts ya no reciben esos datos (la primera barrera); esta
 * guardia es la segunda: revisa el texto final justo antes de enviarlo y, si encuentra algo,
 * la llamada no sale del servidor.
 *
 * Alimentos restringidos (p. ej. «cacahuate», «maní», «queso» en un hogar sin lácteos): se
 * busca cualquiera de ellos usado como INSTRUCCIÓN («sin cacahuate», «evita el maní», «no uses
 * queso», «nada de leche»). Así una alergia registrada como una sola palabra tampoco puede salir
 * como restricción. Un alimento mencionado sin instrucción (p. ej. en el texto fijo del prompt)
 * no revela nada; además, las rutas quitan esos alimentos de las listas dinámicas que envían
 * (alacena, precios, gustos, nombres de recetas), y lo comprueban sus pruebas.
 */

/** Datos privados del hogar que no deben aparecer en ningún prompt. */
export type SensitiveContext = {
  /** Nombres de los integrantes (frase completa normalizada). */
  names: readonly string[];
  /** Frases de alergias y restricciones tal como las escribió el usuario (2 palabras o más). */
  phrases: readonly string[];
  /**
   * Alimentos que bloquean las alergias, restricciones y padecimientos (normalizados, con sus
   * equivalencias). No pueden aparecer como instrucción de evitarlos.
   */
  foods?: readonly string[];
};

export type PrivacyLeakCategory = "nombre" | "correo" | "salud" | "restriccion" | "instruccion" | "corporal";
export type PrivacyLeak = { category: PrivacyLeakCategory; term: string };

export const EMPTY_SENSITIVE_CONTEXT: SensitiveContext = { names: [], phrases: [], foods: [] };

/** Vocabulario médico que ningún prompt necesita. */
const HEALTH_VOCABULARY = [
  "padecimiento", "padecimientos", "diagnostico", "diagnosticos", "alergia", "alergias", "alergico", "alergica",
  "intolerancia", "intolerante", "enfermedad", "medicamento", "medicamentos", "celiaco", "celiaca", "diabetico",
  "diabetica", "hipertenso", "hipertensa", "embarazo", "embarazada", "prohibidos por salud",
];

/** Nombre, clave y sinónimos de cada padecimiento del catálogo. */
const CONDITION_TERMS = [
  ...HEALTH_CONDITIONS.map((condition) => normalizeName(condition.replaceAll("-", " "))),
  ...HEALTH_CONDITIONS.map((condition) => normalizeName(CONDITION_RULES[condition].label)),
  "diabetes", "hipotiroidismo", "hipertension", "colesterol", "gastritis", "reflujo", "anemia", "acido urico",
  "resistencia a la insulina", "colon irritable", "colitis",
];

const BODY_PATTERNS: { pattern: RegExp; term: string }[] = [
  { pattern: /\b\d{1,3}\s*anos?\b/i, term: "edad" },
  { pattern: /\b\d{2,3}(?:[.,]\d)?\s*cm\b/i, term: "altura" },
  { pattern: /\b(imc|indice de masa corporal|complexion)\b/i, term: "complexión o IMC" },
  { pattern: /\bkcal\s*\/\s*dia\b/i, term: "meta diaria" },
  { pattern: /\b(mujer|hombre|masculino|femenino)\b/i, term: "sexo" },
];

/**
 * Palabras que convierten la mención de un alimento en una instrucción de evitarlo. Se buscan
 * hasta `INSTRUCTION_WINDOW` palabras antes del alimento, dentro de la misma oración.
 */
const AVOID_CUES = new Set(
  [
    "sin", "no", "ni", "nada", "nunca", "jamas", "evita", "evitar", "evite", "eviten", "evitando", "excluye",
    "excluir", "excluya", "excluyendo", "prohibido", "prohibida", "libre", "libres", "cuidado", "avoid", "without",
    "exclude", "free",
  ].map((cue) => normalizeName(cue)),
);
/** Palabras que cierran la instrucción: lo que sigue es una excepción («no agregues nada salvo sal»). */
const CUE_STOPS = new Set(["salvo", "excepto", "ademas", "solo", "pero", "except"].map((stop) => normalizeName(stop)));
const INSTRUCTION_WINDOW = 6;

/** Alimentos restringidos que el texto usa como instrucción de evitarlos. */
function avoidInstructions(text: string, foods: readonly string[]): string[] {
  const found = new Set<string>();
  for (const sentence of text.split(/[.!?;\n¿¡]+/u)) {
    const words = foodTokens(sentence);
    for (const food of foods) {
      for (const position of findTerm(words, food)) {
        for (let back = position - 1; back >= Math.max(0, position - INSTRUCTION_WINDOW); back -= 1) {
          const word = words[back] ?? "";
          if (CUE_STOPS.has(word)) break;
          if (AVOID_CUES.has(word)) {
            found.add(food);
            break;
          }
        }
      }
    }
  }
  return [...found];
}

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

/** Palabras normalizadas (sin acentos, signos ni plurales) para comparar frases completas. */
function tokens(raw: string): string[] {
  return normalizeName(raw.replace(/[^\p{L}\p{N}]+/gu, " ")).split(" ").filter(Boolean);
}

/** Texto en minúsculas y sin acentos, para los patrones corporales. */
function plain(raw: string): string {
  return raw.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** ¿`phrase` aparece como palabras completas dentro de `words`? */
function containsPhrase(words: readonly string[], phrase: string): boolean {
  const target = tokens(phrase);
  if (target.length === 0) {
    return false;
  }
  for (let start = 0; start + target.length <= words.length; start += 1) {
    if (target.every((word, offset) => words[start + offset] === word)) {
      return true;
    }
  }
  return false;
}

/** Busca datos privados en un texto que se enviaría a la IA. Devuelve [] si no hay ninguno. */
export function findPrivacyLeaks(text: string, context: SensitiveContext = EMPTY_SENSITIVE_CONTEXT): PrivacyLeak[] {
  const leaks: PrivacyLeak[] = [];
  if (EMAIL_PATTERN.test(text)) {
    leaks.push({ category: "correo", term: "correo electrónico" });
  }
  const words = tokens(text);
  const flat = plain(text);

  for (const term of new Set([...HEALTH_VOCABULARY, ...CONDITION_TERMS])) {
    if (containsPhrase(words, term)) {
      leaks.push({ category: "salud", term });
    }
  }
  for (const { pattern, term } of BODY_PATTERNS) {
    if (pattern.test(flat)) {
      leaks.push({ category: "corporal", term });
    }
  }
  for (const name of context.names) {
    if (containsPhrase(words, name)) {
      leaks.push({ category: "nombre", term: name });
    }
  }
  for (const phrase of context.phrases) {
    if (containsPhrase(words, phrase)) {
      leaks.push({ category: "restriccion", term: phrase });
    }
  }
  for (const food of avoidInstructions(text, context.foods ?? [])) {
    leaks.push({ category: "instruccion", term: food });
  }
  return leaks;
}

/** Nombres que no identifican a nadie: «Persona 1», «Persona 2»… (los que crea la app por defecto). */
const GENERIC_NAME = /^persona \d+$/;

/**
 * Arma el contexto sensible a partir de los nombres, las restricciones escritas por el usuario y
 * los alimentos que bloquean (`medicalBlocked`).
 */
export function buildSensitiveContext(
  names: readonly string[],
  restrictions: readonly string[],
  foods: readonly string[] = [],
): SensitiveContext {
  const join = (raw: string) => tokens(raw).join(" ");
  const cleanNames = [...new Set(names.map(join))].filter((name) => name.length >= 2 && !GENERIC_NAME.test(name));
  const phrases = [...new Set(restrictions.map(join))].filter((phrase) => phrase.split(" ").length >= 2);
  return { names: cleanNames, phrases, foods: [...new Set(foods.map(join))].filter(Boolean) };
}
