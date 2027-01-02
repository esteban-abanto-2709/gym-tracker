import type { RoutineBlock } from "@/lib/types";

const KEY = "gymtrack-routine-drafts";

export const NEW_ROUTINE = "new";

export interface DraftStep {
  reps: string;
  pct: string;
}

export interface DraftBlock {
  key: string;
  kind: RoutineBlock["kind"];
  sets: string;
  reps: string;
  repsMax: string;
  durationSec: string;
  steps: DraftStep[];
}

export interface DraftItem {
  key: string;
  exerciseId: string;
  exerciseName: string;
  equipmentId?: string | null;
  blocks: DraftBlock[];
}

export interface RoutineDraft {
  name: string;
  items: DraftItem[];
}

const storageKey = (userId: string) => `${KEY}:${userId}`;

export function readRoutineDrafts(
  userId: string,
): Partial<Record<string, RoutineDraft>> {
  try {
    return JSON.parse(window.localStorage.getItem(storageKey(userId)) ?? "{}");
  } catch {
    return {};
  }
}

export function saveRoutineDraft(
  userId: string,
  id: string,
  draft: RoutineDraft,
): void {
  window.localStorage.setItem(
    storageKey(userId),
    JSON.stringify({ ...readRoutineDrafts(userId), [id]: draft }),
  );
}

export function clearRoutineDraft(userId: string, id: string): void {
  const { [id]: cleared, ...others } = readRoutineDrafts(userId);
  if (!cleared) return;
  if (Object.keys(others).length === 0)
    window.localStorage.removeItem(storageKey(userId));
  else window.localStorage.setItem(storageKey(userId), JSON.stringify(others));
}

const content = ({ name, items }: RoutineDraft) =>
  JSON.stringify([
    name.trim(),
    items.map(({ exerciseId, equipmentId, blocks }) => [
      exerciseId,
      equipmentId ?? null,
      blocks.map(({ kind, sets, reps, repsMax, durationSec, steps }) => [
        kind,
        sets,
        reps,
        repsMax,
        durationSec,
        steps.map((step) => [step.reps, step.pct]),
      ]),
    ]),
  ]);

export const sameRoutine = (a: RoutineDraft, b: RoutineDraft): boolean =>
  content(a) === content(b);
