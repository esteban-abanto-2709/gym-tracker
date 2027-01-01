import type { DaySession, SetValues } from "@/lib/daySession";
import { setMeasure, type SetMeasure } from "@/lib/setDisplay";
import type { EquipmentSheet, SetType } from "@/lib/types";

interface SummarySet extends SetValues {
  setType: SetType;
  performedAt: string;
  equipmentId: string | null;
}

export type Gain =
  | { kind: "weight"; from: number; to: number }
  | { kind: "reps"; amount: number; from: number }
  | { kind: "time"; amount: number; from: number };

export interface SummaryExercise {
  exerciseId: string;
  name: string;
  minutes: number;
  gain: Gain | null;
}

export interface WorkoutSummary {
  minutes: number;
  sets: number;
  exercises: SummaryExercise[];
}

const SAME_WEIGHT_KG = 0.25;

type WorkingSet = SetValues & { setType: SetType };

const working = (sets: WorkingSet[], measure: SetMeasure) =>
  sets.filter(
    (set) => set.setType === "WORKING" && setMeasure(set) === measure,
  );

const topWeight = (sets: WorkingSet[]) =>
  Math.max(...sets.map((set) => set.weight ?? 0));

function addedUp(
  now: WorkingSet[],
  before: WorkingSet[],
  value: "reps" | "durationSec",
): { amount: number; from: number } | null {
  const pairs = now
    .slice(0, before.length)
    .map((set, i) => [set[value] ?? 0, before[i][value] ?? 0]);
  const amount = pairs.reduce((sum, [a, b]) => sum + a - b, 0);
  const from = pairs.reduce((sum, [, b]) => sum + b, 0);
  return amount > 0 ? { amount, from } : null;
}

export function gainOver(before: WorkingSet[], now: WorkingSet[]): Gain | null {
  const lifted = working(now, "weight_reps");
  const liftedBefore = working(before, "weight_reps");
  if (lifted.length && liftedBefore.length) {
    const [from, to] = [topWeight(liftedBefore), topWeight(lifted)];
    if (to - from >= SAME_WEIGHT_KG) return { kind: "weight", from, to };
    if (from - to >= SAME_WEIGHT_KG) return null;
    const atTop = (set: WorkingSet) =>
      Math.abs((set.weight ?? 0) - to) < SAME_WEIGHT_KG;
    const more = addedUp(
      lifted.filter(atTop),
      liftedBefore.filter(atTop),
      "reps",
    );
    return more && { kind: "reps", ...more };
  }
  const reps = addedUp(working(now, "reps"), working(before, "reps"), "reps");
  if (reps) return { kind: "reps", ...reps };
  const time = addedUp(
    working(now, "time"),
    working(before, "time"),
    "durationSec",
  );
  return time && { kind: "time", ...time };
}

function exerciseGain(
  sets: SummarySet[],
  sheets: EquipmentSheet[],
): Gain | null {
  const gains = sheets.flatMap(({ equipmentId, last }) => {
    const own = sets.filter((set) => set.equipmentId === equipmentId);
    return gainOver(last.sets, own) ?? [];
  });
  return gains.find(({ kind }) => kind === "weight") ?? gains[0] ?? null;
}

function spentMs(
  sets: { exerciseId: string; at: number }[],
  start: number,
): Map<string, number> {
  const spent = new Map<string, number>();
  let previous = start;
  for (const { exerciseId, at } of [...sets].sort((a, b) => a.at - b.at)) {
    const passed = Math.max(0, at - previous);
    spent.set(exerciseId, (spent.get(exerciseId) ?? 0) + passed);
    previous = Math.max(previous, at);
  }
  return spent;
}

function wholeMinutes(spent: Map<string, number>, total: number) {
  const shares = [...spent].map(([id, ms]) => ({
    id,
    minutes: Math.floor(ms / 60_000),
    rest: ms % 60_000,
  }));
  let left = total - shares.reduce((sum, { minutes }) => sum + minutes, 0);
  for (const share of [...shares].sort((a, b) => b.rest - a.rest)) {
    if (left <= 0) break;
    share.minutes += 1;
    left -= 1;
  }
  return new Map(shares.map(({ id, minutes }) => [id, minutes]));
}

export function summarizeSession(session: DaySession): WorkoutSummary {
  const done = [
    ...session.exercises.flatMap(({ exerciseId, name, sets }) =>
      sets
        .filter((set) => set.status === "done")
        .map((set) => ({
          exerciseId,
          name,
          set: { ...set, performedAt: set.performedAt ?? session.startedAt },
        })),
    ),
    ...(session.freeSets ?? []).map(({ exerciseId, name, ...set }) => ({
      exerciseId,
      name,
      set: { ...set, setType: "WORKING" as const, equipmentId: null },
    })),
  ];
  const byExercise = new Map<string, { name: string; sets: SummarySet[] }>();
  for (const { exerciseId, name, set } of done) {
    const exercise = byExercise.get(exerciseId) ?? { name, sets: [] };
    exercise.sets.push(set);
    byExercise.set(exerciseId, exercise);
  }
  const sheets = new Map(
    session.exercises.map(({ exerciseId, sheet }) => [
      exerciseId,
      sheet?.byEquipment ?? [],
    ]),
  );
  const start = Date.parse(session.startedAt);
  const end = Math.max(
    start,
    ...done.map(({ set }) => Date.parse(set.performedAt)),
  );
  const minutes = Math.max(1, Math.round((end - start) / 60_000));
  const spent = wholeMinutes(
    spentMs(
      done.map(({ exerciseId, set }) => ({
        exerciseId,
        at: Date.parse(set.performedAt),
      })),
      start,
    ),
    minutes,
  );
  return {
    minutes,
    sets: done.length,
    exercises: [...byExercise].map(([exerciseId, { name, sets }]) => ({
      exerciseId,
      name,
      minutes: spent.get(exerciseId) ?? 0,
      gain: exerciseGain(sets, sheets.get(exerciseId) ?? []),
    })),
  };
}

export type Improved<K extends Gain["kind"]> = SummaryExercise & {
  gain: Extract<Gain, { kind: K }>;
};

const size = (gain: Gain) =>
  gain.kind === "weight" ? gain.to - gain.from : gain.amount;

export function improved<K extends Gain["kind"]>(
  exercises: SummaryExercise[],
  kind: K,
): Improved<K>[] {
  return exercises
    .filter((exercise): exercise is Improved<K> => exercise.gain?.kind === kind)
    .sort((a, b) => size(b.gain) - size(a.gain));
}
