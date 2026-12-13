import { plannedSetCount, setPlan } from "@/lib/blocks";
import { setMeasure, type SetMeasure } from "@/lib/setDisplay";
import type { EquipmentSheet, RoutineBlock, SetType } from "@/lib/types";
import { roundHalf } from "@/lib/units";

type LastTime = EquipmentSheet["last"];

export interface DaySet {
  setType: SetType;
  step: number | null;
  measure: SetMeasure;
  weight: number | null;
  reps: number | null;
  durationSec: number | null;
  targetReps: number | null;
  targetRepsMax: number | null;
  targetDurationSec: number | null;
}

const emptySet: DaySet = {
  setType: "WORKING",
  step: null,
  measure: "weight_reps",
  weight: null,
  reps: null,
  durationSec: null,
  targetReps: null,
  targetRepsMax: null,
  targetDurationSec: null,
};

export function daySets(
  blocks: RoutineBlock[],
  last: LastTime | null,
): DaySet[] {
  const done = last?.sets ?? [];
  const planned = plannedSetCount(blocks);
  if (planned === 0) {
    if (done.length === 0) return [emptySet];
    return done.map((set) => ({
      ...emptySet,
      ...set,
      measure: setMeasure(set),
    }));
  }

  const workingWeight =
    done.find((set) => set.setType === "WORKING")?.weight ?? null;
  const used = new Map<string, number>();

  return Array.from({ length: planned }, (_, index) => {
    const { pct, ...plan } = setPlan(blocks, index);
    const { setType, step, measure, targetReps, targetDurationSec } = plan;

    if (setType === "RAMP") {
      const previous = done.find(
        (set) => set.setType === "RAMP" && set.step === step,
      );
      const fromPct =
        pct != null && workingWeight != null
          ? roundHalf((workingWeight * pct) / 100)
          : null;
      return {
        ...plan,
        weight: previous?.weight ?? fromPct,
        reps: targetReps ?? previous?.reps ?? null,
        durationSec: null,
      };
    }

    const sameKind = done.filter(
      (set) =>
        set.setType === setType &&
        (setType !== "WORKING" || setMeasure(set) === measure),
    );
    const kind = `${setType}|${measure}`;
    const nth = used.get(kind) ?? 0;
    used.set(kind, nth + 1);
    const previous = sameKind[nth] ?? sameKind.at(-1);
    const timed = measure === "time";
    return {
      ...plan,
      weight: previous?.weight ?? null,
      reps: timed ? null : (previous?.reps ?? targetReps),
      durationSec: timed ? (previous?.durationSec ?? targetDurationSec) : null,
    };
  });
}
