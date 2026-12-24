import { formatDuration } from "@/lib/setDisplay";
import type { ExerciseProgress, ProgressPoint } from "@/lib/types";

const DAY_MS = 86_400_000;
const MAX_GAP_DAYS = 21;

export interface ChartPoint {
  at: number;
  value: number | null;
  weight: number | null;
  reps: number | null;
}

export function chartPoints(points: ProgressPoint[]): ChartPoint[] {
  return points.flatMap((point, i) => {
    const at = Date.parse(point.at);
    const before = i > 0 ? Date.parse(points[i - 1].at) : at;
    const own = { ...point, at };
    if (at - before <= MAX_GAP_DAYS * DAY_MS) return [own];
    const gap = {
      at: (at + before) / 2,
      value: null,
      weight: null,
      reps: null,
    };
    return [gap, own];
  });
}

export function change(points: ProgressPoint[]): number | null {
  if (points.length < 2) return null;
  const difference = points[points.length - 1].value - points[0].value;
  return Math.round(difference * 10) / 10;
}

export function showValue(
  value: number,
  measure: ExerciseProgress["measure"],
): string {
  if (measure === "time") {
    const { value: time, unit } = formatDuration(Math.round(value));
    return `${time} ${unit}`;
  }
  return `${value} ${measure === "reps" ? "reps" : "kg"}`;
}
