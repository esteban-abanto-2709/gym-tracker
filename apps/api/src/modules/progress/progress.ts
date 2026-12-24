import { toLocalDateString } from '@/common/timezone.util';

export type ProgressSet = {
  exerciseId: string;
  equipmentId: string | null;
  sessionId: string | null;
  weight: number | null;
  reps: number | null;
  durationSec: number | null;
  createdAt: Date;
};

export type ProgressMeasure = 'weight_reps' | 'reps' | 'time';

export type ProgressPoint = {
  at: Date;
  value: number;
  weight: number | null;
  reps: number | null;
};

export type ExerciseProgress = {
  exerciseId: string;
  equipmentId: string | null;
  measure: ProgressMeasure;
  sessions: number;
  avgWeight: number | null;
  avgReps: number | null;
  avgDurationSec: number | null;
  points: ProgressPoint[];
};

const round = (value: number) => Math.round(value * 10) / 10;

const measureOf = (set: ProgressSet): ProgressMeasure => {
  if (set.durationSec != null) return 'time';
  return set.weight ? 'weight_reps' : 'reps';
};

export const estimatedStrength = (weight: number, reps: number) =>
  reps === 1 ? weight : round(weight * (1 + reps / 30));

function valueOf(set: ProgressSet): number {
  const reps = set.reps ?? 0;
  switch (measureOf(set)) {
    case 'time':
      return set.durationSec ?? 0;
    case 'reps':
      return reps;
    case 'weight_reps':
      return reps > 0 ? estimatedStrength(set.weight ?? 0, reps) : 0;
  }
}

function groupBy(sets: ProgressSet[], keyOf: (set: ProgressSet) => string) {
  const groups = new Map<string, ProgressSet[]>();
  for (const set of sets) {
    const key = keyOf(set);
    const group = groups.get(key);
    if (group) group.push(set);
    else groups.set(key, [set]);
  }
  return [...groups.values()];
}

function average(
  sets: ProgressSet[],
  field: 'weight' | 'reps' | 'durationSec',
) {
  const values = sets.flatMap((set) => set[field] ?? []);
  if (values.length === 0) return null;
  return round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function pointOf(session: ProgressSet[]): ProgressPoint {
  const best = session.reduce((a, b) => (valueOf(b) > valueOf(a) ? b : a));
  return {
    at: session[0].createdAt,
    value: valueOf(best),
    weight: best.weight,
    reps: best.reps,
  };
}

export function progressByExercise(sets: ProgressSet[]): ExerciseProgress[] {
  const oldestFirst = sets
    .filter((set) => valueOf(set) > 0)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const lastAt = (group: ProgressSet[]) =>
    group[group.length - 1].createdAt.getTime();

  return groupBy(
    oldestFirst,
    (set) => `${set.exerciseId}|${set.equipmentId ?? ''}`,
  )
    .sort((a, b) => lastAt(b) - lastAt(a))
    .map((group) => {
      const { exerciseId, equipmentId } = group[0];
      const measure = measureOf(group[group.length - 1]);
      const comparable = group.filter((set) => measureOf(set) === measure);
      const sessions = groupBy(
        comparable,
        (set) => set.sessionId ?? toLocalDateString(set.createdAt),
      );
      return {
        exerciseId,
        equipmentId,
        measure,
        sessions: sessions.length,
        avgWeight:
          measure === 'weight_reps' ? average(comparable, 'weight') : null,
        avgReps: measure === 'time' ? null : average(comparable, 'reps'),
        avgDurationSec: average(comparable, 'durationSec'),
        points: sessions.map(pointOf),
      };
    });
}
