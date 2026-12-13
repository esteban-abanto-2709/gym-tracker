import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addSet,
  advanceSet,
  clearDaySession,
  createDaySession,
  currentSetId,
  editSet,
  isSkipped,
  readDaySession,
  restingSince,
  restoreSkipped,
  retreatSet,
  saveDaySession,
  sessionProgress,
  skipPending,
  weightFollowers,
  type DaySession,
} from "@/lib/daySession";
import { getLastUnit, rememberUnit } from "@/lib/equipmentMemory";
import { readPendingSets } from "@/lib/pendingSets";
import type { EquipmentSheet, Routine, RoutineSheet } from "@/lib/types";

const START = new Date("2026-12-13T10:00:00.000Z");
const MINUTE = 60_000;

const lastSet = (weight: number | null, reps: number) => ({
  setType: "WORKING" as const,
  step: null,
  weight,
  reps,
  durationSec: null,
});

const onEquipment = (
  equipmentId: string | null,
  sets: EquipmentSheet["last"]["sets"],
): EquipmentSheet => ({
  equipmentId,
  streak: 0,
  suggestion: null,
  last: { date: "2026-12-06", sets },
  sessions: [],
});

const routine: Routine = {
  id: "r-1",
  name: "Upper A",
  programId: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  items: [
    {
      exerciseId: "press",
      exercise: { id: "press", name: "Press" },
      equipmentId: "barra",
      position: 0,
      blocks: [
        { kind: "ramp", steps: [{ reps: 5, pct: 50 }] },
        { kind: "weight_reps", sets: 3, reps: 8, repsMax: 10 },
      ],
    },
    {
      exerciseId: "dips",
      exercise: { id: "dips", name: "Dips" },
      equipmentId: null,
      position: 1,
      blocks: [{ kind: "reps", sets: 2, reps: 8, repsMax: null }],
    },
  ],
};

const sheet: RoutineSheet = {
  routineId: "r-1",
  items: [
    { position: 1, exerciseId: "dips", equipmentId: null, byEquipment: [] },
    {
      position: 0,
      exerciseId: "press",
      equipmentId: "barra",
      byEquipment: [
        onEquipment("maquina", [lastSet(90, 12)]),
        onEquipment("barra", [lastSet(60, 10), lastSet(60, 9), lastSet(60, 8)]),
      ],
    },
  ],
};

const start = () => createDaySession("u-1", routine, sheet);
const ids = (session: DaySession, index = 0) =>
  session.exercises[index].sets.map((set) => set.clientId);
const statuses = (session: DaySession, index = 0) =>
  session.exercises[index].sets.map((set) => set.status);
const weights = (session: DaySession) =>
  session.exercises[0].sets.map((set) => set.weight);

