import type { SessionSet, SetValues } from "@/lib/daySession";
import { formatClock, type SetMeasure } from "@/lib/setDisplay";
import { validCount, validWeight } from "@/lib/setInput";
import type { SetType } from "@/lib/types";
import { convertWeight, toKg, type Unit } from "@/lib/units";

export const showWeight = (weight: number | null, unit: Unit): string =>
  weight == null ? "" : String(convertWeight(weight, "kg", unit));

export const readWeight = (value: string, unit: Unit): number | null =>
  validWeight(value) ? toKg(Number(value), unit) : null;

export const readCount = (value: string): number | null =>
  validCount(value) ? Number(value) : null;

export function showValues(
  { weight, reps, durationSec }: SetValues,
  measure: SetMeasure,
  unit: Unit,
): string {
  if (measure === "time") return formatClock(durationSec ?? 0);
  if (measure === "reps") return String(reps ?? "");
  return `${showWeight(weight, unit)} × ${reps ?? ""}`;
}

export function previousValues(set: SessionSet, unit: Unit): string | null {
  if (!set.last) return null;
  const before = showValues(set.last, set.measure, unit);
  return before === showValues(set, set.measure, unit) ? null : before;
}

export function setPosition(
  sets: { setType: SetType }[],
  index: number,
): number {
  const { setType } = sets[index];
  return sets.slice(0, index + 1).filter((set) => set.setType === setType)
    .length;
}
