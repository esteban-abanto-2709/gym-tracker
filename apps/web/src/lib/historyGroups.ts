import { setPosition } from "@/lib/setRow";
import type { SetType, Workout } from "@/lib/types";

export interface HistoryGroup {
  key: string;
  exerciseId: string;
  name: string;
  equipmentId: string | null;
  equipment: string | null;
  routineId: string | null;
  sets: (Workout & {
    durationSec: number | null;
    setType: SetType;
    position: number;
  })[];
}

export function groupByExercise(newestFirst: Workout[]): HistoryGroup[] {
  const groups = new Map<string, Workout[]>();
  for (const set of [...newestFirst].reverse()) {
    const key = `${set.exerciseId}|${set.equipmentId ?? ""}`;
    groups.set(key, [...(groups.get(key) ?? []), set]);
  }
  return [...groups].map(([key, own]) => {
    const typed = own.map((set) => ({
      ...set,
      durationSec: set.durationSec ?? null,
      setType: set.setType ?? ("WORKING" as const),
    }));
    return {
      key,
      exerciseId: own[0].exerciseId,
      name: own[0].exercise.name,
      equipmentId: own[0].equipmentId ?? null,
      equipment: own[0].equipment?.name ?? null,
      routineId: own.find((set) => set.routineId)?.routineId ?? null,
      sets: typed.map((set, i) => ({
        ...set,
        position: setPosition(typed, i),
      })),
    };
  });
}
