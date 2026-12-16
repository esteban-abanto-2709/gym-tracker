import { describe, expect, it } from "vitest";
import {
  readDaySession,
  recordFreeSet,
  saveDaySession,
  type DaySession,
  type SessionExercise,
  type SessionSet,
} from "@/lib/daySession";
import { summarizeSession } from "@/lib/workoutSummary";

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
