import { describe, expect, it } from "vitest";
import { formatMXN, parseMXNToCents } from "@/core/money";

// T021 — dinero en MXN, siempre en centavos enteros.
describe("formatMXN", () => {
  it("formatea centavos como pesos mexicanos", () => {
    expect(formatMXN(150000)).toBe("$1,500.00");
    expect(formatMXN(8000)).toBe("$80.00");
    expect(formatMXN(5)).toBe("$0.05");
    expect(formatMXN(0)).toBe("$0.00");
  });
});

describe("parseMXNToCents", () => {
  it("acepta formatos habituales", () => {
    expect(parseMXNToCents("$1,500")).toBe(150000);
    expect(parseMXNToCents("1500")).toBe(150000);
    expect(parseMXNToCents("1,500.50")).toBe(150050);
    expect(parseMXNToCents(" $ 99.9 ")).toBe(9990);
    expect(parseMXNToCents(1500)).toBe(150000);
  });

  it("rechaza valores no numéricos", () => {
    expect(parseMXNToCents("mil")).toBeNull();
    expect(parseMXNToCents("")).toBeNull();
    expect(parseMXNToCents("12abc")).toBeNull();
    expect(parseMXNToCents("1.234,50")).toBeNull();
    expect(parseMXNToCents(Number.NaN)).toBeNull();
  });

  it("rechaza valores menores o iguales a cero", () => {
    expect(parseMXNToCents("0")).toBeNull();
    expect(parseMXNToCents("-50")).toBeNull();
    expect(parseMXNToCents(0)).toBeNull();
    expect(parseMXNToCents("0.001")).toBeNull();
  });

  it("rechaza más de dos decimales", () => {
    expect(parseMXNToCents("10.555")).toBeNull();
  });
});
