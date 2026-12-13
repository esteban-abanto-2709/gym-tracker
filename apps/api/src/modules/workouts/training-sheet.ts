import type { SetType } from '@prisma/client';
import { toLocalDateString } from '@/common/timezone.util';
import {
  computeStreak,
  groupSessions,
  type ExerciseSession,
  type StreakSet,
  type StreakTarget,
  type Suggestion,
} from './streak';

const MAX_SESSIONS = 8;

export type SheetSet = StreakSet & {
  setType: SetType;
  step: number | null;
};

export type LastTime = {
  date: string;
  sets: {
    setType: SetType;
    step: number | null;
    weight: number | null;
    reps: number | null;
    durationSec: number | null;
  }[];
};

export type EquipmentSheet = {
  equipmentId: string | null;
  streak: number | null;
  suggestion: Suggestion;
  last: LastTime;
  sessions: ExerciseSession[];
};

export type TrainingSheet = {
  exerciseId: string;
  equipmentId: string | null;
  byEquipment: EquipmentSheet[];
};

export type SheetContext = {
  routineId?: string;
  target: StreakTarget | null;
  tz?: string;
  now: Date;
};

function groupBy<K>(sets: SheetSet[], keyOf: (set: SheetSet) => K) {
  const groups = new Map<K, SheetSet[]>();
  for (const set of sets) {
    const key = keyOf(set);
    const group = groups.get(key);
    if (group) group.push(set);
    else groups.set(key, [set]);
  }
  return groups;
}

const isWorking = (set: SheetSet) => set.setType === 'WORKING';

function lastTime(
  newestFirst: SheetSet[],
  routineId?: string,
  tz?: string,
): LastTime {
  const groups = [
    ...groupBy(
      newestFirst,
      (set) =>
        `${set.sessionId ?? toLocalDateString(set.createdAt, tz)}|${set.routineId ?? ''}`,
    ).values(),
  ];
  const worked = groups.filter((group) => group.some(isWorking));
  const chosen =
    worked.find((group) => routineId && group[0].routineId === routineId) ??
    worked[0] ??
    groups[0];
  const sets = [...chosen].sort(
    (a, b) =>
      a.createdAt.getTime() - b.createdAt.getTime() ||
      (a.step ?? 0) - (b.step ?? 0),
  );
  return {
    date: toLocalDateString(sets[0].createdAt, tz),
    sets: sets.map((set) => ({
      setType: set.setType,
      step: set.step,
      weight: set.weight,
      reps: set.reps,
      durationSec: set.durationSec ?? null,
    })),
  };
}

export function sheetByEquipment(
  sets: SheetSet[],
  { routineId, target, tz, now }: SheetContext,
): EquipmentSheet[] {
  const newestFirst = [...sets].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  );
  return [...groupBy(newestFirst, (set) => set.equipmentId)].map(
    ([equipmentId, own]) => {
      const sessions = groupSessions(own.filter(isWorking), tz);
      const streak = target ? computeStreak(sessions, target, now) : null;
      return {
        equipmentId,
        streak: streak?.streak ?? null,
        suggestion: streak?.suggestion ?? null,
        last: lastTime(own, routineId, tz),
        sessions: sessions.slice(0, MAX_SESSIONS),
      };
    },
  );
}
