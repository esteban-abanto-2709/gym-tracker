import { describe, expect, it } from "vitest";
import { groupByExercise } from "./historyGroups";
import type { Workout } from "./types";

const set = (id: string, exerciseId: string, extra: Partial<Workout> = {}) =>
  ({
    id,
    exerciseId,
    exercise: { id: exerciseId, name: exerciseId },
    weight: 80,
    reps: 5,
    createdAt: "2026-10-05T15:00:00Z",
    ...extra,
  }) as Workout;

describe("groupByExercise", () => {
  it("reads in the order it was done, even when exercises alternate", () => {
    const groups = groupByExercise([
      set("4", "row"),
      set("3", "squat"),
      set("2", "row"),
      set("1", "squat"),
    ]);
    expect(groups.map((g) => [g.name, g.sets.map((s) => s.id)])).toEqual([
      ["squat", ["1", "3"]],
      ["row", ["2", "4"]],
    ]);
  });

  it("keeps the same exercise with other equipment apart", () => {
    const groups = groupByExercise([
      set("2", "squat", { equipmentId: "maquina" }),
      set("1", "squat", { equipmentId: "barra" }),
    ]);
    expect(groups.map((g) => g.equipmentId)).toEqual(["barra", "maquina"]);
  });

  it("numbers warmup and working sets on their own", () => {
    const [group] = groupByExercise([
      set("3", "squat"),
      set("2", "squat"),
      set("1", "squat", { setType: "WARMUP" }),
    ]);
    expect(group.sets.map((s) => [s.setType, s.position])).toEqual([
      ["WARMUP", 1],
      ["WORKING", 1],
      ["WORKING", 2],
    ]);
  });

  it("takes the routine from any of its sets", () => {
    const [group] = groupByExercise([
      set("2", "squat", { routineId: "r-1" }),
      set("1", "squat", { routineId: null }),
    ]);
    expect(group.routineId).toBe("r-1");
  });
});
