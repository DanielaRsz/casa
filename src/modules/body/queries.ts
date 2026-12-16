import "server-only";
import type { SupabaseServerClient } from "@/core/supabase/server";
import { getHouseholdId } from "@/modules/household/scope";
import { getHouseholdMembers } from "@/modules/profile/queries";
import type { BodyGoal, Measurement } from "./progress";

/** Integrante que la cuenta puede ver en Body Architect: ella misma y sus tutelados del hogar activo. */
export type BodySubject = { id: string; name: string; self: boolean };

export type BodyProfile = {
  age: number | null;
  heightCm: number | null;
  weightKg: number | null;
  goal: BodyGoal | null;
};

/** Máximo de registros que se leen (≈ 2 años de registro diario); el MVP no pagina. */
const MAX_MEASUREMENTS = 730;

/**
 * Sujetos del selector. Sale de `list_household_members` (RLS: propio y tutelados; ni el owner sin
 * tutela ni el superadministrador ven a nadie). La propia cuenta aparece siempre, aunque haya
 * desmarcado «Soy yo»: su historial de peso se conserva.
 */
export async function getBodySubjects(supabase: SupabaseServerClient, userId: string): Promise<BodySubject[]> {
  const householdId = await getHouseholdId(supabase, userId);
  const members = householdId ? await getHouseholdMembers(supabase, householdId) : [];
  const subjects: BodySubject[] = members.map((member) => ({ id: member.id, name: member.name, self: member.self }));
  if (!subjects.some((subject) => subject.self)) {
    const own = await supabase.from("personal_subjects").select("id").eq("account_id", userId).maybeSingle<{ id: string }>();
    if (own.data) {
      subjects.unshift({ id: own.data.id, name: "Tú", self: true });
    }
  }
  return subjects;
}

type ProfileRow = {
  age: number | string | null;
  height_cm: number | string | null;
  weight_kg: number | string | null;
  goal_weight_kg: number | string | null;
  goal_start_weight_kg: number | string | null;
  goal_start_on: string | null;
  goal_target_on: string | null;
};

type MeasurementRow = { id: string; measured_on: string; weight_kg: number | string; note: string | null };

const num = (value: number | string | null) => (value === null ? null : Number(value));

export function toBodyProfile(row: ProfileRow | null): BodyProfile | null {
  if (!row) return null;
  const goalKg = num(row.goal_weight_kg);
  const startKg = num(row.goal_start_weight_kg);
  return {
    age: num(row.age),
    heightCm: num(row.height_cm),
    weightKg: num(row.weight_kg),
    goal:
      goalKg !== null && startKg !== null && row.goal_start_on
        ? { weightKg: goalKg, startWeightKg: startKg, startOn: row.goal_start_on, targetOn: row.goal_target_on }
        : null,
  };
}

/** Ficha corporal (con la meta) e historial de peso de un sujeto, si RLS deja verlos. */
export async function getBodyData(
  supabase: SupabaseServerClient,
  subjectId: string,
): Promise<{ profile: BodyProfile | null; measurements: Measurement[] }> {
  const [profile, measurements] = await Promise.all([
    supabase
      .from("body_profiles")
      .select("age, height_cm, weight_kg, goal_weight_kg, goal_start_weight_kg, goal_start_on, goal_target_on")
      .eq("subject_id", subjectId)
      .maybeSingle<ProfileRow>(),
    supabase
      .from("body_measurements")
      .select("id, measured_on, weight_kg, note")
      .eq("subject_id", subjectId)
      .order("measured_on", { ascending: false })
      .limit(MAX_MEASUREMENTS)
      .returns<MeasurementRow[]>(),
  ]);
  if (profile.error || measurements.error) {
    throw new Error("No se pudo leer el historial de peso.");
  }
  return {
    profile: toBodyProfile(profile.data),
    measurements: (measurements.data ?? [])
      .map((row) => ({ id: row.id, measuredOn: row.measured_on, weightKg: Number(row.weight_kg), note: row.note }))
      .reverse(),
  };
}
