"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/base/button";
import { DateRangePicker } from "@/components/base/date-range-picker";
import { heading } from "@/components/base/heading";
import { Spinner } from "@/components/base/spinner";
import { surfaceClass } from "@/components/base/surface";
import { AppHeader, BackAction } from "@/components/layout/AppHeader";
import { BottomNav } from "@/components/layout/BottomNav";
import { PageShell } from "@/components/layout/PageShell";
import { ProgressChart } from "@/components/progress/ProgressChart";
import { Trend } from "@/components/progress/Trend";
import { useEquipmentName } from "@/hooks/useEquipment";
import { useProgress } from "@/hooks/useProgress";
import type { DateRange } from "@/lib/dateRange";
import { chartPoints, showValue } from "@/lib/progress";
import { exercisesQuery } from "@/lib/queries";
import { routes } from "@/lib/routes";
import type { ExerciseProgress } from "@/lib/types";
import { cn } from "@/lib/utils";

const MAIN_LABEL = {
  weight_reps: "strength",
  reps: "reps",
  time: "time",
} as const;

function Charts({
  progress,
  range,
}: {
  progress: ExerciseProgress;
  range: DateRange;
}) {
  const t = useTranslations("progress");
  const { measure, avgWeight, avgReps, avgDurationSec } = progress;
  const points = chartPoints(progress.points);
  const latest = progress.points[progress.points.length - 1];
  const weighted = measure === "weight_reps";
  const stats = [
    { label: t("sessionsLabel"), value: String(progress.sessions) },
    avgWeight != null && { label: t("avgWeight"), value: `${avgWeight} kg` },
    avgReps != null && { label: t("avgReps"), value: String(avgReps) },
    avgDurationSec != null && {
      label: t("avgTime"),
      value: showValue(avgDurationSec, "time"),
    },
  ].filter((stat) => stat !== false);

  return (
    <>
      <section className={cn(surfaceClass, "mt-5 p-4")}>
        <h2 className="text-sm text-muted-foreground">
          {t(MAIN_LABEL[measure])}
        </h2>
        <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
          <p
            className={heading({
              size: "lg",
              className: "normal-case tabular-nums",
            })}
          >
            {showValue(latest.value, measure)}
          </p>
          <Trend progress={progress} className="text-lg" />
        </div>
        <ProgressChart
          main
          label={t(MAIN_LABEL[measure])}
          points={points}
          field="value"
          range={range}
          show={(value) => showValue(value, measure)}
        />
        {weighted && (
          <p className="mt-2 text-xs text-muted-foreground">
            {t("strengthHint")}
          </p>
        )}
      </section>

      {weighted && (
        <section className={cn(surfaceClass, "mt-3 space-y-3 p-4")}>
          <h2 className="mb-1 text-sm text-muted-foreground">{t("weight")}</h2>
          <ProgressChart
            label={t("weight")}
            points={points}
            field="weight"
            range={range}
            show={(value) => showValue(value, "weight_reps")}
          />
          <h2 className="mb-1 text-sm text-muted-foreground">{t("reps")}</h2>
          <ProgressChart
            label={t("reps")}
            points={points}
            field="reps"
            range={range}
            show={(value) => showValue(value, "reps")}
          />
        </section>
      )}

      <dl
        className={cn(
          surfaceClass,
          "mt-3 flex divide-x divide-input py-3 text-center",
        )}
      >
        {stats.map(({ label, value }) => (
          <div key={label} className="flex flex-1 flex-col-reverse px-2">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-display text-2xl font-bold tabular-nums">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}

export function ExerciseCharts({ exerciseId }: { exerciseId: string }) {
  const t = useTranslations("progress");
  const tErrors = useTranslations("errors");
  const equipmentName = useEquipmentName();
  const equipmentId = useSearchParams().get("equipment");
  const { data: catalog } = useQuery(exercisesQuery);
  const { range, setRange, exercises, firstDay, loading, retry } =
    useProgress();
  const progress = exercises?.find(
    ({ exercise, equipment }) =>
      exercise.id === exerciseId && (equipment?.id ?? null) === equipmentId,
  );
  const name =
    progress?.exercise.name ?? catalog?.find((e) => e.id === exerciseId)?.name;

  return (
    <PageShell variant="history">
      <AppHeader
        title={t("title")}
        leftAction={<BackAction href={routes.progress(range)} />}
      />
      <main className="relative z-10 mx-auto w-full max-w-md flex-1 px-6 pb-nav pt-5">
        <div className="mb-5 min-h-8">
          <h2
            className={heading({
              size: "sm",
              className: "text-balance leading-tight",
            })}
          >
            {name}
          </h2>
          {equipmentId && (
            <p className="text-sm text-muted-foreground">
              {equipmentName(equipmentId, "")}
            </p>
          )}
        </div>
        <DateRangePicker
          range={range}
          firstDay={firstDay}
          onChange={setRange}
        />
        {progress ? (
          <Charts progress={progress} range={range} />
        ) : (
          <div className="grid min-h-64 place-items-center text-sm text-muted-foreground">
            {exercises ? (
              <p>{t("empty")}</p>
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
