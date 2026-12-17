import { daySets, refillSets, type DaySet } from "@/lib/daySets";
import {
  newClientId,
  removePendingSet,
  savePendingSet,
  setMoment,
  type PendingSet,
} from "@/lib/pendingSets";
import { describeSet, setMeasure } from "@/lib/setDisplay";
import { setInputComplete } from "@/lib/setInput";
import type {
  EquipmentSheet,
  Exercise,
  Routine,
  RoutineBlock,
  RoutineSheet,
  TrainingSheet,
} from "@/lib/types";

export const SESSION_GAP_MS = 3 * 60 * 60 * 1000;

const KEY = "gymtrack-day-session";
const FINISHED_KEY = "gymtrack-finished-session";
const HINT_KEY = "gymtrack-swipe-learned";

export type SetStatus = "pending" | "done" | "skipped";

export type SetValues = Pick<DaySet, "weight" | "reps" | "durationSec">;

export interface SessionSet extends DaySet {
  clientId: string;
  status: SetStatus;
  extra: boolean;
  last: SetValues | null;
  performedAt: string | null;
  equipmentId: string | null;
}

export interface SessionExercise {
  id: string;
  exerciseId: string;
  name: string;
  equipmentId: string | null;
  startEquipmentId: string | null;
  added: boolean;
  insteadOf: string | null;
  replaced: SessionExercise | null;
  blocks: RoutineBlock[];
  sheet: TrainingSheet | null;
  sets: SessionSet[];
}

export interface FreeSet extends SetValues {
  clientId: string;
  exerciseId: string;
  name: string;
  performedAt: string;
}

export interface DaySession {
  sessionId: string;
  userId: string;
  routineId: string;
  routineName: string;
  startedAt: string;
  exercises: SessionExercise[];
  freeSets?: FreeSet[];
}

type Saved<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

type SavedExercise = Saved<
  Omit<SessionExercise, "sets">,
  "id" | "startEquipmentId" | "added" | "insteadOf" | "replaced"
> & { sets: Saved<SessionSet, "equipmentId">[] };

type SavedSession = Omit<DaySession, "exercises"> & {
  exercises: SavedExercise[];
};

const valuesOf = ({ weight, reps, durationSec }: SetValues): SetValues => ({
  weight,
  reps,
  durationSec,
});

function lastValues(
  set: DaySet,
  last: EquipmentSheet["last"] | null,
): SetValues | null {
  const known = last?.sets.some(
    (done) =>
      done.setType === set.setType &&
      (set.setType !== "RAMP" || done.step === set.step) &&
      (set.setType !== "WORKING" || setMeasure(done) === set.measure),
  );
  return known ? valuesOf(set) : null;
}

export function equipmentSheet(
  exercise: Pick<SessionExercise, "equipmentId" | "sheet">,
): EquipmentSheet | null {
  return (
    exercise.sheet?.byEquipment.find(
      (own) => own.equipmentId === exercise.equipmentId,
    ) ?? null
  );
}

function sessionExercise({
  exerciseId,
  name,
  equipmentId,
  blocks,
  sheet,
}: Pick<
  SessionExercise,
  "exerciseId" | "name" | "equipmentId" | "blocks" | "sheet"
>): SessionExercise {
  const last = equipmentSheet({ equipmentId, sheet })?.last ?? null;
  return {
    id: newClientId(),
    exerciseId,
    name,
    equipmentId,
    startEquipmentId: equipmentId,
    added: false,
    insteadOf: null,
    replaced: null,
    blocks,
    sheet,
    sets: daySets(blocks, last).map((set) => ({
      ...set,
      clientId: newClientId(),
      status: "pending",
      extra: false,
      last: lastValues(set, last),
      performedAt: null,
      equipmentId: null,
    })),
  };
}

export const pickedExercise = (
  { id, name }: Pick<Exercise, "id" | "name">,
  sheet: TrainingSheet | null,
): SessionExercise =>
  sessionExercise({
    exerciseId: id,
    name,
    equipmentId: sheet?.equipmentId ?? null,
    blocks: [],
    sheet,
  });

