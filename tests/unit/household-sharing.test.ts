import { describe, expect, it } from "vitest";
import { canLeave, householdLabel, InviteSchema, sharingError, type HouseholdAccount } from "@/modules/household/sharing";

// LIFE OS Fase 5 — compartición: validación, etiquetas y traducción de errores de las RPC.
const ID = "3f2c1a8e-5b7d-4c9e-8f1a-2b3c4d5e6f70";

describe("InviteSchema", () => {
  it("normaliza el correo y exige un hogar válido", () => {
    expect(InviteSchema.parse({ householdId: ID, email: "  Ana@Correo.MX " })).toEqual({ householdId: ID, email: "ana@correo.mx" });
    expect(InviteSchema.safeParse({ householdId: ID, email: "ana" }).success).toBe(false);
    expect(InviteSchema.safeParse({ householdId: "x", email: "ana@correo.mx" }).success).toBe(false);
  });
});

describe("householdLabel", () => {
  it("«Tu hogar» si la cuenta es su única owner; si no, los correos de sus owners", () => {
    expect(householdLabel({ role: "owner", ownerEmails: ["yo@x.mx"] })).toBe("Tu hogar");
    expect(householdLabel({ role: "member", ownerEmails: ["ana@x.mx"] })).toBe("Hogar de ana@x.mx");
    expect(householdLabel({ role: "owner", ownerEmails: ["yo@x.mx", "ana@x.mx"] })).toBe("Hogar de yo@x.mx y ana@x.mx");
    expect(householdLabel({ role: "member", ownerEmails: ["ana@x.mx"], name: "Casa Roma" })).toBe("Casa Roma");
  });
});

describe("canLeave", () => {
  const me: HouseholdAccount = { userId: "1", email: "yo@x.mx", role: "owner", isMe: true };
  const other = (role: "owner" | "member"): HouseholdAccount => ({ userId: "2", email: "ana@x.mx", role, isMe: false });

  it("un member siempre puede salir; el último owner, no", () => {
    expect(canLeave({ role: "member" }, [other("owner"), { ...me, role: "member" }])).toBe(true);
    expect(canLeave({ role: "owner" }, [me, other("member")])).toBe(false);
    expect(canLeave({ role: "owner" }, [me])).toBe(false);
    expect(canLeave({ role: "owner" }, [me, other("owner")])).toBe(true);
  });
});

describe("sharingError", () => {
  it("traduce los códigos de la base a mensajes de la app", () => {
    const lastOwner = sharingError({ message: "ULTIMO_OWNER" });
    expect(lastOwner.ok === false && lastOwner.error.code).toBe("PROHIBIDO");
    expect(lastOwner.ok === false && lastOwner.error.message).toContain("transfiere la propiedad");

    const invalid = sharingError({ message: "CORREO_INVALIDO" });
    expect(invalid.ok === false && invalid.error.fieldErrors?.email).toEqual(["Escribe un correo válido."]);
    const member = sharingError({ message: "YA_ES_MIEMBRO" });
    expect(member.ok === false && member.error.fieldErrors?.email?.[0]).toContain("ya forma parte");

    const tutor = sharingError({ message: "TUTOR_CON_DEPENDIENTES" });
    expect(tutor.ok === false && tutor.error.message).toContain("quitarlos de su lista");
    const name = sharingError({ message: "NOMBRE_INVALIDO" });
    expect(name.ok === false && name.error.fieldErrors?.name).toEqual(["Máximo 40 caracteres."]);
    expect(sharingError({ message: "YA_ES_TUTOR" })).toMatchObject({ error: { code: "VALIDACION" } });

    const gone = sharingError({ message: "INVITACION_NO_ENCONTRADA" });
    expect(gone.ok === false && gone.error.code).toBe("NO_ENCONTRADO");
    const missing = sharingError({ code: "PGRST202", message: "Could not find the function" });
    expect(missing.ok === false && missing.error.message).toContain("20261215000000_comparticion.sql");
    expect(sharingError({ message: "otro" }).ok === false && sharingError({ message: "otro" })).toMatchObject({ error: { code: "ERROR_INESPERADO" } });
  });
});
