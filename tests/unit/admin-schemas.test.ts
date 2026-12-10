import { describe, expect, it } from "vitest";
import {
  CreateUserSchema,
  DeleteUserSchema,
  ResetPasswordSchema,
  SetActiveSchema,
} from "@/modules/admin/schemas";

// T059 — esquemas del panel de administración.
const ID = "3f2c1a8e-5b7d-4c9e-8f1a-2b3c4d5e6f70";

describe("CreateUserSchema", () => {
  it("acepta correo y contraseña temporal válidos, y normaliza el correo", () => {
    const result = CreateUserSchema.safeParse({ email: " Ana@Casa.MX ", tempPassword: "Temporal123" });
    expect(result.success).toBe(true);
    expect(result.data?.email).toBe("ana@casa.mx");
  });

  it("rechaza correo inválido y contraseñas fuera de 8 a 72 caracteres", () => {
    expect(CreateUserSchema.safeParse({ email: "ana@", tempPassword: "Temporal123" }).success).toBe(false);
    const short = CreateUserSchema.safeParse({ email: "a@b.mx", tempPassword: "abc1" });
    expect(short.error?.issues[0]?.message).toBe("La contraseña temporal debe tener al menos 8 caracteres.");
    expect(CreateUserSchema.safeParse({ email: "a@b.mx", tempPassword: `a1${"x".repeat(71)}` }).success).toBe(false);
  });

  it("exige letras y números en la contraseña temporal", () => {
    expect(CreateUserSchema.safeParse({ email: "a@b.mx", tempPassword: "12345678" }).success).toBe(false);
    expect(CreateUserSchema.safeParse({ email: "a@b.mx", tempPassword: "abcdefgh" }).success).toBe(false);
  });
});

describe("SetActiveSchema", () => {
  it("acepta booleanos y sus formas de texto", () => {
    expect(SetActiveSchema.safeParse({ userId: ID, active: false }).data?.active).toBe(false);
    expect(SetActiveSchema.safeParse({ userId: ID, active: "true" }).data?.active).toBe(true);
  });

  it("rechaza un userId que no es UUID", () => {
    expect(SetActiveSchema.safeParse({ userId: "x", active: true }).success).toBe(false);
  });
});

describe("ResetPasswordSchema", () => {
  it("valida el usuario y la contraseña temporal", () => {
    expect(ResetPasswordSchema.safeParse({ userId: ID, tempPassword: "Nueva1234" }).success).toBe(true);
    expect(ResetPasswordSchema.safeParse({ userId: ID, tempPassword: "corta" }).success).toBe(false);
  });
});

describe("DeleteUserSchema", () => {
  it("acepta cuando confirmEmail coincide (sin importar mayúsculas)", () => {
    const result = DeleteUserSchema.safeParse({ userId: ID, email: "ana@casa.mx", confirmEmail: " ANA@casa.mx" });
    expect(result.success).toBe(true);
  });

  it("rechaza cuando confirmEmail no coincide, con mensaje en español", () => {
    const result = DeleteUserSchema.safeParse({ userId: ID, email: "ana@casa.mx", confirmEmail: "beto@casa.mx" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("El correo no coincide.");
    expect(result.error?.issues[0]?.path).toEqual(["confirmEmail"]);
  });
});
