import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CookingPot } from "lucide-react";
import { LoginForm } from "@/modules/auth/components/LoginForm";
import { getCurrentAccount } from "@/modules/auth/guards";
import { isSupabaseConfigured } from "@/core/env-public";

export const metadata: Metadata = { title: "Iniciar sesión" };

type Props = { searchParams: Promise<{ motivo?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const configured = isSupabaseConfigured();
  const { motivo } = await searchParams;

  if (configured) {
    const { account } = await getCurrentAccount();
    if (account?.active) {
      redirect("/");
    }
  }

  return (
    <main className="flex min-h-dvh flex-col justify-center gap-8 px-6 pt-safe pb-safe">
      <header className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-16 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-lg">
          <CookingPot aria-hidden className="size-8" />
        </span>
        <h1 className="text-2xl font-semibold text-neutral-900">HomeOps AI</h1>
        <p className="text-sm text-neutral-600">Escanea. Planea. Come mejor. Desperdicia menos.</p>
      </header>

      {motivo === "enlace" ? (
        <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          El enlace de confirmación no es válido o ya venció. Inicia sesión o regístrate de nuevo.
        </p>
      ) : null}
      {motivo === "inactiva" ? (
        <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Tu cuenta está desactivada. Contacta al administrador.
        </p>
      ) : null}

      {configured ? (
        <LoginForm />
      ) : (
        <section className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <h2 className="font-semibold">Falta configurar la app</h2>
          <p className="mt-1">
            Copia <code>.env.example</code> como <code>.env.local</code>, completa las llaves de
            Supabase y de Google AI Studio, y reinicia <code>npm run dev</code>.
          </p>
        </section>
      )}

      {configured ? (
        <p className="text-center text-sm text-neutral-600">
          ¿No tienes cuenta?{" "}
          <Link href="/registro" className="font-semibold text-brand underline">
            Regístrate
          </Link>
        </p>
      ) : null}
    </main>
  );
}
