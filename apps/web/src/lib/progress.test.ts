import { describe, expect, it } from "vitest";
import { change, chartPoints, showValue } from "./progress";
import type { ProgressPoint } from "./types";

const point = (day: string, value: number): ProgressPoint => ({
  at: `${day}T15:00:00Z`,
  value,
  weight: 60,
  reps: 10,
});

describe("chartPoints", () => {
  it("keeps the line together between nearby sessions", () => {
    const points = chartPoints([
      point("2026-10-01", 80),
      point("2026-10-22", 82),
    ]);
    expect(points.map((p) => p.value)).toEqual([80, 82]);
  });

  it("breaks the line when the exercise was left for more than 21 days", () => {
    const points = chartPoints([
      point("2026-10-01", 80),
      point("2026-10-23", 82),
    ]);
    expect(points.map((p) => p.value)).toEqual([80, null, 82]);
  });
});

describe("change", () => {
  it("compares the first and the last session", () => {
    expect(
      change([
        point("2026-10-01", 76),
        point("2026-10-04", 90),
        point("2026-10-08", 85.5),
      ]),
    ).toBe(9.5);
  });

  it("needs two sessions", () => {
    expect(change([point("2026-10-01", 76)])).toBeNull();
  });
});

describe("showValue", () => {
  it("speaks in the unit of the exercise", () => {
    expect(showValue(85.5, "weight_reps")).toBe("85.5 kg");
    expect(showValue(12, "reps")).toBe("12 reps");
    expect(showValue(45, "time")).toBe("45 s");
    expect(showValue(90, "time")).toBe("1:30 min");
  });
});
