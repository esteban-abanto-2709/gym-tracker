import { useEffect, useState } from "react";
import { themeColors } from "@/components/base/theme-colors";
import { Barbell } from "@/components/workout/Barbell";
import { GainList } from "@/components/workout/GainList";
import { GainValue } from "@/components/workout/GainValue";
import { countReps, SHOWN, TICK_MS } from "@/lib/gainScenes";
import { cn } from "@/lib/utils";
import type { Improved } from "@/lib/workoutSummary";

const BLUE = Array.from({ length: SHOWN }, () => themeColors.gainReps);

export function RepsScene({
  improved,
  still,
}: {
  improved: Improved<"reps">[];
  still: boolean;
}) {
  const { rows, ticks } = countReps(improved.slice(0, SHOWN));
  const [tick, setTick] = useState(still ? ticks : 0);
  const counting = tick < ticks;
  const lifting = rows.findIndex(
    ({ start, end }) => tick >= start && tick < end,
  );

  useEffect(() => {
    if (!counting) return;
    const startedAt = performance.now();
    const timer = setInterval(() => {
      const elapsed = performance.now() - startedAt;
      setTick(Math.min(ticks, Math.floor(elapsed / TICK_MS)));
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [counting, ticks]);

  return (
    <div className="w-full space-y-10">
      <div
        key={lifting}
        className={cn("flex justify-center", lifting >= 0 && "animate-lift")}
        style={{ animationIterationCount: rows[lifting]?.steps }}
      >
        <Barbell colors={BLUE} />
      </div>
      <GainList
        improved={improved}
        rowClassName={(i) => (tick < rows[i].start ? "invisible" : "")}
      >
        {({ gain }, i, className) =>
          tick < rows[i].end ? (
            <span
              className={cn(
                "font-display font-bold tabular-nums text-gain-reps",
                className,
              )}
            >
              {rows[i].valueAt(Math.max(tick, rows[i].start))}
            </span>
          ) : (
            <GainValue
              gain={gain}
              unit="kg"
              className={cn("animate-slam", className)}
              unitClassName="text-inherit"
            />
          )
        }
      </GainList>
    </div>
  );
}
