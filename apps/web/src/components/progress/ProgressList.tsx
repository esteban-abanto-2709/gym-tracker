"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChartLine } from "lucide-react";
import { Button } from "@/components/base/button";
import { DateRangePicker } from "@/components/base/date-range-picker";
import { Spinner } from "@/components/base/spinner";
import { surfaceClass } from "@/components/base/surface";
import { AppHeader } from "@/components/layout/AppHeader";
import { BottomNav } from "@/components/layout/BottomNav";
import { PageShell } from "@/components/layout/PageShell";
import { Sparkline } from "@/components/progress/Sparkline";
import { Trend } from "@/components/progress/Trend";
import { useEquipmentName } from "@/hooks/useEquipment";
import { useProgress } from "@/hooks/useProgress";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";

export function ProgressList() {
  const t = useTranslations("progress");
  const tErrors = useTranslations("errors");
  const equipmentName = useEquipmentName();
  const { range, setRange, exercises, firstDay, loading, retry } =
    useProgress();

  return (
    <PageShell variant="history">
      <AppHeader title={t("title")} />
      <main className="relative z-10 mx-auto w-full max-w-md flex-1 px-6 pb-nav pt-5">
        <DateRangePicker
          range={range}
          firstDay={firstDay}
          onChange={setRange}
        />
        {exercises && exercises.length > 0 ? (
          <ul
            className={cn(
              surfaceClass,
              "mt-5 divide-y divide-input overflow-hidden",
            )}
          >
            {exercises.map((progress) => (
              <li
                key={`${progress.exercise.id}|${progress.equipment?.id ?? ""}`}
              >
                <Link
                  href={routes.progressExercise(
                    progress.exercise.id,
                    progress.equipment?.id ?? null,
                    range,
                  )}
                  className="flex min-h-16 items-center gap-3 px-4 py-2 -outline-offset-2 transition-colors hover:bg-muted"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold leading-tight">
                      {progress.exercise.name}
                    </span>
                    {progress.equipment && (
                      <span className="block text-xs text-muted-foreground">
                        {equipmentName(
                          progress.equipment.id,
                          progress.equipment.name,
                        )}
                      </span>
                    )}
                  </span>
                  <Sparkline points={progress.points} range={range} />
                  <Trend
                    progress={progress}
                    className="w-18 shrink-0 justify-end text-right text-sm"
                  />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="grid min-h-64 place-items-center content-center gap-4 text-center text-sm text-muted-foreground">
            {exercises ? (
              <>
                <ChartLine className="size-10 opacity-50" />
                <p>{t("empty")}</p>
              </>
            ) : loading ? (
              <Spinner className="size-10 text-primary" />
            ) : (
              <Button variant="muted" size="md" onClick={retry}>
                {tErrors("retry")}
              </Button>
            )}
          </div>
        )}
      </main>
      <BottomNav />
    </PageShell>
  );
}
