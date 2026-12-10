import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { KeyRound } from "lucide-react";
import { signOut } from "@/modules/auth/actions";
import { PasswordChangeForm } from "@/modules/auth/components/PasswordChangeForm";
import { requireUser } from "@/modules/auth/guards";

export const metadata: Metadata = { title: "Crea tu contraseña" };

/**
 * Cambio obligatorio de la contraseña temporal (FR-003). Exige sesión, pero no pasa por el
 * layout `(app)`, que redirige aquí mientras `must_change_password` sea verdadero.
 */
export default async function ChangePasswordPage() {
  const { account } = await requireUser();
  if (!account.must_change_password) {
    redirect("/");
  }

  return (
    <main className="flex min-h-dvh flex-col justify-center gap-8 px-6 pt-safe pb-safe">
      <header className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-16 items-center justify-center rounded-2xl bg-brand text-white">
          <KeyRound aria-hidden className="size-8" />
        </span>
        <h1 className="text-2xl font-semibold">Por seguridad, crea tu propia contraseña</h1>
        <p className="text-sm text-neutral-600">
          Entraste con una contraseña temporal. Elige una nueva para continuar.
        </p>
        <p className="text-xs text-neutral-500">{account.email}</p>
      </header>

      <PasswordChangeForm />

      <form action={signOut} className="text-center">
        <button type="submit" className="min-h-11 px-4 text-sm text-neutral-600 underline">
          Cerrar sesión
        </button>
      </form>
    </main>
  );
}
