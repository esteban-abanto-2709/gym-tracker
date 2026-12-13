"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Plus, SkipForward } from "lucide-react";
import { heading } from "@/components/base/heading";
import { surfaceClass } from "@/components/base/surface";
import { SetRow } from "@/components/workout/SetRow";
import { useEquipmentName } from "@/hooks/useEquipment";
import { blurField } from "@/hooks/useSwipe";
import type { useDaySession } from "@/hooks/useDaySession";
import { formatBlocks } from "@/lib/blocks";
import { isSkipped, type SessionExercise } from "@/lib/daySession";
import { getLastUnit, rememberUnit } from "@/lib/equipmentMemory";
import { setPosition } from "@/lib/setRow";
import type { Unit } from "@/lib/units";
import { cn } from "@/lib/utils";

interface ExerciseSectionProps {
  exercise: SessionExercise;
  index: number;
  currentSet: string | null;
  day: ReturnType<typeof useDaySession>;
}

export function ExerciseSection({
  exercise,
  index,
  currentSet,
  day,
}: ExerciseSectionProps) {
  const t = useTranslations("workout");
  const tBlocks = useTranslations("blocks");
  const equipmentName = useEquipmentName();
  const titleId = useId();
  const [unit, setUnit] = useState<Unit>(() =>
    getLastUnit(exercise.exerciseId),
  );

  const toggleUnit = () => {
    const next = unit === "kg" ? "lb" : "kg";
    rememberUnit(exercise.exerciseId, next);
    setUnit(next);
  };

  if (isSkipped(exercise))
    return (
      <section
        aria-labelledby={titleId}
        className={cn(
          surfaceClass,
          "flex min-h-15 items-center gap-3 bg-transparent py-1 pl-4 pr-1",
        )}
      >
        <SkipForward className="size-5 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1 text-sm text-muted-foreground">
          <h2
            id={titleId}
            className="text-base font-bold leading-tight line-through"
          >
            {exercise.name}
          </h2>
          <p>{t("skippedToday")}</p>
        </div>
        <button
          type="button"
          onClick={() => day.restore(index)}
          className="min-h-11 shrink-0 rounded-xl px-3 font-bold text-primary active:scale-95 transition-all"
        >
          {t("set.restore")}
        </button>
      </section>
    );

  const detail = [
    exercise.equipmentId ? equipmentName(exercise.equipmentId, "") : "",
    formatBlocks(exercise.blocks, {
      ramp: tBlocks("ramp"),
      warmup: tBlocks("warmupShort"),
    }),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section aria-labelledby={titleId}>
      <div className="mb-2.5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id={titleId}
            className={heading({
              size: "sm",
              className: "text-balance leading-none text-foreground",
            })}
          >
            {exercise.name}
          </h2>
          {detail && (
            <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
          )}
        </div>
      </div>

      <ul
        className={cn(surfaceClass, "divide-y-2 divide-input overflow-hidden")}
      >
        {exercise.sets.map((set, i) => (
          <SetRow
            key={set.clientId}
            set={set}
            position={setPosition(exercise.sets, i)}
            exercise={exercise.name}
            unit={unit}
            current={set.clientId === currentSet}
            onAdvance={() => day.advance(set.clientId)}
            onRetreat={() => day.retreat(set.clientId)}
            onEdit={(values) => day.edit(set.clientId, values)}
            onEditEnd={() => day.endEdit(set.clientId)}
            onToggleUnit={toggleUnit}
          />
        ))}
      </ul>

      <button
        type="button"
        onClick={() => {
          blurField();
          day.add(index);
        }}
        className="mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border font-bold text-muted-foreground hover:text-foreground active:scale-[0.98] transition-all"
      >
        <Plus className="size-5" strokeWidth={2.75} />
        {t("addSet")}
        <span className="sr-only">{`, ${exercise.name}`}</span>
      </button>
    </section>
  );
}
