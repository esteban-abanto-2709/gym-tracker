import { useTranslations } from "next-intl";
import { heading } from "@/components/base/heading";
import { GainValue } from "@/components/workout/GainValue";
import { getLastUnit } from "@/lib/unitMemory";
import type { WorkoutSummary } from "@/lib/workoutSummary";

export function ShortSummary({
  summary: { minutes, sets, exercises },
}: {
  summary: WorkoutSummary;
}) {
  const t = useTranslations("workout.summary");
  return (
    <div className="w-full">
      <div className="mb-5 text-center">
        <p className={heading({ size: "lg", className: "tabular-nums" })}>
          {minutes < 60
            ? t("minutes", { minutes })
            : t("hours", {
                hours: Math.floor(minutes / 60),
                minutes: String(minutes % 60).padStart(2, "0"),
              })}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("setCount", { count: sets })}
        </p>
      </div>
      <ul className="divide-y divide-border border-t border-border">
        {exercises.map(({ exerciseId, name, minutes, gain }) => (
          <li key={exerciseId} className="flex items-baseline gap-3 py-2.5">
            <h2 className="min-w-0 flex-1 text-sm font-bold leading-snug">
              {name}
            </h2>
            {gain && (
              <GainValue
                gain={gain}
                unit={getLastUnit(exerciseId)}
                unitClassName="font-sans text-xs font-normal"
              />
            )}
            <p className="w-14 shrink-0 text-right text-sm tabular-nums text-muted-foreground">
              {t("minutes", { minutes: minutes || "<1" })}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
