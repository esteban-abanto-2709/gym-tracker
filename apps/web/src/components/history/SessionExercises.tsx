import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronRight, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { OptionsMenu, OptionsMenuItem } from "@/components/base/menu";
import { surfaceClass } from "@/components/base/surface";
import { ProgressSheet } from "@/components/history/ProgressSheet";
import { SetValue } from "@/components/workout/SetValue";
import { useEquipmentName } from "@/hooks/useEquipment";
import { groupByExercise, type HistoryGroup } from "@/lib/historyGroups";
import type { Workout } from "@/lib/types";
import { cn } from "@/lib/utils";

interface SessionExercisesProps {
  sets: Workout[];
  onRepeat: (set: Workout) => void;
  onEdit: (set: Workout) => void;
  onDelete: (set: Workout) => void;
}

export function SessionExercises({
  sets,
  onRepeat,
  onEdit,
  onDelete,
}: SessionExercisesProps) {
  const t = useTranslations("history");
  const equipmentName = useEquipmentName();
  const [open, setOpen] = useState<HistoryGroup | null>(null);
  return (
    <>
      <ul className={cn(surfaceClass, "divide-y divide-input")}>
        {groupByExercise(sets).map((group) => (
          <li key={group.key} className="px-4 pb-1.5 pt-2">
            <h3>
              <button
                type="button"
                onClick={() => setOpen(group)}
                className="flex min-h-11 w-full items-center justify-between gap-3 text-left transition-colors hover:text-primary"
              >
                <span className="min-w-0">
                  <span className="block font-bold leading-snug">
                    {group.name}
                  </span>
                  {group.equipment && (
                    <span className="block text-xs text-muted-foreground">
                      {equipmentName(group.equipmentId, group.equipment)}
                    </span>
                  )}
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
              </button>
            </h3>
            <ul className="-mx-2 flex flex-wrap">
              {group.sets.map((set) => (
                <li key={set.id}>
                  <OptionsMenu
                    align="start"
                    className="flex min-h-11 min-w-11 items-center justify-center whitespace-nowrap rounded-xl px-2 tabular-nums transition-colors hover:bg-muted data-[state=open]:bg-muted"
                    trigger={
                      <span>
                        <SetValue set={set} unit="kg" />
                      </span>
                    }
                  >
                    <OptionsMenuItem
                      icon={RotateCcw}
                      onSelect={() => onRepeat(set)}
                    >
                      {t("repeatSet")}
                    </OptionsMenuItem>
                    <OptionsMenuItem icon={Pencil} onSelect={() => onEdit(set)}>
                      {t("editSet")}
                    </OptionsMenuItem>
                    <OptionsMenuItem
                      icon={Trash2}
                      destructive
                      onSelect={() => onDelete(set)}
                    >
                      {t("deleteSet")}
                    </OptionsMenuItem>
                  </OptionsMenu>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      {open && <ProgressSheet group={open} onClose={() => setOpen(null)} />}
    </>
  );
}
