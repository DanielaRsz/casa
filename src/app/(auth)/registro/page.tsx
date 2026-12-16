import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CookingPot } from "lucide-react";
import { SignUpForm } from "@/modules/auth/components/SignUpForm";
import { getCurrentAccount } from "@/modules/auth/guards";
import { isSupabaseConfigured } from "@/core/env-public";

export const metadata: Metadata = { title: "Crear cuenta" };

/** Registro público (D9). Con sesión activa no tiene sentido: vuelve al inicio. */
export default async function SignUpPage() {
  if (!isSupabaseConfigured()) {
    redirect("/login");
  }
  const { account } = await getCurrentAccount();
  if (account?.active) {
    redirect("/");
  }

  return (
    <main className="flex min-h-dvh flex-col justify-center gap-8 px-6 pt-safe pb-safe">
      <header className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-16 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-lg">
          <CookingPot aria-hidden className="size-8" />
        </span>
        <h1 className="text-2xl font-semibold text-neutral-900">Crea tu cuenta</h1>
        <p className="text-sm text-neutral-600">Planea tu menú, tu alacena y tus compras en un solo lugar.</p>
      </header>

      <SignUpForm />

      <p className="text-center text-sm text-neutral-600">
        ¿Ya tienes cuenta?{" "}
        <Link href="/login" className="font-semibold text-brand underline">
          Inicia sesión
        </Link>
      </p>
    </main>
  );
}
