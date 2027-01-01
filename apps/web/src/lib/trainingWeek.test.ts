import { describe, expect, it } from "vitest";
import { trainingWeek } from "@/lib/trainingWeek";
import type { SessionPage } from "@/lib/types";

const startedAt = new Date(2026, 11, 31, 19).toISOString();
const workout = { sessionId: "now", startedAt };

const page = (
  total: number | null,
  ...days: [string, Date][]
): SessionPage => ({
  total,
  first: null,
  next: null,
  sessions: days.map(([id, at]) => ({
    id,
    startedAt: at.toISOString(),
    endedAt: at.toISOString(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    routine: null,
    sets: 1,
  })),
});

const marks = (week: ReturnType<typeof trainingWeek>) =>
  week?.days
    .map(({ trained, current }) => (current ? "T" : trained ? "x" : "-"))
    .join("");

describe("trainingWeek", () => {
  it("marks the days from Monday to Sunday, across a new year", () => {
    const week = trainingWeek(
      page(
        47,
        ["a", new Date(2026, 11, 28, 7)],
        ["b", new Date(2026, 11, 27, 7)],
      ),
      workout,
    );
    expect(marks(week)).toBe("x--T---");
    expect(week?.days[6].date).toEqual(new Date(2027, 0, 3));
  });

  it("counts this workout once, whether or not it was already sent", () => {
    expect(trainingWeek(page(47), workout)?.total).toBe(48);
    expect(
      trainingWeek(page(48, ["now", new Date(startedAt)]), workout)?.total,
    ).toBe(48);
  });

  it("gives nothing without the total", () => {
    expect(trainingWeek(undefined, workout)).toBeNull();
    expect(trainingWeek(page(null), workout)).toBeNull();
  });
});