export function createDaySession(
  userId: string,
  routine: Routine,
  routineSheet: RoutineSheet,
): DaySession {
  return {
    sessionId: newClientId(),
    userId,
    routineId: routine.id,
    routineName: routine.name,
    startedAt: new Date().toISOString(),
    exercises: routine.items.map((item) => {
      const sheet =
        routineSheet.items.find((own) => own.position === item.position) ??
        null;
      return sessionExercise({
        exerciseId: item.exerciseId,
        name: item.exercise.name,
        equipmentId: item.equipmentId ?? sheet?.equipmentId ?? null,
        blocks: item.blocks,
        sheet,
      });
    }),
  };
}

export function isComplete(set: SessionSet): boolean {
  return setInputComplete(set.measure, {
    weight: String(set.weight ?? ""),
    reps: String(set.reps ?? ""),
    seconds: String(set.durationSec ?? ""),
  });
}

const putExercises = (
  session: DaySession,
  index: number,
  ...exercises: SessionExercise[]
): DaySession => ({
  ...session,
  exercises: session.exercises.flatMap((exercise, i) =>
    i === index ? exercises : [exercise],
  ),
});

function changeSets(
  session: DaySession,
  index: number,
  change: (sets: SessionSet[]) => SessionSet[],
): DaySession {
  const exercise = session.exercises[index];
  return putExercises(session, index, {
    ...exercise,
    sets: change(exercise.sets),
  });
}

function followEquipment(exercise: SessionExercise): SessionExercise {
  const last = equipmentSheet(exercise)?.last ?? null;
  const filled = refillSets(exercise.blocks, exercise.sets, last);
  return {
    ...exercise,
    sets: exercise.sets.map((set, i) =>
      set.status === "done"
        ? set
        : {
            ...set,
            ...filled[i],
            last: set.extra ? null : lastValues(filled[i], last),
          },
    ),
  };
}

function findSet(session: DaySession, clientId: string) {
  for (const [index, { sets }] of session.exercises.entries()) {
    const at = sets.findIndex((set) => set.clientId === clientId);
    if (at >= 0) return { index, at, sets, set: sets[at] };
  }
  return null;
}

function patchSet(
  session: DaySession,
  index: number,
  clientId: string,
  patch: Partial<SessionSet>,
): DaySession {
  return changeSets(session, index, (sets) =>
    sets.map((set) => (set.clientId === clientId ? { ...set, ...patch } : set)),
  );
}

export function advanceSet(session: DaySession, clientId: string): DaySession {
  const found = findSet(session, clientId);
  if (!found) return session;
  const { index, set } = found;
  if (set.status === "skipped")
    return patchSet(session, index, clientId, { status: "pending" });
  if (set.status === "done" || !isComplete(set)) return session;
  return patchSet(session, index, clientId, {
    status: "done",
    performedAt: new Date().toISOString(),
    equipmentId: session.exercises[index].equipmentId,
  });
}

export function retreatSet(session: DaySession, clientId: string): DaySession {
  const found = findSet(session, clientId);
  if (!found || found.set.status === "skipped") return session;
  const { index, at, set } = found;
  if (set.status === "done") {
    const undone = patchSet(session, index, clientId, {
      status: "pending",
      performedAt: null,
      equipmentId: null,
    });
    const exercise = undone.exercises[index];
    return set.equipmentId === exercise.equipmentId
      ? undone
      : patchSet(undone, index, clientId, followEquipment(exercise).sets[at]);
  }
  if (set.extra)
    return changeSets(session, index, (sets) =>
      sets.filter((other) => other.clientId !== clientId),
    );
  return patchSet(session, index, clientId, { status: "skipped" });
}

export function weightFollowers(
  session: DaySession,
  clientId: string,
): string[] {
  const found = findSet(session, clientId);
  if (!found || found.set.setType === "RAMP") return [];
  return found.sets
    .slice(found.at + 1)
    .filter(
      (set) =>
        set.status === "pending" &&
        set.setType !== "RAMP" &&
        set.measure === "weight_reps" &&
        set.weight === found.set.weight,
    )
    .map((set) => set.clientId);
}

export function editSet(
  session: DaySession,
  clientId: string,
  patch: Partial<SetValues>,
  followers = weightFollowers(session, clientId),
): DaySession {
  const found = findSet(session, clientId);
  if (!found) return session;
  if (found.set.status === "done" && !isComplete({ ...found.set, ...patch }))
    return session;
  const { weight } = patch;
  return changeSets(session, found.index, (sets) =>
    sets.map((set) => {
      if (set.clientId === clientId) return { ...set, ...patch };
      if (
        weight !== undefined &&
        set.status === "pending" &&
        followers.includes(set.clientId)
      )
        return { ...set, weight };
      return set;
    }),
  );
}

