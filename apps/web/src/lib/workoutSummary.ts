import type { DaySession, SetValues } from "@/lib/daySession";
import { setPosition } from "@/lib/setRow";
import type { SetType } from "@/lib/types";

interface SummarySet extends SetValues {
  clientId: string;
  setType: SetType;
  performedAt: string;
}

export interface SummaryExercise {
  exerciseId: string;
  name: string;
  sets: (SummarySet & { position: number })[];
}

export interface WorkoutSummary {
  minutes: number;
  sets: number;
  exercises: SummaryExercise[];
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
      set: { ...set, setType: "WORKING" as const },
    })),
  ];
  const byExercise = new Map<string, { name: string; sets: SummarySet[] }>();
  for (const { exerciseId, name, set } of done) {
    const exercise = byExercise.get(exerciseId) ?? { name, sets: [] };
    exercise.sets.push(set);
    byExercise.set(exerciseId, exercise);
  }
  const start = Date.parse(session.startedAt);
  const end = Math.max(
    start,
    ...done.map(({ set }) => Date.parse(set.performedAt)),
  );
  return {
    minutes: Math.max(1, Math.round((end - start) / 60_000)),
    sets: done.length,
    exercises: [...byExercise].map(([exerciseId, { name, sets }]) => ({
      exerciseId,
      name,
      sets: sets.map((set, i) => ({ ...set, position: setPosition(sets, i) })),
    })),
  };
}
