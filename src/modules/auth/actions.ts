"use server";

import { redirect } from "next/navigation";
import { createSupabaseAdminClient } from "@/core/supabase/admin";
import { createSupabaseServerClient } from "@/core/supabase/server";
import { fail, fromZodError, ok, type ActionResult } from "@/core/result";
import { requireUser } from "./guards";
import { ChangePasswordSchema, SignInSchema } from "./schemas";

export type SignInState = ActionResult<null> | null;

const WRONG_CREDENTIALS = "Correo o contraseña incorrectos.";

/** Inicia sesión con correo y contraseña (FR-001). Pensada para `useActionState`. */
export async function signIn(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const parsed = SignInSchema.safeParse({
    email: formData.get("email") ?? undefined,
    password: formData.get("password") ?? undefined,
  });
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    // Un usuario desactivado está bloqueado (ban) en Supabase Auth.
    if (error.code === "user_banned") {
      return fail("CUENTA_INACTIVA");
    }
    if (error.code === "invalid_credentials" || error.status === 400) {
      return fail("VALIDACION", { message: WRONG_CREDENTIALS });
    }
    return fail("ERROR_INESPERADO", {
      message: "No pudimos iniciar sesión. Revisa tu conexión e intenta de nuevo.",
    });
  }

  const { data: account } = await supabase
    .from("accounts")
    .select("active")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!account?.active) {
    await supabase.auth.signOut();
    return fail("CUENTA_INACTIVA");
  }

  redirect("/");
}

export type ChangePasswordState = ActionResult<null> | null;

/**
 * Cambia la contraseña del usuario de la sesión y limpia `must_change_password` (FR-003, FR-004).
 * Desde el primer acceso redirige a `/`; desde Perfil (`origen=perfil`) devuelve `ok`.
 */
export async function changePassword(
  _prev: ChangePasswordState,
  formData: FormData,
): Promise<ChangePasswordState> {
  const { supabase, user } = await requireUser();
  const parsed = ChangePasswordSchema.safeParse({
    password: formData.get("password") ?? undefined,
    confirm: formData.get("confirm") ?? undefined,
  });
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") {
      return fail("VALIDACION", {
        fieldErrors: { password: ["La nueva contraseña debe ser distinta de la actual."] },
      });
    }
    if (error.code === "weak_password") {
      return fail("VALIDACION", { fieldErrors: { password: ["Esa contraseña es demasiado débil."] } });
    }
    return fail("ERROR_INESPERADO", { message: "No pudimos cambiar tu contraseña. Intenta de nuevo." });
  }

  // `accounts` no admite escrituras de `authenticated`: se actualiza con el service role,
  // siempre para el usuario de la sesión.
  const { error: updateError } = await createSupabaseAdminClient()
    .from("accounts")
    .update({ must_change_password: false })
    .eq("id", user.id);
  if (updateError) {
    return fail("ERROR_INESPERADO");
  }

  if (formData.get("origen") === "perfil") {
    return ok(null);
  }
  redirect("/");
}

/** Cierra la sesión y vuelve a /login. */
export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}
