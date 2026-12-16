import { describe, expect, it } from "vitest";
import { ChangePasswordSchema, SignInSchema, SignUpSchema } from "@/modules/auth/schemas";

// T035 — esquemas de inicio de sesión y cambio de contraseña.
const firstMessage = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.error?.issues[0]?.message;

describe("SignInSchema", () => {
  it("acepta un correo y una contraseña válidos, y normaliza el correo", () => {
    const result = SignInSchema.safeParse({ email: "  Ana@Casa.MX ", password: "secreta123" });
    expect(result.success).toBe(true);
    expect(result.data?.email).toBe("ana@casa.mx");
  });

  it("rechaza un correo inválido con mensaje en español", () => {
    const result = SignInSchema.safeParse({ email: "ana@", password: "secreta123" });
    expect(result.success).toBe(false);
    expect(firstMessage(result)).toBe("Escribe un correo válido.");
  });

  it("rechaza contraseñas de menos de 8 o más de 72 caracteres", () => {
    const short = SignInSchema.safeParse({ email: "ana@casa.mx", password: "corta" });
    const long = SignInSchema.safeParse({ email: "ana@casa.mx", password: "a".repeat(73) });
    expect(firstMessage(short)).toBe("La contraseña debe tener al menos 8 caracteres.");
    expect(firstMessage(long)).toBe("La contraseña debe tener como máximo 72 caracteres.");
  });

  it("rechaza campos ausentes con mensaje en español", () => {
    const result = SignInSchema.safeParse({});
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.message)).toEqual([
      "Escribe tu correo.",
      "Escribe tu contraseña.",
    ]);
  });
});

describe("ChangePasswordSchema", () => {
  it("acepta una contraseña con letra y número, confirmada", () => {
    expect(ChangePasswordSchema.safeParse({ password: "Casa2026", confirm: "Casa2026" }).success).toBe(true);
  });

  it("exige al menos una letra y un número", () => {
    const noDigit = ChangePasswordSchema.safeParse({ password: "soloLetras", confirm: "soloLetras" });
    const noLetter = ChangePasswordSchema.safeParse({ password: "12345678", confirm: "12345678" });
    expect(firstMessage(noDigit)).toBe("La contraseña debe incluir al menos un número.");
    expect(firstMessage(noLetter)).toBe("La contraseña debe incluir al menos una letra.");
  });

  it("exige que la confirmación coincida, marcando el campo confirm", () => {
    const result = ChangePasswordSchema.safeParse({ password: "Casa2026", confirm: "Casa2025" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["confirm"]);
    expect(firstMessage(result)).toBe("Las contraseñas no coinciden.");
  });
});

// D9 — registro público.
describe("SignUpSchema", () => {
  it("acepta un registro válido y normaliza el correo", () => {
    const result = SignUpSchema.safeParse({ email: " Nueva@Casa.MX", password: "secreta123", confirm: "secreta123" });
    expect(result.success).toBe(true);
    expect(result.data?.email).toBe("nueva@casa.mx");
  });

  it("exige letra y número, como Supabase Auth", () => {
    expect(firstMessage(SignUpSchema.safeParse({ email: "a@b.mx", password: "12345678", confirm: "12345678" })))
      .toBe("La contraseña debe incluir al menos una letra.");
    expect(firstMessage(SignUpSchema.safeParse({ email: "a@b.mx", password: "abcdefgh", confirm: "abcdefgh" })))
      .toBe("La contraseña debe incluir al menos un número.");
  });

  it("rechaza contraseñas que no coinciden en el campo de confirmación", () => {
    const result = SignUpSchema.safeParse({ email: "a@b.mx", password: "secreta123", confirm: "secreta124" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["confirm"]);
  });
});
