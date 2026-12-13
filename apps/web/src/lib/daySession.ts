import { SESSION_GAP_MS } from "@/lib/activeSession";
import { daySets, type DaySet } from "@/lib/daySets";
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
  Routine,
  RoutineBlock,
  RoutineSheet,
  TrainingSheet,
} from "@/lib/types";

const KEY = "gymtrack-day-session";
const HINT_KEY = "gymtrack-swipe-learned";

export type SetStatus = "pending" | "done" | "skipped";

export type SetValues = Pick<DaySet, "weight" | "reps" | "durationSec">;

export interface SessionSet extends DaySet {
  clientId: string;
  status: SetStatus;
  extra: boolean;
  last: SetValues | null;
  performedAt: string | null;
}

export interface SessionExercise {
  exerciseId: string;
  name: string;
  equipmentId: string | null;
  blocks: RoutineBlock[];
  sheet: TrainingSheet | null;
  sets: SessionSet[];
}

export interface DaySession {
  sessionId: string;
  userId: string;
  routineId: string;
  routineName: string;
  startedAt: string;
  exercises: SessionExercise[];
}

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
      const equipmentId = item.equipmentId ?? sheet?.equipmentId ?? null;
      const last = equipmentSheet({ equipmentId, sheet })?.last ?? null;
      return {
        exerciseId: item.exerciseId,
        name: item.exercise.name,
        equipmentId,
        blocks: item.blocks,
        sheet,
        sets: daySets(item.blocks, last).map((set) => ({
          ...set,
          clientId: newClientId(),
          status: "pending",
          extra: false,
          last: lastValues(set, last),
          performedAt: null,
        })),
      };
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

function changeSets(
  session: DaySession,
  index: number,
  change: (sets: SessionSet[]) => SessionSet[],
): DaySession {
  return {
    ...session,
    exercises: session.exercises.map((exercise, i) =>
      i === index ? { ...exercise, sets: change(exercise.sets) } : exercise,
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
  });
}

export function retreatSet(session: DaySession, clientId: string): DaySession {
  const found = findSet(session, clientId);
  if (!found || found.set.status === "skipped") return session;
  const { index, set } = found;
  if (set.status === "done")
    return patchSet(session, index, clientId, {
      status: "pending",
      performedAt: null,
    });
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

export function readDaySession(userId: string): DaySession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return null;
    const session = JSON.parse(raw) as DaySession;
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
      equipmentId: exercise.equipmentId,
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
