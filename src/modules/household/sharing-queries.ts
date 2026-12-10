import "server-only";
import type { SupabaseServerClient } from "@/core/supabase/server";
import type {
  CoGuardianInvitation,
  HouseholdAccount,
  HouseholdRole,
  MyDependent,
  MyHousehold,
  ReceivedInvitation,
  SentInvitation,
} from "./sharing";

export type SharingOverview = {
  households: MyHousehold[];
  /** El hogar activo y sus cuentas, si la cuenta tiene alguno. */
  active: (MyHousehold & { accounts: HouseholdAccount[]; invitations: SentInvitation[]; dependents: MyDependent[] }) | null;
  received: ReceivedInvitation[];
  coGuardianInvitations: CoGuardianInvitation[];
};

type HouseholdRow = { household_id: string; name: string | null; role: HouseholdRole; is_active: boolean; account_count: number; owner_emails: string[] };
type DependentRow = { subject_id: string; name: string | null; guardian_emails: string[]; pending: { id: string; email: string }[] };
type CoGuardianRow = { id: string; dependent_name: string | null; household_name: string | null; invited_by_email: string | null };
type AccountRow = { user_id: string; email: string; role: HouseholdRole; is_me: boolean };
type ReceivedRow = { id: string; household_id: string; household_name: string | null; invited_by_email: string | null; owner_emails: string[] };

/** Todo lo que muestra la pantalla Hogar, leído con la sesión del usuario (RLS y RPC). */
export async function getSharingOverview(supabase: SupabaseServerClient): Promise<SharingOverview> {
  const [mine, received, coGuardian] = await Promise.all([
    supabase.rpc("my_households"),
    supabase.rpc("my_household_invitations"),
    supabase.rpc("my_co_guardian_invitations"),
  ]);
  if (mine.error || received.error || coGuardian.error) {
    throw new Error("No se pudo leer la información del hogar.");
  }
  const households: MyHousehold[] = ((mine.data ?? []) as HouseholdRow[]).map((row) => ({
    householdId: row.household_id,
    name: row.name,
    role: row.role,
    isActive: row.is_active,
    accountCount: row.account_count,
    ownerEmails: row.owner_emails ?? [],
  }));
  const receivedList: ReceivedInvitation[] = ((received.data ?? []) as ReceivedRow[]).map((row) => ({
    id: row.id,
    householdId: row.household_id,
    householdName: row.household_name,
    invitedByEmail: row.invited_by_email,
    ownerEmails: row.owner_emails ?? [],
  }));

  const coGuardianInvitations: CoGuardianInvitation[] = ((coGuardian.data ?? []) as CoGuardianRow[]).map((row) => ({
    id: row.id,
    dependentName: row.dependent_name,
    householdName: row.household_name,
    invitedByEmail: row.invited_by_email,
  }));

  const current = households.find((household) => household.isActive) ?? null;
  if (!current) {
    return { households, active: null, received: receivedList, coGuardianInvitations };
  }
  const [accounts, invitations, dependents] = await Promise.all([
    supabase.rpc("list_household_accounts", { p_household_id: current.householdId }),
    current.role === "owner"
      ? supabase
          .from("household_invitations")
          .select("id, email, created_at")
          .eq("household_id", current.householdId)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    supabase.rpc("list_my_dependents", { p_household_id: current.householdId }),
  ]);
  if (accounts.error || invitations.error || dependents.error) {
    throw new Error("No se pudo leer la información del hogar.");
  }
  return {
    households,
    received: receivedList,
    coGuardianInvitations,
    active: {
      ...current,
      accounts: ((accounts.data ?? []) as AccountRow[]).map((row) => ({
        userId: row.user_id,
        email: row.email,
        role: row.role,
        isMe: row.is_me,
      })),
      invitations: ((invitations.data ?? []) as { id: string; email: string; created_at: string }[]).map((row) => ({
        id: row.id,
        email: row.email,
        createdAt: row.created_at,
      })),
      dependents: ((dependents.data ?? []) as DependentRow[]).map((row) => ({
        subjectId: row.subject_id,
        name: row.name ?? "Integrante",
        guardianEmails: row.guardian_emails ?? [],
        pending: row.pending ?? [],
      })),
    },
  };
}

/** Número de cuentas del hogar activo (0 si no hay hogar o no se pudo leer). */
export async function activeHouseholdAccountCount(supabase: SupabaseServerClient): Promise<number> {
  const { data, error } = await supabase.rpc("my_households");
  if (error) {
    return 0;
  }
  return ((data ?? []) as HouseholdRow[]).find((row) => row.is_active)?.account_count ?? 0;
}

/** Invitaciones pendientes (a un hogar o de cotutela) para la cuenta con sesión (aviso en la portada). */
export async function countReceivedInvitations(supabase: SupabaseServerClient): Promise<number> {
  const [households, guardians] = await Promise.all([
    supabase.rpc("my_household_invitations"),
    supabase.rpc("my_co_guardian_invitations"),
  ]);
  const count = (result: { data: unknown; error: unknown }) => (result.error ? 0 : ((result.data ?? []) as unknown[]).length);
  return count(households) + count(guardians);
}
