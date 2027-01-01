import { describe, expect, it } from "vitest";
import { countReps } from "@/lib/gainScenes";

const reps = (from: number, amount: number) => ({
  gain: { kind: "reps" as const, from, amount },
});

describe("countReps", () => {
  it("counts one exercise after another, from last time to today", () => {
    const { rows, ticks } = countReps([reps(27, 3), reps(16, 1)]);
    const [first, second] = rows;
    expect([0, 1, 2, 3].map((i) => first.valueAt(first.start + i))).toEqual([
      27, 28, 29, 30,
    ]);
    expect(second.start).toBeGreaterThan(first.end);
    expect(ticks).toBe(second.end);
  });

  it("does not take longer with a big jump", () => {
    const [row] = countReps([reps(20, 40)]).rows;
    expect(row.steps).toBe(5);
    expect(row.valueAt(row.end)).toBe(60);
  });
});
