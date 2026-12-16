import { addDays, daysBetween } from "@/core/dates";

/**
 * Body Architect, nivel 1 (MVP): cálculos puros del historial de peso y la meta.
 * Sin IA ni estimaciones de fecha (nivel 2). Solo kg.
 */

export type Measurement = {
  id: string;
  /** Fecha ISO (YYYY-MM-DD). */
  measuredOn: string;
  weightKg: number;
  note: string | null;
};

export type BodyGoal = {
  weightKg: number;
  startWeightKg: number;
  /** Fecha ISO en que se fijó la meta. */
  startOn: string;
  /** Fecha límite opcional elegida por la persona (no es una estimación). */
  targetOn: string | null;
};

/** Ventana de la media móvil (días naturales, incluido el del registro). */
export const MOVING_AVERAGE_DAYS = 7;

/** Edad mínima para fijar una meta de peso (menores: solo registro, sin metas de pérdida). */
export const GOAL_MIN_AGE = 18;

const round1 = (value: number) => Math.round(value * 10) / 10;

/** Registros ordenados por fecha ascendente (copia). */
export function sortByDate(measurements: readonly Measurement[]): Measurement[] {
  return [...measurements].sort((a, b) => a.measuredOn.localeCompare(b.measuredOn));
}

/**
 * Media móvil de 7 días: para cada registro, el promedio de los registros de los 7 días que
 * terminan en su fecha. Suaviza el ruido diario (agua, sal, horario de la báscula).
 */
export function movingAverage(
  measurements: readonly Measurement[],
  days = MOVING_AVERAGE_DAYS,
): { measuredOn: string; weightKg: number }[] {
  const sorted = sortByDate(measurements);
  return sorted.map((point) => {
    const from = addDays(point.measuredOn, -(days - 1));
    const window = sorted.filter((other) => other.measuredOn >= from && other.measuredOn <= point.measuredOn);
    const avg = window.reduce((sum, other) => sum + other.weightKg, 0) / window.length;
    return { measuredOn: point.measuredOn, weightKg: round1(avg) };
  });
}

/** Media móvil del último registro, o null sin registros. */
export function currentTrend(measurements: readonly Measurement[]): number | null {
  const averages = movingAverage(measurements);
  return averages.at(-1)?.weightKg ?? null;
}

/**
 * Cambio de la media móvil en los últimos `days` días: tendencia de hoy menos la tendencia del
 * último registro que tenga al menos `days` días de antigüedad. Null si no hay con qué comparar.
 */
export function trendChange(measurements: readonly Measurement[], days: number): number | null {
  const averages = movingAverage(measurements);
  const last = averages.at(-1);
  if (!last) return null;
  const cutoff = addDays(last.measuredOn, -days);
  const before = averages.filter((point) => point.measuredOn <= cutoff).at(-1);
  if (!before) return null;
  return round1(last.weightKg - before.weightKg);
}

export type Progress = {
  /** Primer registro (o el peso de partida de la meta, si existe). */
  initialKg: number | null;
  /** Último registro: el peso vigente. */
  currentKg: number | null;
  /** Media móvil de 7 días al último registro. */
  trendKg: number | null;
  goalKg: number | null;
  /** Avance hacia la meta (0 a 100), con la media móvil; null sin meta. */
  percent: number | null;
  /** kg que faltan para la meta (positivo = falta bajar, negativo = falta subir). */
  remainingKg: number | null;
  /** true si la meta ya se alcanzó (con la media móvil). */
  reached: boolean;
  change7: number | null;
  change30: number | null;
  /** Días que faltan para la fecha límite elegida (no es una estimación). */
  daysLeft: number | null;
};

/**
 * Progreso vs. la meta. El avance se mide con la media móvil (no con el último dato suelto) para
 * que un día con retención de agua no «borre» semanas de trabajo. Se limita a 0–100 %.
 */
export function computeProgress(
  measurements: readonly Measurement[],
  goal: BodyGoal | null,
  today: string,
): Progress {
  const sorted = sortByDate(measurements);
  const currentKg = sorted.at(-1)?.weightKg ?? null;
  const trendKg = currentTrend(sorted);
  const initialKg = goal?.startWeightKg ?? sorted[0]?.weightKg ?? null;

  let percent: number | null = null;
  let remainingKg: number | null = null;
  let reached = false;
  if (goal && trendKg !== null) {
    const total = goal.startWeightKg - goal.weightKg;
    const done = goal.startWeightKg - trendKg;
    remainingKg = round1(trendKg - goal.weightKg);
    if (total === 0) {
      percent = 100;
      reached = true;
    } else {
      const ratio = done / total;
      percent = Math.round(Math.min(1, Math.max(0, ratio)) * 100);
      reached = ratio >= 1;
    }
  }

  return {
    initialKg,
    currentKg,
    trendKg,
    goalKg: goal?.weightKg ?? null,
    percent,
    remainingKg,
    reached,
    change7: trendChange(sorted, 7),
    change30: trendChange(sorted, 30),
    daysLeft: goal?.targetOn ? daysBetween(today, goal.targetOn) : null,
  };
}

