"use server";

import { revalidatePath } from "next/cache";
import { requireSuperadmin } from "@/modules/auth/guards";
import { createSupabaseAdminClient } from "@/core/supabase/admin";
import { fail, fromZodError, ok, type ActionResult } from "@/core/result";
import { purgeOrphanWardrobePhotos } from "@/modules/wardrobe/cleanup";
import { CreateUserSchema, DeleteUserSchema, ResetPasswordSchema, SetActiveSchema } from "./schemas";

const USERS_PATH = "/admin/usuarios";
/** «Para siempre» en Supabase Auth: 100 años. */
const BAN_FOREVER = "876000h";

const SELF_FORBIDDEN = "No puedes aplicarte esta acción a ti mismo.";

/** Crea una cuenta con contraseña temporal (FR-002). El trigger crea `accounts` y el perfil. */
export async function createUser(input: unknown): Promise<ActionResult<{ userId: string }>> {
  await requireSuperadmin();
  const parsed = CreateUserSchema.safeParse(input);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const { data, error } = await createSupabaseAdminClient().auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.tempPassword,
    email_confirm: true,
  });
  if (error || !data.user) {
    if (error?.code === "email_exists" || error?.status === 422) {
      return fail("VALIDACION", { fieldErrors: { email: ["Ese correo ya existe."] } });
    }
    if (error?.code === "weak_password") {
      return fail("VALIDACION", { fieldErrors: { tempPassword: ["Esa contraseña es demasiado débil."] } });
    }
    return fail("ERROR_INESPERADO");
  }

  revalidatePath(USERS_PATH);
  return ok({ userId: data.user.id });
}

/** Desactiva (ban) o reactiva una cuenta. Nunca la propia. */
export async function setUserActive(input: unknown): Promise<ActionResult<null>> {
  const { user } = await requireSuperadmin();
  const parsed = SetActiveSchema.safeParse(input);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  const { userId, active } = parsed.data;
  if (userId === user.id) {
    return fail("PROHIBIDO", { message: SELF_FORBIDDEN });
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin.auth.admin.updateUserById(userId, {
    ban_duration: active ? "none" : BAN_FOREVER,
  });
  if (error) {
    return fail("ERROR_INESPERADO");
  }
  const { error: updateError } = await admin.from("accounts").update({ active }).eq("id", userId);
  if (updateError) {
    return fail("ERROR_INESPERADO");
  }

  revalidatePath(USERS_PATH);
  return ok(null);
}

/** Asigna una nueva contraseña temporal y obliga a cambiarla en el siguiente acceso. */
export async function resetUserPassword(input: unknown): Promise<ActionResult<null>> {
  await requireSuperadmin();
  const parsed = ResetPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  const { userId, tempPassword } = parsed.data;

  const admin = createSupabaseAdminClient();
  const { error } = await admin.auth.admin.updateUserById(userId, { password: tempPassword });
  if (error) {
    if (error.code === "weak_password") {
      return fail("VALIDACION", { fieldErrors: { tempPassword: ["Esa contraseña es demasiado débil."] } });
    }
    return fail("ERROR_INESPERADO");
  }
  const { error: updateError } = await admin
    .from("accounts")
    .update({ must_change_password: true })
    .eq("id", userId);
  if (updateError) {
    return fail("ERROR_INESPERADO");
  }

  revalidatePath(USERS_PATH);
  return ok(null);
}

/** Elimina la cuenta y, en cascada, todos sus datos. Nunca la propia. */
export async function deleteUser(input: unknown): Promise<ActionResult<null>> {
  const { user } = await requireSuperadmin();
  const parsed = DeleteUserSchema.safeParse(input);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  if (parsed.data.userId === user.id) {
    return fail("PROHIBIDO", { message: SELF_FORBIDDEN });
  }

  const admin = createSupabaseAdminClient();
  // LIFE OS Fase 5: el último owner de un hogar con más cuentas no se puede eliminar (la base lo
  // rechaza con ULTIMO_OWNER). La cuenta debe transferir antes la propiedad en Hogar.
  const lastOwner = await isLastOwnerOfSharedHousehold(admin, parsed.data.userId);
  if (lastOwner === null) {
    return fail("ERROR_INESPERADO");
  }
  if (lastOwner) {
    return fail("PROHIBIDO", {
      message:
        "Esta cuenta es la única propietaria de un hogar que comparte con otras cuentas. Antes de eliminarla, debe transferir la propiedad desde Perfil → Hogar.",
    });
  }

  const { error } = await admin.auth.admin.deleteUser(parsed.data.userId);
  if (error) {
    return fail("ERROR_INESPERADO");
  }
  // La cascada borró sus prendas y las de sus dependientes sin tutor; aquí se borran sus fotos.
  // No lista ni cuenta nada del guardarropa (D3).
  await purgeOrphanWardrobePhotos();

  revalidatePath(USERS_PATH);
  return ok(null);
}

type AdminClient = ReturnType<typeof createSupabaseAdminClient>;

/** ¿Es la única owner de algún hogar en el que hay más cuentas? null si no se pudo leer. */
async function isLastOwnerOfSharedHousehold(admin: AdminClient, userId: string): Promise<boolean | null> {
  const owned = await admin.from("household_users").select("household_id").eq("user_id", userId).eq("role", "owner");
  if (owned.error) {
    return null;
  }
  const ids = (owned.data ?? []).map((row) => row.household_id as string);
  if (ids.length === 0) {
    return false;
  }
  const others = await admin.from("household_users").select("household_id, role").in("household_id", ids).neq("user_id", userId);
  if (others.error) {
    return null;
  }
  return ids.some((id) => {
    const rest = (others.data ?? []).filter((row) => row.household_id === id);
    return rest.length > 0 && !rest.some((row) => row.role === "owner");
  });
}
