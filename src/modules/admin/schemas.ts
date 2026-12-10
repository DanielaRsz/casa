import { z } from "zod";

const userId = z.uuid({ error: "Usuario no válido." });

const email = z
  .string({ error: "Escribe el correo." })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "Escribe un correo válido." }));

/** Contraseña temporal: misma política que Supabase Auth (8 a 72, con letras y números). */
const tempPassword = z
  .string({ error: "Escribe una contraseña temporal." })
  .min(8, { error: "La contraseña temporal debe tener al menos 8 caracteres." })
  .max(72, { error: "La contraseña temporal debe tener como máximo 72 caracteres." })
  .regex(/\p{L}/u, { error: "La contraseña temporal debe incluir al menos una letra." })
  .regex(/\d/, { error: "La contraseña temporal debe incluir al menos un número." });

export const CreateUserSchema = z.object({ email, tempPassword });
export type CreateUserInput = z.infer<typeof CreateUserSchema>;

export const SetActiveSchema = z.object({
  userId,
  active: z.preprocess((value) => (value === "true" ? true : value === "false" ? false : value), z.boolean()),
});
export type SetActiveInput = z.infer<typeof SetActiveSchema>;

export const ResetPasswordSchema = z.object({ userId, tempPassword });
export type ResetPasswordInput = z.infer<typeof ResetPasswordSchema>;

/** Eliminar exige escribir el correo de la cuenta como confirmación. */
export const DeleteUserSchema = z.object({
  userId,
  email,
  confirmEmail: z.string({ error: "Escribe el correo para confirmar." }).trim().toLowerCase(),
}).refine((data) => data.email === data.confirmEmail, {
  path: ["confirmEmail"],
  error: "El correo no coincide.",
});
export type DeleteUserInput = z.infer<typeof DeleteUserSchema>;
