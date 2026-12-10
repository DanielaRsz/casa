import { z } from "zod";

/** Códigos de error de contracts/app-interfaces.md. */
export const ERROR_CODES = [
  "VALIDACION",
  "NO_AUTENTICADO",
  "PROHIBIDO",
  "CUENTA_INACTIVA",
  "PERFIL_INCOMPLETO",
  "SIN_DETECCION",
  "PRESUPUESTO_INSUFICIENTE",
  "EXCEDE_PRESUPUESTO",
  "IA_RESTRICCION",
  "IA_RESPUESTA_INVALIDA",
  "CUOTA_AGOTADA",
  "LIMITE_DIARIO",
  "IA_NO_DISPONIBLE",
  "PRIVACIDAD_IA",
  "NO_ENCONTRADO",
  "ERROR_INESPERADO",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** Mensajes en español, claros y accionables (constitución IV). Nunca trazas técnicas. */
export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  VALIDACION: "Revisa los datos marcados.",
  NO_AUTENTICADO: "Tu sesión terminó. Inicia sesión de nuevo.",
  PROHIBIDO: "No tienes permiso para esta acción.",
  CUENTA_INACTIVA: "Tu cuenta está desactivada. Contacta al administrador.",
  PERFIL_INCOMPLETO: "Completa tu presupuesto y número de personas para generar un menú.",
  SIN_DETECCION: "No detectamos productos claros. Toma otra foto o agrégalos a mano.",
  PRESUPUESTO_INSUFICIENTE: "Tu presupuesto no alcanza para 15 días.",
  EXCEDE_PRESUPUESTO: "Este cambio rebasaría tu presupuesto.",
  IA_RESTRICCION: "No logramos un menú que respete tus restricciones. Intenta de nuevo.",
  IA_RESPUESTA_INVALIDA: "La IA devolvió una respuesta incompleta. Intenta de nuevo.",
  CUOTA_AGOTADA: "Se alcanzó el límite gratuito de IA. Intenta más tarde.",
  LIMITE_DIARIO: "Llegaste al límite diario de uso de la IA. Vuelve mañana.",
  IA_NO_DISPONIBLE: "El servicio de IA no responde. Intenta en unos minutos.",
  PRIVACIDAD_IA:
    "Por privacidad no enviamos esta solicitud a la IA: incluía datos personales (por ejemplo, un nombre en un producto o en tus gustos). Revísalos e intenta de nuevo.",
  NO_ENCONTRADO: "No encontramos ese elemento.",
  ERROR_INESPERADO: "Algo salió mal. Intenta de nuevo.",
};

/** Estado HTTP de cada código cuando lo devuelve un Route Handler (contracts § Resultado común). */
export const HTTP_STATUS: Record<ErrorCode, number> = {
  VALIDACION: 400,
  NO_AUTENTICADO: 401,
  PROHIBIDO: 403,
  CUENTA_INACTIVA: 403,
  PERFIL_INCOMPLETO: 422,
  SIN_DETECCION: 422,
  PRESUPUESTO_INSUFICIENTE: 422,
  EXCEDE_PRESUPUESTO: 422,
  IA_RESTRICCION: 422,
  IA_RESPUESTA_INVALIDA: 422,
  CUOTA_AGOTADA: 429,
  LIMITE_DIARIO: 429,
  IA_NO_DISPONIBLE: 503,
  PRIVACIDAD_IA: 422,
  NO_ENCONTRADO: 404,
  ERROR_INESPERADO: 500,
};

export type FieldErrors = Record<string, string[] | undefined>;

export type ActionError = {
  code: ErrorCode;
  message: string;
  fieldErrors?: FieldErrors;
  faltanteCents?: number;
  overBudgetCents?: number;
};

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: ActionError };

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

/** Error tipado. `extra.message` sustituye el mensaje por defecto (por ejemplo, con un importe). */
export function fail<T = never>(
  code: ErrorCode,
  extra: Partial<Omit<ActionError, "code">> = {},
): ActionResult<T> {
  return { ok: false, error: { code, message: ERROR_MESSAGES[code], ...extra } };
}

/** Error de Zod → `VALIDACION` con los mensajes por campo. */
export function fromZodError<T = never>(error: z.ZodError): ActionResult<T> {
  const { fieldErrors } = z.flattenError(error);
  return fail("VALIDACION", { fieldErrors: fieldErrors as FieldErrors });
}
