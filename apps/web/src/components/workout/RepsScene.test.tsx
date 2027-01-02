import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { IntlWrapper } from "@/i18n/testing";
import { countReps, TICK_MS } from "@/lib/gainScenes";
import type { Improved } from "@/lib/workoutSummary";
import { RepsScene } from "./RepsScene";

const reps = (name: string, from: number, amount: number) =>
  ({
    exerciseId: name,
    name,
    minutes: 1,
    gain: { kind: "reps", from, amount },
  }) as Improved<"reps">;

const improved = [reps("Dips", 8, 3), reps("Curl", 8, 2)];

const rows = () =>
  screen.getAllByRole("listitem").map(({ textContent }) => textContent);

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("counts up to the gain of each exercise", () => {
  render(<RepsScene improved={improved} still={false} />, {
    wrapper: IntlWrapper,
  });
  expect(rows()[0]).toBe("8Dips");
  act(() => {
    vi.advanceTimersByTime(2 * TICK_MS);
  });
  expect(rows()[0]).toBe("9Dips");
  act(() => {
    vi.advanceTimersByTime((countReps(improved).ticks + 1) * TICK_MS);
  });
  expect(rows()).toEqual(["+3 repsDips", "+2 repsCurl"]);
});

it("catches up when the device falls behind", () => {
  const startedAt = performance.now();
  const clock = vi.spyOn(performance, "now").mockReturnValue(startedAt);
  render(<RepsScene improved={improved} still={false} />, {
    wrapper: IntlWrapper,
  });
  clock.mockReturnValue(startedAt + countReps(improved).ticks * TICK_MS);
  act(() => {
    vi.advanceTimersToNextTimer();
  });
  expect(rows()).toEqual(["+3 repsDips", "+2 repsCurl"]);
});
