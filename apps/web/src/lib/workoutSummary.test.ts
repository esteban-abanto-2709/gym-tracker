import { describe, expect, it } from "vitest";
import {
  readDaySession,
  recordFreeSet,
  saveDaySession,
  type DaySession,
  type SessionExercise,
  type SessionSet,
} from "@/lib/daySession";
import { gainOver, summarizeSession } from "@/lib/workoutSummary";

const start = Date.now() - 2 * 60 * 60 * 1000;
const at = (minute: number) => new Date(start + minute * 60_000).toISOString();

const set = (
  clientId: string,
  minute: number | null,
  other: Partial<SessionSet> = {},
): SessionSet => ({
  clientId,
  setType: "WORKING",
  step: null,
  measure: "weight_reps",
  weight: 60,
  reps: 8,
  durationSec: null,
  targetReps: 8,
  targetRepsMax: null,
  targetDurationSec: null,
  status: minute === null ? "pending" : "done",
  extra: false,
  last: null,
  performedAt: minute === null ? null : at(minute),
  equipmentId: null,
  ...other,
});

const exercise = (
  exerciseId: string,
  ...sets: SessionSet[]
): SessionExercise => ({
  id: exerciseId,
  exerciseId,
  name: exerciseId,
  equipmentId: null,
  startEquipmentId: null,
  added: false,
  insteadOf: null,
  replaced: null,
  blocks: [],
  sheet: null,
  sets,
});

const session = (...exercises: SessionExercise[]): DaySession => ({
  sessionId: "s-1",
  userId: "u-1",
  routineId: "r-1",
  routineName: "Upper A",
  startedAt: at(0),
  exercises,
});

const free = (clientId: string, exerciseId: string, minute: number) => ({
  clientId,
  exerciseId,
  name: exerciseId,
  performedAt: at(minute),
  weight: 15,
  reps: 20,
  durationSec: null,
});

describe("summarizeSession", () => {
  it("counts only what was done, up to the last set", () => {
    const { minutes, sets, exercises } = summarizeSession(
      session(
        exercise(
          "press",
          set("a", 5, { setType: "RAMP", step: 1 }),
          set("b", 64),
          set("c", null),
          set("d", null, { status: "skipped" }),
        ),
        exercise("row", set("e", null)),
        exercise("dips", set("f", 30, { weight: null })),
      ),
    );
    expect([minutes, sets]).toEqual([64, 3]);
    expect(
      exercises.map(({ name, sets }) => [
        name,
        sets.map(({ clientId, position }) => [clientId, position]),
      ]),
    ).toEqual([
      [
        "press",
        [
          ["a", 1],
          ["b", 1],
        ],
      ],
      ["dips", [["f", 1]]],
    ]);
  });

  it("includes free sets logged during the workout", () => {
    saveDaySession(session(exercise("press", set("a", 5))));
    recordFreeSet("u-1", free("x", "press", 20));
    recordFreeSet("u-1", free("y", "curl", 40));
    const { minutes, sets, exercises } = summarizeSession(
      readDaySession("u-1")!,
    );
    expect([minutes, sets]).toEqual([40, 3]);
    expect(exercises.map(({ name, sets }) => [name, sets.length])).toEqual([
      ["press", 2],
      ["curl", 1],
    ]);
  });
});

describe("minutes per exercise", () => {
  const minutes = (...exercises: SessionExercise[]) => {
    const summary = summarizeSession(session(...exercises));
    return [summary.minutes, summary.exercises.map((e) => e.minutes)];
  };

  it("gives each set the time since the one before and adds up to the total", () => {
    expect(
      minutes(
        exercise("press", set("a", 5), set("b", 15)),
        exercise("row", set("c", 10), set("d", 30.4)),
        exercise("dips", set("e", 33.8), set("f", 36)),
      ),
    ).toEqual([36, [10, 20, 6]]);
  });

  it("does not go back when the clock did", () => {
    expect(
      minutes(exercise("press", set("a", 10)), exercise("row", set("b", -5))),
    ).toEqual([10, [10, 0]]);
  });
});

describe("gains", () => {
  const values = (
    weight: number | null,
    ...reps: number[]
  ): Parameters<typeof gainOver>[0] =>
    reps.map((count) => ({
      setType: "WORKING",
      weight,
      reps: count,
      durationSec: null,
    }));
  const held = (...seconds: number[]): Parameters<typeof gainOver>[0] =>
    seconds.map((durationSec) => ({
      setType: "WORKING",
      weight: null,
      reps: null,
      durationSec,
    }));
  const warmup = { ...values(100, 5)[0], setType: "WARMUP" as const };

  it("counts a heavier top set, whatever the reps and the warm-ups", () => {
    expect(
      gainOver(values(60, 10, 10), [...values(60, 10), ...values(62.5, 6)]),
    ).toEqual({ kind: "weight", from: 60, to: 62.5 });
    expect(gainOver(values(60, 10), [warmup, ...values(60, 10)])).toBeNull();
  });

  it("adds the reps up set by set with the same weight", () => {
    expect(gainOver(values(60, 10, 9, 8), values(60, 10, 10, 9))).toEqual({
      kind: "reps",
      amount: 2,
      from: 27,
    });
    expect(gainOver(values(60, 10, 9), values(60, 11, 7))).toBeNull();
  });

  it("does not count an extra set or more reps with less weight", () => {
    expect(gainOver(values(60, 10), values(60, 10, 10))).toBeNull();
    expect(gainOver(values(60, 8), values(50, 15))).toBeNull();
    expect(gainOver([], values(60, 8))).toBeNull();
  });

  it("covers bodyweight and timed exercises", () => {
    expect(gainOver(values(null, 8, 8), values(null, 10, 8))).toEqual({
      kind: "reps",
      amount: 2,
      from: 16,
    });
    expect(gainOver(held(30, 30), held(40, 30))).toEqual({
      kind: "time",
      amount: 10,
      from: 60,
    });
  });

  it("compares only with the same equipment", () => {
    const sheetOf = (equipmentId: string, weight: number) => ({
      equipmentId,
      streak: null,
      suggestion: null,
      last: {
        date: "2026-12-01",
        sets: values(weight, 8).map((done) => ({ ...done, step: null })),
      },
      sessions: [],
    });
    const press = {
      ...exercise("press", set("a", 5, { equipmentId: "bar" })),
      sheet: {
        exerciseId: "press",
        equipmentId: "bar",
        byEquipment: [sheetOf("dumbbell", 20), sheetOf("bar", 55)],
      },
    };
    const [{ gain }] = summarizeSession(session(press)).exercises;
    expect(gain).toEqual({ kind: "weight", from: 55, to: 60 });
  });
});
