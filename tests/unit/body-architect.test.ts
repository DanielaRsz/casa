import { describe, expect, it } from "vitest";
import {
  canHaveGoal,
  chartGeometry,
  computeProgress,
  currentTrend,
  goalWarnings,
  linePath,
  movingAverage,
  trendChange,
  type BodyGoal,
  type Measurement,
} from "@/modules/body/progress";
import { bodyGoalSchema, bodyRpcError, DeleteMeasurementSchema, logWeightSchema } from "@/modules/body/schemas";

// Body Architect, nivel 1 (MVP): docs/lifeos/body-architect.md
let seq = 0;
const m = (measuredOn: string, weightKg: number): Measurement => ({ id: `id${seq++}`, measuredOn, weightKg, note: null });

const TODAY = "2026-12-10";
const SUBJECT = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

describe("media móvil de 7 días", () => {
  it("promedia los registros de los 7 días que terminan en cada fecha, en orden de fecha", () => {
    const history = [m("2026-12-03", 72), m("2026-12-01", 70), m("2026-12-08", 68), m("2026-12-09", 69)];
    expect(movingAverage(history)).toEqual([
      { measuredOn: "2026-12-01", weightKg: 70 },
      { measuredOn: "2026-12-03", weightKg: 71 },
      // Del 2 al 8: 72 y 68.
      { measuredOn: "2026-12-08", weightKg: 70 },
      // Del 3 al 9: 72, 68 y 69.
      { measuredOn: "2026-12-09", weightKg: 69.7 },
    ]);
    expect(currentTrend(history)).toBe(69.7);
    expect(currentTrend([])).toBeNull();
  });

  it("el cambio compara la tendencia de hoy con la de hace al menos N días", () => {
    const history = [m("2026-11-01", 80), m("2026-11-25", 78), m("2026-12-02", 77), m("2026-12-09", 76)];
    expect(trendChange(history, 7)).toBe(-1);
    expect(trendChange(history, 30)).toBe(-4);
    expect(trendChange(history, 60)).toBeNull();
    expect(trendChange([m("2026-12-09", 76)], 7)).toBeNull();
  });
});

describe("progreso hacia la meta", () => {
  const goal: BodyGoal = { weightKg: 70, startWeightKg: 80, startOn: "2026-11-01", targetOn: "2027-01-09" };

  it("inicial, actual, meta, % con la media móvil y días a la fecha límite", () => {
    const progress = computeProgress([m("2026-11-01", 80), m("2026-12-08", 75.4), m("2026-12-10", 74.6)], goal, TODAY);
    expect(progress).toMatchObject({
      initialKg: 80,
      currentKg: 74.6,
      trendKg: 75,
      goalKg: 70,
      percent: 50,
      remainingKg: 5,
      reached: false,
      daysLeft: 30,
    });
  });

  it("se limita a 0–100 % y marca la meta alcanzada", () => {
    expect(computeProgress([m("2026-12-10", 82)], goal, TODAY).percent).toBe(0);
    const done = computeProgress([m("2026-12-10", 69)], goal, TODAY);
    expect(done).toMatchObject({ percent: 100, reached: true, remainingKg: -1 });
  });

  it("también sirve para subir de peso", () => {
    const up: BodyGoal = { weightKg: 60, startWeightKg: 55, startOn: "2026-11-01", targetOn: null };
    expect(computeProgress([m("2026-12-10", 57)], up, TODAY)).toMatchObject({ percent: 40, remainingKg: -3, daysLeft: null });
  });

  it("sin meta solo hay historial; sin registros no hay nada", () => {
    expect(computeProgress([m("2026-12-01", 70), m("2026-12-10", 69)], null, TODAY)).toMatchObject({
      initialKg: 70, currentKg: 69, goalKg: null, percent: null, remainingKg: null,
    });
    expect(computeProgress([], null, TODAY)).toMatchObject({ initialKg: null, currentKg: null, trendKg: null, percent: null });
  });

  it("solo los adultos con edad conocida tienen meta", () => {
    expect(canHaveGoal(34)).toBe(true);
    expect(canHaveGoal(18)).toBe(true);
    expect(canHaveGoal(17.5)).toBe(false);
    expect(canHaveGoal(null)).toBe(false);
  });

  it("avisa si la meta deja el IMC en bajo peso", () => {
    expect(goalWarnings(48, 170)).toHaveLength(1);
    expect(goalWarnings(65, 170)).toEqual([]);
    expect(goalWarnings(48, null)).toEqual([]);
  });
});

