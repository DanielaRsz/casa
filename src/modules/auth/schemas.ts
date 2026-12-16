import { z } from "zod";

const email = z
  .string({ error: "Escribe tu correo." })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "Escribe un correo válido." }));

const password = z
  .string({ error: "Escribe tu contraseña." })
  .min(8, { error: "La contraseña debe tener al menos 8 caracteres." })
  .max(72, { error: "La contraseña debe tener como máximo 72 caracteres." });

export const SignInSchema = z.object({ email, password });
export type SignInInput = z.infer<typeof SignInSchema>;

/** Misma política que Supabase Auth (`password_requirements = letters_digits`). */
export const ChangePasswordSchema = z
  .object({
    password: password
      .regex(/\p{L}/u, { error: "La contraseña debe incluir al menos una letra." })
      .regex(/\d/, { error: "La contraseña debe incluir al menos un número." }),
    confirm: z.string({ error: "Confirma tu contraseña." }),
  })
  .refine((data) => data.password === data.confirm, {
    path: ["confirm"],
    error: "Las contraseñas no coinciden.",
  });
export type ChangePasswordInput = z.infer<typeof ChangePasswordSchema>;

/** Registro público (D9): correo y contraseña con la misma política que el cambio de contraseña. */
export const SignUpSchema = z
  .object({
    email,
    password: password
      .regex(/\p{L}/u, { error: "La contraseña debe incluir al menos una letra." })
      .regex(/\d/, { error: "La contraseña debe incluir al menos un número." }),
    confirm: z.string({ error: "Confirma tu contraseña." }),
  })
  .refine((data) => data.password === data.confirm, {
    path: ["confirm"],
    error: "Las contraseñas no coinciden.",
  });
export type SignUpInput = z.infer<typeof SignUpSchema>;