/** ¿La persona puede tener meta de peso? Solo adultos con edad conocida. */
export function canHaveGoal(age: number | null): boolean {
  return age !== null && age >= GOAL_MIN_AGE;
}

/** Advertencias de una meta (no bloquean; la base solo valida el rango 10–300 kg). */
export function goalWarnings(goalKg: number, heightCm: number | null): string[] {
  if (!heightCm) return [];
  const bmi = goalKg / (heightCm / 100) ** 2;
  const warnings: string[] = [];
  if (bmi < 18.5) {
    warnings.push(`Con esa meta tu IMC sería de ${bmi.toFixed(1)} (bajo peso). Consúltalo con un profesional de la salud.`);
  }
  return warnings;
}

// ---------------------------------------------------------------------------
// Gráfica (geometría pura, para el SVG propio)
// ---------------------------------------------------------------------------

export type ChartPoint = { x: number; y: number; measuredOn: string; weightKg: number };

export type ChartGeometry = {
  width: number;
  height: number;
  points: ChartPoint[];
  trend: ChartPoint[];
  /** y de la línea de meta, o null. */
  goalY: number | null;
  /** Marcas del eje y (kg redondos). */
  yTicks: { y: number; kg: number }[];
  /** Fechas extremas del eje x. */
  from: string;
  to: string;
};

export type ChartPadding = { top: number; right: number; bottom: number; left: number };

const DEFAULT_PADDING: ChartPadding = { top: 12, right: 12, bottom: 24, left: 36 };

/** Paso «bonito» de las marcas del eje y para un rango en kg. */
function niceStep(range: number): number {
  for (const step of [0.5, 1, 2, 5, 10, 20, 50]) {
    if (range / step <= 5) return step;
  }
  return 100;
}

/**
 * Escala los registros (y la meta) a coordenadas del SVG. El eje x es el tiempo real (no un índice),
 * así los huecos entre registros se ven como huecos. Null sin registros.
 */
export function chartGeometry(
  measurements: readonly Measurement[],
  goalKg: number | null,
  width: number,
  height: number,
  padding: ChartPadding = DEFAULT_PADDING,
): ChartGeometry | null {
  const sorted = sortByDate(measurements);
  if (sorted.length === 0) return null;
  const from = sorted[0]!.measuredOn;
  const to = sorted.at(-1)!.measuredOn;
  const spanDays = Math.max(1, daysBetween(from, to));

  const values = sorted.map((point) => point.weightKg);
  if (goalKg !== null) values.push(goalKg);
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (max - min < 2) {
    const mid = (max + min) / 2;
    min = mid - 1;
    max = mid + 1;
  }
  const step = niceStep(max - min);
  min = Math.floor(min / step) * step;
  max = Math.ceil(max / step) * step;

  const plotW = width - padding.left - padding.right;
  const plotH = height - padding.top - padding.bottom;
  const x = (date: string) =>
    sorted.length === 1 ? padding.left + plotW / 2 : padding.left + (daysBetween(from, date) / spanDays) * plotW;
  const y = (kg: number) => padding.top + (1 - (kg - min) / (max - min)) * plotH;
  const toPoint = (point: { measuredOn: string; weightKg: number }): ChartPoint => ({
    x: Math.round(x(point.measuredOn) * 10) / 10,
    y: Math.round(y(point.weightKg) * 10) / 10,
    measuredOn: point.measuredOn,
    weightKg: point.weightKg,
  });

  const yTicks: { y: number; kg: number }[] = [];
  for (let kg = min; kg <= max + 1e-9; kg += step) {
    yTicks.push({ y: Math.round(y(kg) * 10) / 10, kg: round1(kg) });
  }

  return {
    width,
    height,
    points: sorted.map(toPoint),
    trend: movingAverage(sorted).map(toPoint),
    goalY: goalKg === null ? null : Math.round(y(goalKg) * 10) / 10,
    yTicks,
    from,
    to,
  };
}

/** Atributo `d` de una polilínea SVG. */
export function linePath(points: readonly { x: number; y: number }[]): string {
  return points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x} ${point.y}`).join(" ");
}
