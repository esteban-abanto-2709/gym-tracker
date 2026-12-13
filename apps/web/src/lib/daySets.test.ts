import { describe, expect, it } from "vitest";
import { daySets } from "./daySets";
import type { EquipmentSheet, RoutineBlock } from "./types";

type LastSet = EquipmentSheet["last"]["sets"][number];

const set = (overrides: Partial<LastSet> = {}): LastSet => ({
  setType: "WORKING",
  step: null,
  weight: 60,
  reps: 10,
  durationSec: null,
  ...overrides,
});

const lastTime = (...sets: LastSet[]) => ({ date: "2026-12-01", sets });

const working: RoutineBlock = {
  kind: "weight_reps",
  sets: 3,
  reps: 8,
  repsMax: 10,
};
const ramp: RoutineBlock = {
  kind: "ramp",
  steps: [
    { reps: 10, pct: 50 },
    { reps: null, pct: 70 },
    { reps: 3, pct: null },
  ],
};

describe("daySets", () => {
  it("after 10, 9 and 8 it proposes 10, 9 and 8", () => {
    const rows = daySets(
      [working],
      lastTime(
        set({ reps: 10 }),
        set({ reps: 9, weight: 57.5 }),
        set({ reps: 8, weight: 55 }),
      ),
    );
    expect(rows.map((r) => [r.weight, r.reps])).toEqual([
      [60, 10],
      [57.5, 9],
      [55, 8],
    ]);
    expect(rows[0]).toEqual({
      setType: "WORKING",
      step: null,
      measure: "weight_reps",
      weight: 60,
      reps: 10,
      durationSec: null,
      targetReps: 8,
      targetRepsMax: 10,
      targetDurationSec: null,
    });
  });

  it("pairs each type apart", () => {
    const rows = daySets(
      [{ kind: "warmup", sets: 1, reps: 20 }, working],
      lastTime(
        set({ setType: "WARMUP", weight: 20, reps: 25 }),
        set({ reps: 10 }),
        set({ reps: 9 }),
        set({ reps: 8 }),
      ),
    );
    expect(rows.map((r) => [r.setType, r.weight, r.reps])).toEqual([
      ["WARMUP", 20, 25],
      ["WORKING", 60, 10],
      ["WORKING", 60, 9],
      ["WORKING", 60, 8],
    ]);
  });

  it("pairs working sets only with the ones of the same measure", () => {
    const rows = daySets(
      [
        { kind: "weight_reps", sets: 1, reps: 8, repsMax: null },
        { kind: "reps", sets: 1, reps: 15, repsMax: null },
        { kind: "time", sets: 1, durationSec: 30 },
      ],
      lastTime(
        set({ weight: null, reps: null, durationSec: 45 }),
        set({ weight: null, reps: 12 }),
        set({ weight: 60, reps: 7 }),
      ),
    );
    expect(
      rows.map((r) => [r.measure, r.weight, r.reps, r.durationSec]),
    ).toEqual([
      ["weight_reps", 60, 7, null],
      ["reps", null, 12, null],
      ["time", null, null, 45],
    ]);
  });

  it("keeps counting across blocks of the same type and measure", () => {
    const rows = daySets(
      [
        { kind: "weight_reps", sets: 1, reps: 5, repsMax: null },
        { kind: "weight_reps", sets: 1, reps: 12, repsMax: null },
      ],
      lastTime(set({ weight: 80, reps: 5 }), set({ weight: 50, reps: 12 })),
    );
    expect(rows.map((r) => r.weight)).toEqual([80, 50]);
  });

  it("with fewer sets last time the missing ones copy the last one done", () => {
    const rows = daySets(
      [working],
      lastTime(set({ reps: 10 }), set({ weight: 55, reps: 9 })),
    );
    expect(rows.map((r) => [r.weight, r.reps])).toEqual([
      [60, 10],
      [55, 9],
      [55, 9],
    ]);
  });

  it("without history it takes the lowest target and no weight", () => {
    const rows = daySets(
      [
        { kind: "weight_reps", sets: 1, reps: 8, repsMax: 10 },
        { kind: "time", sets: 1, durationSec: 30 },
      ],
      null,
    );
    expect(rows.map((r) => [r.weight, r.reps, r.durationSec])).toEqual([
      [null, 8, null],
      [null, null, 30],
    ]);
  });

  it("pairs the ramp by step and prefers the reps of the plan", () => {
    const rows = daySets(
      [ramp],
      lastTime(
        set({ setType: "RAMP", step: 2, weight: 42.5, reps: 6 }),
        set({ setType: "RAMP", step: 1, weight: 32.5, reps: 8 }),
      ),
    );
    expect(rows.map((r) => [r.step, r.weight, r.reps])).toEqual([
      [1, 32.5, 10],
      [2, 42.5, 6],
      [3, null, 3],
    ]);
  });

  it("a ramp step without weight takes its percentage of the first working set", () => {
    const rows = daySets(
      [ramp],
      lastTime(
        set({ setType: "RAMP", step: 1, weight: 35 }),
        set({ weight: 62.5 }),
        set({ weight: 50 }),
      ),
    );
    expect(rows.map((r) => r.weight)).toEqual([35, 44, null]);
  });

  it("without a working weight the ramp has no weight", () => {
    expect(daySets([ramp], null).map((r) => r.weight)).toEqual([
      null,
      null,
      null,
    ]);
  });

  it("without planned sets it repeats the ones of the last time", () => {
    const rows = daySets(
      [],
      lastTime(
        set({ setType: "RAMP", step: 1, weight: 30 }),
        set({ reps: 9 }),
        set({ weight: null, reps: null, durationSec: 40 }),
      ),
    );
    expect(
      rows.map((r) => [
        r.setType,
        r.step,
        r.measure,
        r.weight,
        r.reps,
        r.durationSec,
      ]),
    ).toEqual([
      ["RAMP", 1, "weight_reps", 30, 10, null],
      ["WORKING", null, "weight_reps", 60, 9, null],
      ["WORKING", null, "time", null, null, 40],
    ]);
  });

  it("without planned sets or history it gives one empty set", () => {
    expect(daySets([], null)).toEqual([
      {
        setType: "WORKING",
        step: null,
        measure: "weight_reps",
        weight: null,
        reps: null,
        durationSec: null,
        targetReps: null,
        targetRepsMax: null,
        targetDurationSec: null,
      },
    ]);
  });
});
