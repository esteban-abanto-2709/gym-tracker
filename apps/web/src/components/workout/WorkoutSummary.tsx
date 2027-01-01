"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { buttonVariants } from "@/components/base/button";
import { PageShell } from "@/components/layout/PageShell";
import { ShortSummary } from "@/components/workout/ShortSummary";
import { RepsScene } from "@/components/workout/RepsScene";
import { WeekScene } from "@/components/workout/WeekScene";
import { WeightScene } from "@/components/workout/WeightScene";
import { reducedMotion } from "@/hooks/useSwipe";
import type { DaySession } from "@/lib/daySession";
import { sessionsQuery } from "@/lib/queries";
import { routes } from "@/lib/routes";
import { trainingWeek } from "@/lib/trainingWeek";
import { trackAction } from "@/lib/usage";
import { cn } from "@/lib/utils";
import { countReps, SHOWN } from "@/lib/gainScenes";
import { improved, summarizeSession } from "@/lib/workoutSummary";

const SCENE_MS = 3200;

interface Scene {
  key: string;
  content: React.ReactNode;
  ms: number;
}

export function WorkoutSummary({ session }: { session: DaySession }) {
  const t = useTranslations("workout.summary");
  const tCommon = useTranslations("common");
  const title = useRef<HTMLHeadingElement>(null);
  const client = useQueryClient();
  const [summary] = useState(() => summarizeSession(session));
  const [week] = useState(() =>
    trainingWeek(
      client.getQueryData(sessionsQuery.queryKey)?.pages[0],
      session,
    ),
  );

  const [still] = useState(reducedMotion);
  const heavier = improved(summary.exercises, "weight");
  const longer = improved(summary.exercises, "reps");

  const scenes: Scene[] = [
    ...(week
      ? [{ key: "week", content: <WeekScene week={week} />, ms: SCENE_MS }]
      : []),
    ...(heavier.length > 0
      ? [
          {
            key: "weight",
            content: <WeightScene improved={heavier} />,
            ms: SCENE_MS,
          },
        ]
      : []),
    ...(longer.length > 0
      ? [
          {
            key: "reps",
            content: <RepsScene improved={longer} still={still} />,
            ms: Math.max(SCENE_MS, countReps(longer.slice(0, SHOWN)).ms),
          },
        ]
      : []),
    { key: "summary", content: <ShortSummary summary={summary} />, ms: 0 },
  ];
  const last = scenes.length - 1;
  const [index, setIndex] = useState(still ? last : 0);
  const scene = scenes[index];

  useEffect(() => {
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
    trackAction("summary_viewed");
  }, []);

  return (
    <PageShell variant="history" className="overflow-clip pb-0">
      <main className="relative z-10 flex flex-1 flex-col px-4 pb-4 pt-[calc(1.25rem+env(safe-area-inset-top))]">
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
          {last > 0 && (
            <div className="mb-4 flex gap-1.5" aria-hidden="true">
              {scenes.map(({ key, ms }, i) => (
                <span
                  key={key}
                  className="h-1 flex-1 overflow-hidden rounded-full bg-border"
                >
                  {i <= index && (
                    <span
                      className={cn(
                        "block h-full origin-left bg-primary",
                        i === index && i < last && "animate-story-progress",
                      )}
                      style={{ animationDuration: `${ms}ms` }}
                      onAnimationEnd={() => setIndex(i + 1)}
                    />
                  )}
                </span>
              ))}
            </div>
          )}
          <h1
            ref={title}
            tabIndex={-1}
            className="text-balance text-center text-sm text-muted-foreground outline-none"
          >
            {session.routineName}
          </h1>
          <div key={scene.key} className="flex flex-1 items-center py-4">
            {scene.content}
          </div>
        </div>
        {index > 0 && (
          <button
            type="button"
            aria-label={t("previous")}
            onClick={() => setIndex(index - 1)}
            className="absolute inset-y-0 left-0 w-1/3"
          />
        )}
        {index < last && (
          <button
            type="button"
            aria-label={t("next")}
            onClick={() => setIndex(index + 1)}
            className="absolute inset-y-0 right-0 w-2/3"
          />
        )}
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
