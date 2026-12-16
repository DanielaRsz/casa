import type { Metadata } from "next";
import Link from "next/link";
import { mexicoCityToday } from "@/core/dates";
import { Header } from "@/core/ui/Header";
import { requireUser } from "@/modules/auth/guards";
import { BodyArchitect } from "@/modules/body/components/BodyArchitect";
import { getBodyData, getBodySubjects } from "@/modules/body/queries";
import { SubjectIdSchema } from "@/modules/body/schemas";

export const metadata: Metadata = { title: "Cuerpo" };

type Props = { searchParams: Promise<{ sujeto?: string | string[] }> };

/**
 * Body Architect, nivel 1: historial de peso, meta y progreso de la propia cuenta o de un tutelado.
 * Solo los ve el propio sujeto y sus tutores (RLS con can_access_subject); nada va a la IA.
 */
export default async function BodyPage({ searchParams }: Props) {
  const { supabase, user } = await requireUser();
  const { sujeto } = await searchParams;
  const subjects = await getBodySubjects(supabase, user.id);
  const requested = SubjectIdSchema.safeParse(Array.isArray(sujeto) ? sujeto[0] : sujeto);
  const subject =
    (requested.success ? subjects.find((candidate) => candidate.id === requested.data) : undefined) ?? subjects[0];

  return (
    <>
      <Header title="Cuerpo" backHref="/perfil" />
      <main className="flex flex-col gap-4 px-4 py-4">
        <div className="flex animate-fade-up flex-col gap-1 rounded-3xl bg-hero p-5 text-white shadow-xl">
          <p className="text-xs font-semibold tracking-wide text-white/70 uppercase">Body Architect</p>
          <h2 className="text-2xl leading-tight font-extrabold">Tu peso, día a día</h2>
          <p className="text-sm text-white/80">
            Registra el peso para ver la tendencia y el avance hacia la meta. Solo lo ven la persona y sus tutores.
          </p>
        </div>

        {subjects.length > 1 ? (
          <nav aria-label="Integrante" className="-mx-4 overflow-x-auto px-4">
            <ul className="flex gap-2">
              {subjects.map((candidate) => {
                const current = candidate.id === subject?.id;
                return (
                  <li key={candidate.id}>
                    <Link href={`/cuerpo?sujeto=${candidate.id}`} aria-current={current ? "page" : undefined}
                      className={`pressable flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold whitespace-nowrap ${
                        current ? "border-brand bg-brand-soft text-brand-dark" : "border-neutral-200 bg-white text-neutral-600"
                      }`}>
                      {candidate.name}{candidate.self ? " (tú)" : ""}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        ) : null}

        {subject ? (
          <BodyArchitect key={subject.id} subject={subject} today={mexicoCityToday()} {...await getBodyData(supabase, subject.id)} />
        ) : (
          <p className="card p-4 text-sm text-neutral-600">
            No hay integrantes a tu cargo. Agrégalos en <Link href="/perfil" className="font-semibold text-brand underline">Perfil</Link>.
          </p>
        )}
      </main>
    </>
  );
}
