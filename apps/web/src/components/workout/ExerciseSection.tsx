"use client";

import { useId, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  ArrowLeftRight,
  Dumbbell,
  Flame,
  Plus,
  SkipForward,
  SquarePlay,
  Trash2,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/base/button";
import { heading } from "@/components/base/heading";
import { OptionsMenu, OptionsMenuItem } from "@/components/base/menu";
import { BottomSheet, SheetHeader } from "@/components/base/sheet";
import { surfaceClass } from "@/components/base/surface";
import {
  ExerciseHistory,
  HistoryGoal,
  StreakBadge,
} from "@/components/train/ExerciseHistory";
import { ChangeEquipmentSheet } from "@/components/workout/ChangeEquipmentSheet";
import { SetRow } from "@/components/workout/SetRow";
import { useEquipmentName } from "@/hooks/useEquipment";
import { blurField } from "@/hooks/useSwipe";
import type { useDaySession } from "@/hooks/useDaySession";
import { formatBlocks, streakTarget } from "@/lib/blocks";
import {
  canChangeEquipment,
  canRemove,
  canRestoreOriginal,
  equipmentSheet,
  hasStatus,
  isSkipped,
  type SessionExercise,
  type SessionSet,
} from "@/lib/daySession";
import { getLastUnit, rememberUnit } from "@/lib/equipmentMemory";
import { setPosition } from "@/lib/setRow";
import { openTikTok } from "@/lib/tiktok";
import type { EquipmentSheet, RoutineBlock } from "@/lib/types";
import type { Unit } from "@/lib/units";
import { cn } from "@/lib/utils";

function HistorySheet({
  sheet,
  blocks,
  onClose,
}: {
  sheet: EquipmentSheet;
  blocks: RoutineBlock[];
  onClose: () => void;
}) {
  const t = useTranslations("train.progress");
  const title = t("history", { streak: sheet.streak ?? 0 });
  const target = streakTarget(blocks);
  return (
    <BottomSheet label={title} onClose={onClose}>
      <div className="mx-auto max-w-md">
        <SheetHeader
          title={
            <span className="flex items-center gap-2">
              <Flame
                className={cn(
                  "size-6",
                  sheet.streak
                    ? "fill-current text-primary"
                    : "text-muted-foreground",
                )}
              />
              {title}
            </span>
          }
          onClose={onClose}
        />
        <div className="mt-2 space-y-4">
          {target && <HistoryGoal target={target} />}
          <ExerciseHistory progress={sheet} />
        </div>
      </div>
    </BottomSheet>
  );
}

interface ExerciseSectionProps {
  exercise: SessionExercise;
  index: number;
  currentSet: string | null;
  day: ReturnType<typeof useDaySession>;
  onReplace: () => void;
}

export function ExerciseSection({
  exercise,
  index,
  currentSet,
  day,
  onReplace,
}: ExerciseSectionProps) {
  const t = useTranslations("workout");
  const tBlocks = useTranslations("blocks");
  const tRoot = useTranslations();
  const equipmentName = useEquipmentName();
  const locale = useLocale();
  const titleId = useId();
  const [unit, setUnit] = useState<Unit>(() =>
    getLastUnit(exercise.exerciseId),
  );

  const [historyOpen, setHistoryOpen] = useState(false);
  const [equipmentOpen, setEquipmentOpen] = useState(false);
  const own = equipmentSheet(exercise);
  const streak = own?.streak != null && own.sessions.length > 0 ? own : null;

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

  const { equipmentId, startEquipmentId } = exercise;
  const inSentence = (id: string | null) =>
    equipmentName(id, tRoot("equipment.none")).toLocaleLowerCase(locale);
  const doneWith = (set: SessionSet) => {
    if (set.status !== "done" || set.equipmentId === equipmentId)
      return undefined;
    const equipment = inSentence(set.equipmentId);
    return set.equipmentId ? t("equipment.with", { equipment }) : equipment;
  };

  const detail = [
    equipmentId === startEquipmentId
      ? equipmentId && equipmentName(equipmentId, "")
      : t("equipment.today", { equipment: inSentence(equipmentId) }),
    formatBlocks(exercise.blocks, {
      ramp: tBlocks("ramp"),
      warmup: tBlocks("warmupShort"),
    }),
  ]
    .filter(Boolean)
    .join(" · ");

  const addedToday = exercise.added ? t("addedToday") : null;
  const note = exercise.insteadOf
    ? t("insteadOf", { name: exercise.insteadOf })
    : addedToday;

  return (
    <section
      id={exercise.id}
      aria-labelledby={titleId}
      className="scroll-mt-[calc(5.5rem+env(safe-area-inset-top))]"
    >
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
            <p className="mt-1 text-balance text-sm text-muted-foreground">
              {detail}
            </p>
          )}
          {note && <p className="text-sm text-muted-foreground">{note}</p>}
        </div>
        <div className="-mr-2.5 -mt-2 flex shrink-0 items-center gap-1">
          {streak && (
            <StreakBadge
              progress={streak}
              onClick={() => setHistoryOpen(true)}
              className="relative after:absolute after:-inset-x-0.5 after:-inset-y-2 after:content-['']"
            />
          )}
          <OptionsMenu
            label={`${tRoot("train.map.options")}, ${exercise.name}`}
          >
            <OptionsMenuItem
              icon={SquarePlay}
              onSelect={() => openTikTok(exercise.name)}
            >
              {tRoot("exercises.tiktokTitle")}
            </OptionsMenuItem>
            {canChangeEquipment(exercise) && (
              <OptionsMenuItem
                icon={Dumbbell}
                onSelect={() => setEquipmentOpen(true)}
              >
                {t("equipment.change")}
              </OptionsMenuItem>
            )}
            <OptionsMenuItem icon={ArrowLeftRight} onSelect={onReplace}>
              {t("menu.replace")}
            </OptionsMenuItem>
            {exercise.replaced && canRestoreOriginal(exercise) && (
              <OptionsMenuItem
                icon={Undo2}
                onSelect={() => day.restoreOriginal(index)}
              >
                {t("menu.backTo", { name: exercise.replaced.name })}
              </OptionsMenuItem>
            )}
            {hasStatus(exercise, "pending") && (
              <OptionsMenuItem
                icon={SkipForward}
                onSelect={() => day.skip(index)}
              >
                {t(
                  hasStatus(exercise, "done")
                    ? "menu.finishHere"
                    : "menu.skipToday",
                )}
              </OptionsMenuItem>
            )}
            {canRemove(exercise) && (
              <OptionsMenuItem
                destructive
                icon={Trash2}
                onSelect={() => day.removeExercise(index)}
              >
                {t("set.remove")}
              </OptionsMenuItem>
            )}
          </OptionsMenu>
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
            doneWith={doneWith(set)}
            onAdvance={() => day.advance(set.clientId)}
            onRetreat={() => day.retreat(set.clientId)}
            onEdit={(values) => day.edit(set.clientId, values)}
            onEditEnd={() => day.endEdit(set.clientId)}
            onToggleUnit={toggleUnit}
          />
        ))}
      </ul>

      <Button
        type="button"
        variant="dashed"
        size="md"
        onClick={() => {
          blurField();
          day.add(index);
        }}
        aria-label={`${t("addSet")}, ${exercise.name}`}
        className="mt-2 min-h-12 rounded-2xl"
      >
        <Plus className="size-5" strokeWidth={2.75} />
        {t("addSet")}
      </Button>

      {equipmentOpen && (
        <ChangeEquipmentSheet
          exercise={exercise}
          unit={unit}
          onConfirm={(chosen) => {
            day.changeEquipment(index, chosen);
            setEquipmentOpen(false);
          }}
          onClose={() => setEquipmentOpen(false)}
        />
      )}
      {historyOpen && streak && (
        <HistorySheet
          sheet={streak}
          blocks={exercise.blocks}
          onClose={() => setHistoryOpen(false)}
        />
      )}
    </section>
  );
}
