import type { Improved } from "@/lib/workoutSummary";

export const SHOWN = 3;
export const TICK_MS = 170;

const MAX_STEPS = 5;
const PAUSE_TICKS = 2;
const READ_MS = 1300;

export function countReps(exercises: Pick<Improved<"reps">, "gain">[]) {
  let tick = 1;
  const rows = exercises.map(({ gain: { amount, from } }) => {
    const start = tick;
    const steps = Math.min(amount, MAX_STEPS);
    const end = start + steps + 1;
    tick = end + PAUSE_TICKS;
    return {
      start,
      steps,
      end,
      valueAt: (now: number) =>
        from + Math.round((amount * Math.min(now - start, steps)) / steps),
    };
  });
  const ticks = rows.at(-1)?.end ?? 0;
  return { rows, ticks, ms: ticks * TICK_MS + READ_MS };
}