describe("gráfica de peso (SVG propio)", () => {
  it("escala el tiempo real en x, el peso en y (más peso = más arriba) e incluye la meta", () => {
    const geometry = chartGeometry([m("2026-12-01", 80), m("2026-12-11", 78), m("2026-12-03", 79)], 75, 320, 180)!;
    const [first, second, third] = geometry.points;
    expect(geometry.points.map((point) => point.measuredOn)).toEqual(["2026-12-01", "2026-12-03", "2026-12-11"]);
    expect(first!.x).toBe(36);
    expect(third!.x).toBe(308);
    expect(second!.x).toBeCloseTo(36 + (2 / 10) * 272, 0);
    expect(first!.y).toBeLessThan(third!.y);
    expect(geometry.goalY).toBeGreaterThan(third!.y);
    expect(geometry.trend).toHaveLength(3);
    for (const tick of geometry.yTicks) {
      expect(tick.y).toBeGreaterThanOrEqual(12);
      expect(tick.y).toBeLessThanOrEqual(156);
    }
    expect(linePath(geometry.points.slice(0, 2))).toBe(`M${first!.x} ${first!.y} L${second!.x} ${second!.y}`);
  });

  it("un solo registro queda centrado; sin registros no hay gráfica", () => {
    const single = chartGeometry([m("2026-12-10", 70)], null, 320, 180)!;
    expect(single.points[0]!.x).toBe(172);
    expect(single.goalY).toBeNull();
    expect(chartGeometry([], 70, 320, 180)).toBeNull();
  });
});

describe("validación de las acciones", () => {
  const log = logWeightSchema(TODAY);

  it("registrar peso: acepta coma decimal, redondea a un decimal y vacía la nota en blanco", () => {
    expect(log.parse({ subjectId: SUBJECT, measuredOn: TODAY, weightKg: "72,46", note: "  " })).toEqual({
      subjectId: SUBJECT, measuredOn: TODAY, weightKg: 72.5, note: null,
    });
  });

  it("registrar peso: rechaza fechas futuras, pesos fuera de rango, notas largas e ids no válidos", () => {
    expect(log.safeParse({ subjectId: SUBJECT, measuredOn: "2026-12-11", weightKg: 70 }).success).toBe(false);
    expect(log.safeParse({ subjectId: SUBJECT, measuredOn: "1999-12-31", weightKg: 70 }).success).toBe(false);
    expect(log.safeParse({ subjectId: SUBJECT, measuredOn: "10/12/2026", weightKg: 70 }).success).toBe(false);
    expect(log.safeParse({ subjectId: SUBJECT, measuredOn: TODAY, weightKg: 9 }).success).toBe(false);
    expect(log.safeParse({ subjectId: SUBJECT, measuredOn: TODAY, weightKg: "" }).success).toBe(false);
    expect(log.safeParse({ subjectId: SUBJECT, measuredOn: TODAY, weightKg: 301 }).success).toBe(false);
    expect(log.safeParse({ subjectId: SUBJECT, measuredOn: TODAY, weightKg: 70, note: "x".repeat(141) }).success).toBe(false);
    expect(log.safeParse({ subjectId: "m1", measuredOn: TODAY, weightKg: 70 }).success).toBe(false);
  });

  it("meta: peso o null (quitar); fecha límite opcional y posterior a hoy", () => {
    const goal = bodyGoalSchema(TODAY);
    expect(goal.parse({ subjectId: SUBJECT, weightKg: "65", targetOn: "" })).toEqual({ subjectId: SUBJECT, weightKg: 65, targetOn: null });
    expect(goal.parse({ subjectId: SUBJECT, weightKg: null })).toEqual({ subjectId: SUBJECT, weightKg: null, targetOn: null });
    expect(goal.parse({ subjectId: SUBJECT, weightKg: 65, targetOn: "2027-03-01" }).targetOn).toBe("2027-03-01");
    expect(goal.safeParse({ subjectId: SUBJECT, weightKg: 65, targetOn: TODAY }).success).toBe(false);
    expect(goal.safeParse({ subjectId: SUBJECT, weightKg: 5 }).success).toBe(false);
  });

  it("borrar: id uuid; errores de las RPC se reconocen por su código", () => {
    expect(DeleteMeasurementSchema.safeParse({ id: SUBJECT }).success).toBe(true);
    expect(DeleteMeasurementSchema.safeParse({ id: "x" }).success).toBe(false);
    expect(bodyRpcError('P0001: META_SOLO_ADULTOS')).toBe("META_SOLO_ADULTOS");
    expect(bodyRpcError("otro error")).toBeNull();
    expect(bodyRpcError(undefined)).toBeNull();
  });
});
