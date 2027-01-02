import { ArrowDown, ArrowUp, Equal } from "lucide-react";
import { useTranslations } from "next-intl";
import { change, showValue } from "@/lib/progress";
import type { ExerciseProgress } from "@/lib/types";
import { cn } from "@/lib/utils";

export function Trend({
  progress,
  className,
}: {
  progress: ExerciseProgress;
  className?: string;
}) {
  const t = useTranslations("progress");
  const difference = change(progress.points);
  if (difference === null)
    return (
      <span className={cn("text-xs text-muted-foreground", className)}>
        {t("sessions", { count: progress.sessions })}
      </span>
    );
  const amount = showValue(Math.abs(difference), progress.measure);
  const { Icon, label, tone } =
    difference > 0
      ? { Icon: ArrowUp, label: t("up", { amount }), tone: "text-success" }
      : difference < 0
        ? {
            Icon: ArrowDown,
            label: t("down", { amount }),
            tone: "text-muted-foreground",
          }
        : { Icon: Equal, label: t("same"), tone: "text-muted-foreground" };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap font-bold tabular-nums",
        className,
      )}
    >
      <Icon className={cn("size-4", tone)} strokeWidth={3} aria-hidden="true" />
      <span className="sr-only">{label}</span>
      <span aria-hidden="true">{difference === 0 ? label : amount}</span>
    </span>
  );
}
