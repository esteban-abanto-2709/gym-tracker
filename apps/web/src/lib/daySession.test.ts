import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addExercise,
  addSet,
  advanceSet,
  canChangeEquipment,
  canRemove,
  canRestoreOriginal,
  changeEquipment,
  clearDaySession,
  createDaySession,
  currentSetId,
  editSet,
  isSkipped,
  pickedExercise,
  readDaySession,
  removeExercise,
  replaceExercise,
  restingSince,
  restoreOriginal,
  restoreSkipped,
  retreatSet,
  saveDaySession,
  sessionProgress,
  skipPending,
  takenExerciseIds,
  weightFollowers,
  type DaySession,
} from "@/lib/daySession";
import {
  getLastUnit,
  rememberEquipment,
  rememberUnit,
} from "@/lib/equipmentMemory";
import { readPendingSets } from "@/lib/pendingSets";
import type {
  EquipmentSheet,
  Routine,
  RoutineSheet,
  TrainingSheet,
} from "@/lib/types";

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

const rows = (session: DaySession, index = 0) =>
  session.exercises[index].sets.map((set) => [set.weight, set.reps]);

describe("changing the equipment for today", () => {
  it("gives the sets that are not done the values of that equipment", () => {
    let session = addSet(start(), 0);
    const [ramp, first, second] = ids(session);
    session = advanceSet(advanceSet(session, ramp), first);
    session = retreatSet(session, second);
    const before = session;
    session = changeEquipment(session, 0, "maquina");

    expect(rows(session)).toEqual([
      [30, 5],
      [60, 10],
      [90, 12],
      [90, 12],
      [90, 12],
    ]);
    expect(statuses(session)).toEqual(statuses(before));
    expect(session.exercises[0].sets[0]).toBe(before.exercises[0].sets[0]);
    expect(session.exercises[0]).toMatchObject({
      equipmentId: "maquina",
      startEquipmentId: "barra",
    });
    expect(session.exercises[0].sets.map((set) => set.last?.weight)).toEqual([
      undefined,
      60,
      90,
      90,
      undefined,
    ]);
  });

  it("calculates the ramp from the weight of that equipment", () => {
    expect(rows(changeEquipment(start(), 0, "maquina"))[0]).toEqual([45, 5]);
  });

  it("gives an added set the last working set of that equipment", () => {
    const long: RoutineSheet = {
      ...sheet,
      items: [
        sheet.items[0],
        {
          ...sheet.items[1],
          byEquipment: [
            onEquipment(
              "maquina",
              [12, 11, 10, 9, 8].map((reps) => lastSet(90, reps)),
            ),
          ],
        },
      ],
    };
    const session = addSet(createDaySession("u-1", routine, long), 0);
    expect(rows(changeEquipment(session, 0, "maquina"))).toEqual([
      [45, 5],
      [90, 12],
      [90, 11],
      [90, 10],
      [90, 8],
    ]);
  });

  it("leaves the weight empty without history, and recovers it on the way back", () => {
    const session = addSet(start(), 0);
    const other = changeEquipment(session, 0, "mancuerna");
    expect(rows(other)).toEqual([
      [null, 5],
      [null, 8],
      [null, 8],
      [null, 8],
      [null, 8],
    ]);
    expect(changeEquipment(other, 0, "barra")).toEqual(session);
    expect(changeEquipment(session, 0, "barra")).toBe(session);
  });

  it("keeps the rows of an exercise without a goal", () => {
    const open = createDaySession(
      "u-1",
      { ...routine, items: [{ ...routine.items[0], blocks: [] }] },
      sheet,
    );
    expect(rows(open)).toHaveLength(3);
    expect(rows(changeEquipment(open, 0, "maquina"))).toEqual(
      Array(3).fill([90, 12]),
    );
    const empty = changeEquipment(open, 0, null);
    expect(rows(empty)).toEqual(Array(3).fill([null, null]));
    expect(changeEquipment(empty, 0, "barra")).toEqual(open);
  });

  it("takes what is measured from that equipment when there is no goal", () => {
    const pullUps: TrainingSheet = {
      exerciseId: "pull-up",
      equipmentId: "peso-corporal",
      byEquipment: [
        onEquipment("peso-corporal", [lastSet(null, 12)]),
        onEquipment("maquina", [lastSet(40, 10)]),
      ],
    };
    const session = addExercise(
      start(),
      pickedExercise({ id: "pull-up", name: "Pull-up" }, pullUps),
    );
    const measures = (equipmentId: string) =>
      changeEquipment(session, 2, equipmentId).exercises[2].sets.map(
        (set) => set.measure,
      );
    expect(session.exercises[2].sets[0].measure).toBe("reps");
    expect(measures("maquina")).toEqual(["weight_reps"]);
    expect(measures("barra")).toEqual(["weight_reps"]);
  });

  it("sends each set with the equipment it was done with, also when fixed", () => {
    const fresh = start();
    const [, first, second] = ids(fresh);
    const marked = advanceSet(fresh, first);
    saveDaySession(marked, fresh);
    const changed = changeEquipment(marked, 0, "maquina");
    const more = advanceSet(changed, second);
    const fixed = editSet(more, first, { reps: 7 });
    saveDaySession(changed, marked);
    saveDaySession(more, changed);
    saveDaySession(fixed, more);

    expect(
      readPendingSets().map(({ body }) => [
        body.equipmentId,
        body.weight,
        body.reps,
      ]),
    ).toEqual([
      ["barra", 60, 7],
      ["maquina", 90, 12],
    ]);
  });

  it("makes an undone set follow the exercise again", () => {
    let session = start();
    const first = ids(session)[1];
    session = advanceSet(session, first);
    session = changeEquipment(session, 0, "maquina");
    session = retreatSet(session, first);
    expect(rows(session)[1]).toEqual([90, 12]);
    session = advanceSet(session, first);
    expect(session.exercises[0].sets[1].equipmentId).toBe("maquina");
  });

  it("is not offered on an exercise measured by time", () => {
    const timed = createDaySession(
      "u-1",
      {
        ...routine,
        items: [
          {
            ...routine.items[0],
            blocks: [{ kind: "time", sets: 2, durationSec: 40 }],
          },
        ],
      },
      sheet,
    );
    expect(canChangeEquipment(timed.exercises[0])).toBe(false);
    expect(canChangeEquipment(start().exercises[0])).toBe(true);
  });
});

