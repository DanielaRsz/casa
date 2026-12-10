import { HouseholdMemberSchema, type HouseholdMember } from "./members";

/** Integrante en edición: los números se guardan como texto mientras se escriben. */
export type MemberDraft = Omit<HouseholdMember, "age" | "heightCm" | "weightKg"> & {
  age: string;
  heightCm: string;
  weightKg: string;
};

export const toDraft = (member: HouseholdMember): MemberDraft => ({
  ...member,
  age: member.age === null ? "" : String(member.age),
  heightCm: member.heightCm === null ? "" : String(member.heightCm),
  weightKg: member.weightKg === null ? "" : String(member.weightKg),
});

/** Integrante válido a partir del borrador, o los mensajes de error. */
export function parseDraft(draft: MemberDraft): { member: HouseholdMember | null; errors: string[] } {
  const parsed = HouseholdMemberSchema.safeParse(draft);
  return parsed.success
    ? { member: parsed.data, errors: [] }
    : { member: null, errors: [...new Set(parsed.error.issues.map((issue) => issue.message))] };
}
