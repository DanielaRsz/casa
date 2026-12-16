import { z } from "zod";

/** Validación de las acciones de Body Architect (la base vuelve a validar en las RPC). */

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const isoDate = (label: string) =>
  z
    .string({ error: `Elige ${label}.` })
    .trim()
    .regex(ISO_DATE, { error: `Elige ${label}.` })
    .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), { error: `Elige ${label} válida.` });

/** Peso en kg: acepta número o texto con coma o punto; 10 a 300, a un decimal. */
export const weightKg = z
  .union([z.number(), z.string()], { error: "Escribe el peso en kg." })
  .transform((value, ctx) => {
    const number = typeof value === "number" ? value : Number(value.trim().replace(",", "."));
    if ((typeof value === "string" && value.trim() === "") || !Number.isFinite(number) || number < 10 || number > 300) {
      ctx.addIssue({ code: "custom", message: "Escribe un peso entre 10 y 300 kg." });
      return z.NEVER;
    }
    return Math.round(number * 10) / 10;
  });

export const SubjectIdSchema = z.uuid({ error: "Integrante no válido." });

/** Registrar peso. `today` es el «hoy» de la Ciudad de México (no se aceptan fechas futuras). */
export function logWeightSchema(today: string) {
  return z.object({
    subjectId: SubjectIdSchema,
    measuredOn: isoDate("la fecha")
      .refine((value) => value <= today, { error: "La fecha no puede ser futura." })
      .refine((value) => value >= "2000-01-01", { error: "La fecha es demasiado antigua." }),
    weightKg,
    note: z
      .string()
      .trim()
      .max(140, { error: "La nota debe tener como máximo 140 caracteres." })
      .optional()
      .transform((value) => (value ? value : null)),
  });
}

export const DeleteMeasurementSchema = z.object({ id: z.uuid({ error: "Registro no válido." }) });

/** Fijar la meta de peso (o quitarla con `weightKg: null`). La fecha límite es opcional y futura. */
export function bodyGoalSchema(today: string) {
  return z.object({
    subjectId: SubjectIdSchema,
    weightKg: weightKg.nullable(),
    targetOn: z
      .union([isoDate("la fecha límite"), z.literal(""), z.null()])
      .optional()
      .transform((value) => (value ? value : null))
      .refine((value) => value === null || value > today, { error: "La fecha límite debe ser posterior a hoy." }),
  });
}

export type LogWeightInput = z.input<ReturnType<typeof logWeightSchema>>;
export type BodyGoalInput = z.input<ReturnType<typeof bodyGoalSchema>>;

/** Errores de las RPC → mensaje en español. */
export const BODY_RPC_ERRORS: Record<string, string> = {
  SUJETO_AJENO: "No tienes acceso a los datos de este integrante.",
  REGISTRO_NO_ENCONTRADO: "No encontramos ese registro.",
  FECHA_INVALIDA: "Revisa la fecha.",
  PESO_INVALIDO: "Escribe un peso entre 10 y 300 kg.",
  NOTA_INVALIDA: "La nota debe tener como máximo 140 caracteres.",
  FICHA_NO_ENCONTRADA: "Primero guarda los datos de este integrante en Perfil.",
  META_SOLO_ADULTOS: "La meta de peso es solo para adultos (18 años o más) con la edad registrada en Perfil.",
  SIN_PESO: "Registra primero el peso actual.",
};

/** Código de error de una RPC de Body Architect, si es uno conocido. */
export function bodyRpcError(message: string | undefined): string | null {
  if (!message) return null;
  return Object.keys(BODY_RPC_ERRORS).find((code) => message.includes(code)) ?? null;
}