export function addSet(session: DaySession, index: number): DaySession {
  return changeSets(session, index, (sets) => {
    const source =
      sets.findLast((set) => set.setType !== "RAMP") ?? sets.at(-1);
    if (!source) return sets;
    return [
      ...sets,
      {
        ...source,
        setType: "WORKING",
        step: null,
        clientId: newClientId(),
        status: "pending",
        extra: true,
        last: null,
        performedAt: null,
        equipmentId: null,
      },
    ];
  });
}

export function skipPending(session: DaySession, index: number): DaySession {
  return changeSets(session, index, (sets) =>
    sets
      .filter((set) => set.status !== "pending" || !set.extra)
      .map((set) =>
        set.status === "pending" ? { ...set, status: "skipped" } : set,
      ),
  );
}

export function restoreSkipped(session: DaySession, index: number): DaySession {
  return changeSets(session, index, (sets) =>
    sets.map((set) =>
      set.status === "skipped" ? { ...set, status: "pending" } : set,
    ),
  );
}

export const hasStatus = (exercise: SessionExercise, status: SetStatus) =>
  exercise.sets.some((set) => set.status === status);

export const isSkipped = (exercise: SessionExercise) =>
  exercise.sets.every((set) => set.status === "skipped");

export const canChangeEquipment = (exercise: SessionExercise) =>
  exercise.equipmentId !== exercise.startEquipmentId ||
  exercise.sets.some((set) => set.measure !== "time");

export const canRestoreOriginal = (exercise: SessionExercise) =>
  exercise.replaced !== null && !hasStatus(exercise, "done");

export const canRemove = (exercise: SessionExercise) =>
  exercise.added && !hasStatus(exercise, "done");

export function takenExerciseIds(session: DaySession): Set<string> {
  return new Set(
    session.exercises.flatMap((exercise) =>
      exercise.replaced && canRestoreOriginal(exercise)
        ? [exercise.exerciseId, exercise.replaced.exerciseId]
        : [exercise.exerciseId],
    ),
  );
}

export function changeEquipment(
  session: DaySession,
  index: number,
  equipmentId: string | null,
): DaySession {
  const exercise = session.exercises[index];
  if (exercise.equipmentId === equipmentId) return session;
  return putExercises(
    session,
    index,
    followEquipment({ ...exercise, equipmentId }),
  );
}

export function replaceExercise(
  session: DaySession,
  index: number,
  substitute: SessionExercise,
): DaySession {
  const exercise = session.exercises[index];
  if (hasStatus(exercise, "done")) {
    const finished = skipPending(session, index);
    return putExercises(finished, index, finished.exercises[index], {
      ...substitute,
      added: true,
      insteadOf: exercise.name,
    });
  }
  const replaced = exercise.replaced ?? exercise;
  return putExercises(session, index, {
    ...substitute,
    added: exercise.added,
    insteadOf: replaced.name,
    replaced,
  });
}

export function restoreOriginal(
  session: DaySession,
  index: number,
): DaySession {
  const exercise = session.exercises[index];
  return exercise.replaced && canRestoreOriginal(exercise)
    ? putExercises(session, index, exercise.replaced)
    : session;
}

export const addExercise = (
  session: DaySession,
  exercise: SessionExercise,
): DaySession => ({
  ...session,
  exercises: [...session.exercises, { ...exercise, added: true }],
});

export const removeExercise = (
  session: DaySession,
  index: number,
): DaySession =>
  canRemove(session.exercises[index]) ? putExercises(session, index) : session;

function latestDone(session: DaySession) {
  let latest: { index: number; performedAt: string } | null = null;
  for (const [index, { sets }] of session.exercises.entries())
    for (const { status, performedAt } of sets)
      if (
        status === "done" &&
        performedAt &&
        (!latest || performedAt > latest.performedAt)
      )
        latest = { index, performedAt };
  return latest;
}

export const restingSince = (session: DaySession): string | undefined =>
  latestDone(session)?.performedAt;

export function currentSetId(session: DaySession): string | null {
  const from = latestDone(session)?.index ?? 0;
  const { exercises } = session;
  for (const { sets } of [
    ...exercises.slice(from),
    ...exercises.slice(0, from),
  ]) {
    const next = sets.find((set) => set.status === "pending");
    if (next) return next.clientId;
  }
  return null;
}

