import { plannedSetCount, setPlan, type SetPlan } from "@/lib/blocks";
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

  return fillSets(
    Array.from({ length: planned }, (_, index) => setPlan(blocks, index)),
    last,
  );
}

export function refillSets(
  blocks: RoutineBlock[],
  sets: (DaySet & { extra: boolean })[],
  last: LastTime | null,
): DaySet[] {
  const planned = plannedSetCount(blocks) > 0;
  const used = new Map<SetType, number>();
  return fillSets(
    sets.map((set, index) => {
      const { setType, step, extra } = set;
      const { targetReps, targetRepsMax, targetDurationSec } = set;
      const sameType =
        last?.sets.filter((done) => done.setType === setType) ?? [];
      const nth = used.get(setType) ?? 0;
      used.set(setType, nth + 1);
      const previous = (!extra && sameType[nth]) || sameType.at(-1);
      const measured = previous ? setMeasure(previous) : "weight_reps";
      return {
        setType,
        step,
        extra,
        targetReps,
        targetRepsMax,
        targetDurationSec,
        measure: planned ? set.measure : measured,
        pct: setPlan(blocks, index).pct,
      };
    }),
    last,
  );
}

function fillSets(
  plans: (SetPlan & { extra?: boolean })[],
  last: LastTime | null,
): DaySet[] {
  const done = last?.sets ?? [];
  const workingWeight =
    done.find((set) => set.setType === "WORKING")?.weight ?? null;
  const used = new Map<string, number>();

  return plans.map(({ pct, extra, ...plan }) => {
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
    const previous = (!extra && sameKind[nth]) || sameKind.at(-1);
    const timed = measure === "time";
    return {
      ...plan,
      weight: previous?.weight ?? null,
      reps: timed ? null : (previous?.reps ?? targetReps),
      durationSec: timed ? (previous?.durationSec ?? targetDurationSec) : null,
    };
  });
}
