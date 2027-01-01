import { useTranslations } from "next-intl";
import { formatDuration } from "@/lib/setDisplay";
import { convertWeight, type Unit } from "@/lib/units";
import { cn } from "@/lib/utils";
import type { Gain } from "@/lib/workoutSummary";

export function GainValue({
  gain,
  unit,
  className,
  unitClassName,
}: {
  gain: Gain;
  unit: Unit;
  className?: string;
  unitClassName?: string;
}) {
  const t = useTranslations("workout.summary");
  const amount =
    gain.kind === "weight"
      ? {
          value: String(
            Number(
              (
                convertWeight(gain.to, "kg", unit) -
                convertWeight(gain.from, "kg", unit)
              ).toFixed(2),
            ),
          ),
          unit,
        }
      : gain.kind === "reps"
        ? {
            value: String(gain.amount),
            unit: t("reps", { count: gain.amount }),
          }
        : formatDuration(gain.amount);
  return (
    <span
      className={cn(
        "whitespace-nowrap font-display font-bold tabular-nums",
        gain.kind === "weight" ? "text-gain-weight" : "text-gain-reps",
        className,
      )}
    >
      {`+${amount.value}`}{" "}
      <span className={cn("text-muted-foreground", unitClassName)}>
        {amount.unit}
      </span>
    </span>
  );
}
