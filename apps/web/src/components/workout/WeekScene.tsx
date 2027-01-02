import { Check } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { heading } from "@/components/base/heading";
import type { TrainingWeek } from "@/lib/trainingWeek";
import { cn } from "@/lib/utils";

export function WeekScene({ week: { total, days } }: { week: TrainingWeek }) {
  const t = useTranslations("workout.summary");
  const locale = useLocale();
  const weekday = (date: Date, style: "narrow" | "long") =>
    new Intl.DateTimeFormat(locale, { weekday: style }).format(date);

  return (
    <div className="w-full text-center">
      <p
        className={heading({
          className: "animate-rise text-[8rem] leading-none tabular-nums",
        })}
      >
        {total}
      </p>
      <p
        className={heading({
          size: "sm",
          className: "animate-rise [animation-delay:150ms]",
        })}
      >
        {t("workouts", { count: total })}
      </p>
      <ol className="mt-10 flex animate-rise justify-center gap-2.5 [animation-delay:350ms]">
        {days.map(({ date, trained, current }) => (
          <li
            key={date.getTime()}
            className="flex flex-col items-center gap-1.5"
          >
            <span className="text-xs text-muted-foreground" aria-hidden="true">
              {weekday(date, "narrow")}
            </span>
            <span
              className={cn(
                "grid size-8 place-items-center rounded-full",
                trained
                  ? "bg-primary text-primary-foreground"
                  : "border-2 border-input bg-card",
                current && "animate-pop-in [animation-delay:900ms]",
              )}
            >
              {trained && (
                <>
                  <Check
                    className="size-5"
                    strokeWidth={3.5}
                    aria-hidden="true"
                  />
                  <span className="sr-only">{weekday(date, "long")}</span>
                </>
              )}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