describe("replacing, adding and removing exercises", () => {
  const rowSheet: TrainingSheet = {
    exerciseId: "row",
    equipmentId: "polea",
    byEquipment: [
      onEquipment("barra", [lastSet(70, 5)]),
      onEquipment("polea", [lastSet(40, 12), lastSet(45, 10)]),
    ],
  };
  const row = () => pickedExercise({ id: "row", name: "Row" }, rowSheet);
  const curl = () => pickedExercise({ id: "curl", name: "Curl" }, null);
  const names = (session: DaySession) =>
    session.exercises.map((exercise) => exercise.name);

  it("brings the usual sets of the new exercise, without goal", () => {
    expect(row()).toMatchObject({
      equipmentId: "polea",
      blocks: [],
      sets: [
        { weight: 40, reps: 12, targetReps: null },
        { weight: 45, reps: 10, targetReps: null },
      ],
    });
  });

  it("starts with an empty row and the remembered equipment without a sheet", () => {
    rememberEquipment("curl", "mancuerna");
    expect(curl()).toMatchObject({
      equipmentId: "mancuerna",
      sets: [{ weight: null, reps: null, measure: "weight_reps" }],
    });
    expect(curl().sets).toHaveLength(1);
  });

  it("takes the place of an exercise without done sets and can go back", () => {
    const fresh = start();
    const edited = editSet(fresh, ids(fresh)[1], { weight: 65 });
    let session = replaceExercise(edited, 0, row());
    expect(names(session)).toEqual(["Row", "Dips"]);
    session = replaceExercise(session, 0, curl());
    expect(names(session)).toEqual(["Curl", "Dips"]);
    expect(session.exercises[0].insteadOf).toBe("Press");
    expect(canRemove(session.exercises[0])).toBe(false);
    expect(takenExerciseIds(session)).toEqual(
      new Set(["curl", "press", "dips"]),
    );
    expect(restoreOriginal(session, 0)).toEqual(edited);
  });

  it("can't go back once the substitute has a done set", () => {
    let session = replaceExercise(start(), 0, row());
    session = advanceSet(session, ids(session)[0]);
    expect(canRestoreOriginal(session.exercises[0])).toBe(false);
    expect(restoreOriginal(session, 0)).toBe(session);
    expect(takenExerciseIds(session)).toEqual(new Set(["row", "dips"]));
  });

  it("goes right below an exercise with done sets, which keeps them", () => {
    let session = addSet(start(), 0);
    session = advanceSet(session, ids(session)[1]);
    session = replaceExercise(session, 0, row());
    expect(names(session)).toEqual(["Press", "Row", "Dips"]);
    expect(statuses(session)).toEqual([
      "skipped",
      "done",
      "skipped",
      "skipped",
    ]);
    expect(session.exercises[1]).toMatchObject({
      insteadOf: "Press",
      replaced: null,
    });
    expect(currentSetId(session)).toBe(ids(session, 1)[0]);
    expect(names(removeExercise(session, 1))).toEqual(["Press", "Dips"]);
  });

  it("adds at the end and removes only what was added and has nothing done", () => {
    const session = addExercise(start(), row());
    expect(names(session)).toEqual(["Press", "Dips", "Row"]);
    expect(removeExercise(session, 0)).toBe(session);
    expect(names(removeExercise(session, 2))).toEqual(["Press", "Dips"]);

    const marked = advanceSet(session, ids(session, 2)[0]);
    expect(removeExercise(marked, 2)).toBe(marked);

    const swapped = replaceExercise(session, 2, curl());
    expect(canRemove(swapped.exercises[2])).toBe(true);
  });

  it("logs the substitute in the same routine and session", () => {
    const fresh = replaceExercise(start(), 0, row());
    const marked = advanceSet(fresh, ids(fresh)[0]);
    saveDaySession(marked, fresh);
    expect(readPendingSets()[0].body).toMatchObject({
      exerciseId: "row",
      equipmentId: "polea",
      routineId: "r-1",
      sessionId: fresh.sessionId,
    });
  });

  it("identifies each exercise even when the same one is there twice", () => {
    const session = addExercise(addExercise(start(), row()), row());
    expect(new Set(session.exercises.map(({ id }) => id)).size).toBe(4);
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

  it("opens a session saved before the changes of the day existed", () => {
    const fresh = start();
    const marked = advanceSet(fresh, ids(fresh)[1]);
    const old = {
      ...marked,
      exercises: marked.exercises.map(
        ({ exerciseId, name, equipmentId, blocks, sheet, sets }) => ({
          exerciseId,
          name,
          equipmentId,
          blocks,
          sheet,
          sets: sets.map((set) => ({ ...set, equipmentId: undefined })),
        }),
      ),
    };
    localStorage.setItem("gymtrack-day-session:u-1", JSON.stringify(old));

    const opened = readDaySession("u-1")!;
    expect(opened).toEqual({
      ...marked,
      exercises: marked.exercises.map((exercise) => ({
        ...exercise,
        id: expect.any(String),
      })),
    });
    const changed = changeEquipment(opened, 0, "maquina");
    saveDaySession(editSet(changed, ids(changed)[1], { reps: 6 }), changed);
    expect(readPendingSets()[0].body.equipmentId).toBe("barra");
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
