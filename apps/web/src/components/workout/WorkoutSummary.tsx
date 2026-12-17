"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/base/button";
import { heading } from "@/components/base/heading";
import { surfaceClass } from "@/components/base/surface";
import { PageShell } from "@/components/layout/PageShell";
import type { DaySession } from "@/lib/daySession";
import { routes } from "@/lib/routes";
import { formatClock, setMeasure } from "@/lib/setDisplay";
import { showWeight } from "@/lib/setRow";
import { getLastUnit } from "@/lib/unitMemory";
import type { Unit } from "@/lib/units";
import { trackAction } from "@/lib/usage";
import { cn } from "@/lib/utils";
import { summarizeSession, type SummaryExercise } from "@/lib/workoutSummary";

function SetValue({
  set,
  unit,
}: {
  set: SummaryExercise["sets"][number];
  unit: Unit;
}) {
  const measure = setMeasure(set);
  if (measure === "time") return formatClock(set.durationSec ?? 0);
  const small = "text-xs text-muted-foreground";
  if (measure === "reps")
    return (
      <>
        {set.reps} <span className={small}>reps</span>
      </>
    );
  return (
    <>
      {showWeight(set.weight, unit)} <span className={small}>{unit} ×</span>{" "}
      {set.reps}
    </>
  );
}

export function WorkoutSummary({ session }: { session: DaySession }) {
  const t = useTranslations("workout.summary");
  const tCommon = useTranslations("common");
  const tTag = useTranslations("workout.set.tag");
  const title = useRef<HTMLHeadingElement>(null);
  const { minutes, sets, exercises } = summarizeSession(session);

  useEffect(() => {
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
    trackAction("summary_viewed");
  }, []);

  const stats = [
    {
      label: t("duration"),
      value:
        minutes < 60
          ? t("minutes", { minutes })
          : t("hours", {
              hours: Math.floor(minutes / 60),
              minutes: String(minutes % 60).padStart(2, "0"),
            }),
    },
    { label: t("sets"), value: sets },
    { label: t("exercises"), value: exercises.length },
  ];

  return (
    <PageShell variant="history" className="overflow-clip pb-0">
      <main className="relative z-10 flex-1 px-4 pb-4 pt-[calc(1.25rem+env(safe-area-inset-top))]">
        <div className="mx-auto max-w-md">
          <h1
            ref={title}
            tabIndex={-1}
            className={heading({
              size: "sm",
              className: "text-balance leading-tight outline-none",
            })}
          >
            {session.routineName}
          </h1>
          <dl className="mb-3.5 mt-3 flex gap-7">
            {stats.map(({ label, value }) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="font-display text-xl font-bold leading-tight tabular-nums">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <ul className={cn(surfaceClass, "divide-y divide-input")}>
            {exercises.map((exercise) => (
              <li key={exercise.exerciseId} className="px-3 py-2">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="min-w-0 text-sm font-bold leading-snug">
                    {exercise.name}
                  </h2>
                  <p className="shrink-0 text-xs text-muted-foreground">
                    {t("setCount", { count: exercise.sets.length })}
                  </p>
                </div>
                <ul className="mt-0.5 flex flex-wrap gap-x-3.5 text-compact tabular-nums">
                  {exercise.sets.map((set) => (
                    <li key={set.clientId} className="whitespace-nowrap">
                      {set.setType !== "WORKING" && (
                        <span className="text-xs text-muted-foreground">
                          {tTag(set.setType === "RAMP" ? "ramp" : "warmup", {
                            position: set.position,
                          })}{" "}
                        </span>
                      )}
                      <SetValue
                        set={set}
                        unit={getLastUnit(exercise.exerciseId)}
                      />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      </main>
      <footer className="sticky bottom-0 z-20 border-t-2 border-border bg-background px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3">
        <Link
          href={routes.home()}
          replace
          prefetch
          className={cn(buttonVariants(), "mx-auto max-w-md")}
        >
          {tCommon("done")}
        </Link>
      </footer>
    </PageShell>
  );
}
