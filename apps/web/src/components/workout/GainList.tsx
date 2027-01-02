import { useTranslations } from "next-intl";
import { SHOWN } from "@/lib/gainScenes";
import type { SummaryExercise } from "@/lib/workoutSummary";
import { cn } from "@/lib/utils";

export function GainList<T extends SummaryExercise>({
  improved,
  rowClassName,
  rowDelay,
  children,
}: {
  improved: T[];
  rowClassName: (index: number) => string;
  rowDelay?: (index: number) => number;
  children: (exercise: T, index: number, className: string) => React.ReactNode;
}) {
  const t = useTranslations("workout.summary");
  const rest = improved.length - SHOWN;
  const alone = improved.length === 1;

  return (
    <div>
      <ul className="space-y-2">
        {improved.slice(0, SHOWN).map((exercise, i) => (
          <li
            key={exercise.exerciseId}
            className={cn(
              alone
                ? "flex flex-col items-center gap-3 text-center"
                : "flex items-baseline gap-3",
              rowClassName(i),
            )}
            style={{ animationDelay: `${rowDelay?.(i) ?? 0}ms` }}
          >
            {children(
              exercise,
              i,
              alone ? "text-6xl" : "w-36 shrink-0 text-right text-3xl",
            )}
            <span className={cn(alone ? "text-lg" : "min-w-0 flex-1")}>
              {exercise.name}
            </span>
          </li>
        ))}
      </ul>
      {rest > 0 && (
        <p className="mt-4 animate-rise text-center text-sm text-muted-foreground [animation-delay:1900ms]">
          {t("more", { count: rest })}
        </p>
      )}
    </div>
  );
}
