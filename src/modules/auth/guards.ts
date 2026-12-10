import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { z } from "zod";
import { createSupabaseServerClient, type SupabaseServerClient } from "@/core/supabase/server";
import { fail, ok, type ActionResult } from "@/core/result";

const AccountSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  role: z.enum(["user", "superadmin"]),
  active: z.boolean(),
  must_change_password: z.boolean(),
});
export type Account = z.infer<typeof AccountSchema>;

export type UserContext = { supabase: SupabaseServerClient; user: User; account: Account };

/**
 * Lee el usuario autenticado y su cuenta, con el cliente del usuario (RLS «leer propia»).
 * Se memoriza por petición, así que layout, cabecera y página comparten una sola lectura.
 */
export const getCurrentAccount = cache(
  async (): Promise<{ supabase: SupabaseServerClient; user: User | null; account: Account | null }> => {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { supabase, user: null, account: null };
    }
    const { data } = await supabase
      .from("accounts")
      .select("id, email, role, active, must_change_password")
      .eq("id", user.id)
      .maybeSingle();
    const parsed = AccountSchema.safeParse(data);
    return { supabase, user, account: parsed.success ? parsed.data : null };
  },
);

/** Para páginas y Server Actions: redirige a /login si no hay sesión o la cuenta está inactiva. */
export async function requireUser(): Promise<UserContext> {
  const { supabase, user, account } = await getCurrentAccount();
  if (!user) {
    redirect("/login");
  }
  if (!account || !account.active) {
    redirect("/login?motivo=inactiva");
  }
  return { supabase, user, account };
}

/** Para el panel de administración: además exige el rol de superadministrador. */
export async function requireSuperadmin(): Promise<UserContext> {
  const context = await requireUser();
  if (context.account.role !== "superadmin") {
    redirect("/");
  }
  return context;
}

/** Para Route Handlers: en lugar de redirigir devuelve el error, que se responde como JSON. */
export async function requireUserForApi(): Promise<ActionResult<UserContext>> {
  const { supabase, user, account } = await getCurrentAccount();
  if (!user) {
    return fail("NO_AUTENTICADO");
  }
  if (!account || !account.active) {
    return fail("CUENTA_INACTIVA");
  }
  return ok({ supabase, user, account });
}