export function sessionProgress(session: DaySession) {
  const sets = session.exercises.flatMap((exercise) => exercise.sets);
  const count = (status: SetStatus) =>
    sets.filter((set) => set.status === status).length;
  const done = count("done");
  const pending = count("pending");
  return { done, pending, total: done + pending };
}

const storageKey = (userId: string) => `${KEY}:${userId}`;
const finishedKey = (userId: string) => `${FINISHED_KEY}:${userId}`;

const completeSession = (saved: SavedSession): DaySession => ({
  ...saved,
  exercises: saved.exercises.map((exercise) => ({
    id: newClientId(),
    startEquipmentId: exercise.equipmentId,
    added: false,
    insteadOf: null,
    replaced: null,
    ...exercise,
    sets: exercise.sets.map((set) => ({
      equipmentId: set.status === "done" ? exercise.equipmentId : null,
      ...set,
    })),
  })),
});

export function readDaySession(userId: string): DaySession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return null;
    const session = completeSession(JSON.parse(raw) as SavedSession);
    const lastActivity = restingSince(session) ?? session.startedAt;
    if (Date.now() - Date.parse(lastActivity) <= SESSION_GAP_MS) return session;
    clearDaySession(userId);
    return null;
  } catch {
    return null;
  }
}

export function clearDaySession(userId: string): void {
  window.localStorage.removeItem(storageKey(userId));
}

export function finishDaySession(
  session: DaySession,
  discarded: string[],
): boolean {
  const kept = (set: { clientId: string }) => !discarded.includes(set.clientId);
  const finished: DaySession = {
    ...session,
    exercises: session.exercises.map((exercise) => ({
      ...exercise,
      sets: exercise.sets.filter((set) => set.status === "done" && kept(set)),
    })),
    freeSets: session.freeSets?.filter(kept),
  };
  clearDaySession(session.userId);
  if (
    !finished.freeSets?.length &&
    finished.exercises.every((exercise) => exercise.sets.length === 0)
  )
    return false;
  window.localStorage.setItem(
    finishedKey(session.userId),
    JSON.stringify(finished),
  );
  return true;
}

export function readFinishedSession(
  userId: string,
  sessionId: string,
): DaySession | null {
  try {
    const raw = window.localStorage.getItem(finishedKey(userId));
    const session = raw ? (JSON.parse(raw) as DaySession) : null;
    return session?.sessionId === sessionId ? session : null;
  } catch {
    return null;
  }
}

export function recordFreeSet(userId: string, set: FreeSet): void {
  const session = readDaySession(userId);
  if (!session) return;
  saveDaySession(
    { ...session, freeSets: [...(session.freeSets ?? []), set] },
    session,
  );
}

function pendingSet(
  session: DaySession,
  exercise: SessionExercise,
  set: SessionSet,
): PendingSet {
  const moment = setMoment();
  return {
    clientId: set.clientId,
    label: `${exercise.name} · ${describeSet(set)}`,
    body: {
      exerciseId: exercise.exerciseId,
      routineId: session.routineId,
      sessionId: session.sessionId,
      performedAt: set.performedAt ?? moment.performedAt,
      timeZone: moment.timeZone,
      ...valuesOf(set),
      equipmentId: set.equipmentId,
      setType: set.setType,
      step: set.step,
    },
  };
}

export function saveDaySession(
  next: DaySession,
  previous: DaySession | null = null,
): void {
  window.localStorage.setItem(storageKey(next.userId), JSON.stringify(next));
  const before = new Map(
    previous?.exercises
      .flatMap((exercise) => exercise.sets)
      .map((set) => [set.clientId, set]),
  );
  for (const exercise of next.exercises)
    for (const set of exercise.sets) {
      const old = before.get(set.clientId);
      if (old === set) continue;
      if (set.status === "done")
        savePendingSet(pendingSet(next, exercise, set));
      else if (old?.status === "done")
        removePendingSet(pendingSet(next, exercise, old));
    }
}

export const swipeLearned = (): boolean =>
  typeof window !== "undefined" &&
  window.localStorage.getItem(HINT_KEY) !== null;

export const rememberSwipeLearned = (): void =>
  window.localStorage.setItem(HINT_KEY, "1");