beforeEach(() => {
  vi.useFakeTimers({ now: START });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("creating the session", () => {
  it("pairs each item with its sheet and fills it with its own equipment", () => {
    const session = start();

    expect(session.exercises[0].sets.map((s) => [s.weight, s.reps])).toEqual([
      [30, 5],
      [60, 10],
      [60, 9],
      [60, 8],
    ]);
    expect(session.exercises[0].sets.map((s) => s.last)).toEqual([
      null,
      { weight: 60, reps: 10, durationSec: null },
      { weight: 60, reps: 9, durationSec: null },
      { weight: 60, reps: 8, durationSec: null },
    ]);
    expect(
      new Set(session.exercises.flatMap((_, i) => ids(session, i))),
    ).toHaveProperty("size", 6);
  });

  it("has no last time when there is no history on that equipment", () => {
    const other = createDaySession(
      "u-1",
      {
        ...routine,
        items: [{ ...routine.items[0], equipmentId: "mancuerna" }],
      },
      sheet,
    );

    expect(
      other.exercises[0].sets.map((s) => [s.weight, s.reps, s.last]),
    ).toEqual([
      [null, 5, null],
      [null, 8, null],
      [null, 8, null],
      [null, 8, null],
    ]);
  });

  it("takes the equipment of the sheet when the routine has none", () => {
    const open = createDaySession(
      "u-1",
      { ...routine, items: [{ ...routine.items[0], equipmentId: null }] },
      sheet,
    );
    expect(open.exercises[0].equipmentId).toBe("barra");
  });
});

describe("one step at a time", () => {
  it("goes skipped, pending, done and back, and stops at the ends", () => {
    let session = start();
    const id = ids(session)[1];
    const status = () => statuses(session)[1];

    session = retreatSet(session, id);
    expect(status()).toBe("skipped");
    expect(retreatSet(session, id)).toBe(session);
    session = advanceSet(session, id);
    expect(status()).toBe("pending");
    session = advanceSet(session, id);
    expect(status()).toBe("done");
    expect(advanceSet(session, id)).toBe(session);
    session = retreatSet(session, id);
    expect(status()).toBe("pending");
  });

  it("does not mark a set without valid values", () => {
    const session = start();
    const id = ids(session)[1];
    const empty = editSet(session, id, { reps: null });
    expect(advanceSet(empty, id)).toBe(empty);
  });

  it("removes an added set instead of skipping it", () => {
    let session = addSet(start(), 0);
    const id = ids(session)[4];
    session = retreatSet(advanceSet(session, id), id);
    expect(statuses(session)).toHaveLength(5);
    session = retreatSet(session, id);
    expect(ids(session)).not.toContain(id);
  });
});

describe("editing", () => {
  it("copies the weight to the next pending sets that had the old one", () => {
    let session = start();
    const [ramp, first, second, third] = ids(session);
    session = editSet(session, third, { weight: 55 });
    session = editSet(session, first, { weight: 62.5 });
    expect(weights(session)).toEqual([30, 62.5, 62.5, 55]);

    session = editSet(session, ramp, { weight: 62.5 });
    session = editSet(session, ramp, { weight: 40 });
    expect(weights(session)).toEqual([40, 62.5, 62.5, 55]);

    session = advanceSet(session, second);
    session = editSet(session, first, { weight: 70 });
    expect(weights(session)).toEqual([40, 70, 62.5, 55]);
  });

  it("keeps the same followers while the weight is being typed", () => {
    let session = start();
    const [, first, , third] = ids(session);
    session = editSet(session, third, { weight: 6 });
    const followers = weightFollowers(session, first);
    for (const weight of [6, null, 6, 65])
      session = editSet(session, first, { weight }, followers);
    expect(weights(session)).toEqual([30, 65, 65, 6]);
  });

  it("ignores an invalid value on a done set", () => {
    let session = start();
    const id = ids(session)[1];
    session = advanceSet(session, id);
    expect(editSet(session, id, { reps: null })).toBe(session);
    expect(editSet(session, id, { reps: 7 }).exercises[0].sets[1].reps).toBe(7);
  });
});

describe("the whole exercise", () => {
  it("adds a working set copied from the last one that is not a ramp", () => {
    const session = addSet(start(), 0);
    expect(session.exercises[0].sets.at(-1)).toMatchObject({
      weight: 60,
      reps: 8,
      setType: "WORKING",
      step: null,
      extra: true,
      status: "pending",
      last: null,
    });
  });

  it("skips what is pending, drops the added ones and restores it", () => {
    let session = addSet(start(), 0);
    session = skipPending(session, 0);
    expect(statuses(session)).toEqual(Array(4).fill("skipped"));
    expect(isSkipped(session.exercises[0])).toBe(true);
    expect(sessionProgress(session)).toEqual({ done: 0, pending: 2, total: 2 });
    session = restoreSkipped(session, 0);
    expect(statuses(session)).toEqual(Array(4).fill("pending"));
  });

  it("keeps the done sets when finishing halfway", () => {
    let session = start();
    session = advanceSet(session, ids(session)[0]);
    session = skipPending(session, 0);
    expect(statuses(session)).toEqual([
      "done",
      "skipped",
      "skipped",
      "skipped",
    ]);
    expect(isSkipped(session.exercises[0])).toBe(false);
  });
});

describe("the current set and the rest", () => {
  it("follows the exercise of the latest done set and then wraps", () => {
    let session = start();
    expect(currentSetId(session)).toBe(ids(session)[0]);

    const [one, two] = ids(session, 1);
    session = advanceSet(session, one);
    expect(currentSetId(session)).toBe(two);
    expect(restingSince(session)).toBe(START.toISOString());

    vi.setSystemTime(START.getTime() + MINUTE);
    session = advanceSet(session, two);
    expect(currentSetId(session)).toBe(ids(session)[0]);
    expect(restingSince(session)).toBe("2026-12-13T10:01:00.000Z");

    session = retreatSet(session, two);
    expect(restingSince(session)).toBe(START.toISOString());
  });
});

describe("on the phone", () => {
  it("queues marking, fixing and undoing a set with its original time and id", () => {
    const fresh = start();
    saveDaySession(fresh);
    expect(readPendingSets()).toEqual([]);

    const id = ids(fresh)[1];
    const marked = advanceSet(fresh, id);
    saveDaySession(marked, fresh);
    expect(readPendingSets()).toMatchObject([
      {
        clientId: id,
        action: "save",
        label: "Press · 60 kg × 10 reps",
        body: {
          exerciseId: "press",
          routineId: "r-1",
          sessionId: fresh.sessionId,
          equipmentId: "barra",
          performedAt: START.toISOString(),
          weight: 60,
          reps: 10,
          setType: "WORKING",
        },
      },
    ]);

    vi.setSystemTime(START.getTime() + MINUTE);
    const fixed = editSet(marked, id, { reps: 9 });
    saveDaySession(fixed, marked);
    expect(readPendingSets()).toMatchObject([
      {
        clientId: id,
        action: "save",
        body: { reps: 9, performedAt: START.toISOString() },
      },
    ]);

    const undone = retreatSet(fixed, id);
    saveDaySession(undone, fixed);
    expect(readPendingSets()).toMatchObject([
      { clientId: id, action: "remove" },
    ]);

    saveDaySession(advanceSet(undone, id), undone);
    expect(readPendingSets()).toMatchObject([{ clientId: id, action: "save" }]);
  });

  it("does not queue changes to sets that are not done", () => {
    const fresh = start();
    const id = ids(fresh)[1];
    const edited = editSet(fresh, id, { weight: 70 });
    saveDaySession(edited, fresh);
    saveDaySession(retreatSet(edited, id), edited);
    expect(readPendingSets()).toEqual([]);
  });

  it("expires after three hours without sets", () => {
    const fresh = start();
    saveDaySession(fresh);
    vi.setSystemTime(START.getTime() + 170 * MINUTE);
    saveDaySession(advanceSet(fresh, ids(fresh)[1]), fresh);

    vi.setSystemTime(START.getTime() + 340 * MINUTE);
    expect(readDaySession("u-1")?.sessionId).toBe(fresh.sessionId);
    vi.setSystemTime(START.getTime() + 351 * MINUTE);
    expect(readDaySession("u-1")).toBeNull();
  });

  it("keeps another account's session out of sight and untouched", () => {
    const fresh = start();
    saveDaySession(fresh);
    expect(readDaySession("u-2")).toBeNull();
    saveDaySession({ ...fresh, userId: "u-2" });
    clearDaySession("u-2");
    expect(readDaySession("u-1")).toEqual(fresh);
  });

  it("remembers the unit of each exercise", () => {
    expect(getLastUnit("press")).toBe("kg");
    rememberUnit("press", "lb");
    expect(getLastUnit("press")).toBe("lb");
    expect(getLastUnit("dips")).toBe("kg");
  });
});
