import { ApiError, api } from "@/lib/api";
import { routes } from "@/lib/routes";
import { getQueryClient } from "@/lib/query";
import {
  activeProgramQuery,
  exerciseSheetsKey,
  progressKey,
  sessionsQuery,
} from "@/lib/queries";
import type { SetType } from "@/lib/types";

const KEY = "gymtrack-pending-sets";
const REJECTED_KEY = "gymtrack-rejected-sets";

let owner: string | null = null;

const key = (base = KEY) => (owner ? `${base}:${owner}` : base);

export interface PendingSet {
  clientId: string;
  label: string;
  action?: "save" | "remove";
  body: {
    exerciseId: string;
    routineId: string | null;
    sessionId: string;
    performedAt: string;
    timeZone: string;
    reps: number | null;
    weight: number | null;
    durationSec: number | null;
    equipmentId: string | null;
    setType: SetType;
    step: number | null;
  };
}

export type RejectedSet = PendingSet & { reason: string; status: number };

export const newClientId = (): string =>
  crypto.randomUUID?.() ??
  "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (
      Number(c) ^
      (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))
    ).toString(16),
  );

export const setMoment = () => ({
  performedAt: new Date().toISOString(),
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
});

export function readPendingSets(): PendingSet[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(
      window.localStorage.getItem(key()) ?? "[]",
    ) as PendingSet[];
  } catch {
    return [];
  }
}

export function readRejectedSets(): RejectedSet[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(
      window.localStorage.getItem(key(REJECTED_KEY)) ?? "[]",
    ) as RejectedSet[];
  } catch {
    return [];
  }
}

function writeRejectedSets(sets: RejectedSet[]): void {
  if (sets.length === 0) window.localStorage.removeItem(key(REJECTED_KEY));
  else window.localStorage.setItem(key(REJECTED_KEY), JSON.stringify(sets));
}

export function discardRejectedSets(): void {
  writeRejectedSets([]);
}

const isRejection = (e: unknown): e is ApiError =>
  e instanceof ApiError &&
  e.status >= 400 &&
  e.status < 500 &&
  ![401, 408, 429].includes(e.status);

function writePendingSets(sets: PendingSet[]): void {
  if (sets.length === 0) window.localStorage.removeItem(key());
  else window.localStorage.setItem(key(), JSON.stringify(sets));
}

export function setPendingOwner(userId: string | null): void {
  if (userId === owner) return;
  const unowned = owner ? [] : readPendingSets();
  owner = userId;
  if (!userId || unowned.length === 0) return;
  writePendingSets([...readPendingSets(), ...unowned]);
  window.localStorage.removeItem(KEY);
}

export function addPendingSets(sets: PendingSet[]): void {
  writePendingSets([...readPendingSets(), ...sets]);
}

function queueLatest(set: PendingSet): void {
  const others = (s: PendingSet) => s.clientId !== set.clientId;
  const sets = readPendingSets();
  const at = sets.findIndex((s) => !others(s));
  const next = sets.filter(others);
  next.splice(at < 0 ? next.length : at, 0, set);
  writePendingSets(next);
  writeRejectedSets(readRejectedSets().filter(others));
}

export function savePendingSet(set: PendingSet): void {
  queueLatest({ ...set, action: "save" });
}

export function removePendingSet(set: PendingSet): void {
  queueLatest({ ...set, action: "remove" });
}

export function discardPendingSets(): void {
  writePendingSets([]);
}

function send({ clientId, body, action }: PendingSet): Promise<unknown> {
  const { create, byClientId } = routes.api.workouts;
  if (action === "save") return api.put(byClientId(clientId), body);
  if (action === "remove") return api.delete(byClientId(clientId));
  return api.post(create(), { ...body, clientId });
}

const isSame = (a: PendingSet) => {
  const json = JSON.stringify(a);
  return (b: PendingSet) => JSON.stringify(b) === json;
};

async function drain(): Promise<number> {
  let sent = 0;
  const failed = new Set<string>();
  const next = () =>
    readPendingSets().find((s) => !failed.has(JSON.stringify(s)));
  try {
    for (let set = next(); set; set = next()) {
      const isSent = isSame(set);
      try {
        await send(set);
        sent++;
      } catch (e) {
        if (e instanceof ApiError && e.status === 500) {
          console.error("Error sending a pending set:", e);
          failed.add(JSON.stringify(set));
          continue;
        }
        if (!isRejection(e)) throw e;
        if (readPendingSets().some(isSent))
          writeRejectedSets([
            ...readRejectedSets(),
            { ...set, reason: e.message, status: e.status },
          ]);
      }
      writePendingSets(readPendingSets().filter((s) => !isSent(s)));
    }
  } catch (e) {
    console.error("Error sending pending sets:", e);
  }
  if (sent > 0) {
    const client = getQueryClient();
    client.invalidateQueries({ queryKey: activeProgramQuery.queryKey });
    client.invalidateQueries({ queryKey: sessionsQuery.queryKey });
    client.invalidateQueries({ queryKey: exerciseSheetsKey });
    client.invalidateQueries({ queryKey: progressKey });
  }
  return readPendingSets().length;
}

let flushing: Promise<number> | null = null;
let requested = false;

export function flushPendingSets(): Promise<number> {
  requested = true;
  if (!flushing) {
    flushing = (async () => {
      let left = 0;
      while (requested) {
        requested = false;
        left = await drain();
      }
      return left;
    })().finally(() => {
      flushing = null;
    });
  }
  return flushing;
}
