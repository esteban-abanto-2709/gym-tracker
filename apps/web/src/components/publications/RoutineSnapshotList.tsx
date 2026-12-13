import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Play } from "lucide-react";
import { formatBlocks } from "@/lib/blocks";
import { openTikTok } from "@/lib/tiktok";
import type { RoutineItem } from "@/lib/types";
import { useEquipmentName } from "@/hooks/useEquipment";
import { surfaceClass } from "@/components/base/surface";
import { cn } from "@/lib/utils";

interface SnapshotRoutine {
  id: string;
  name: string;
  items: RoutineItem[];
}

export function RoutineSnapshotList<T extends SnapshotRoutine>({
  routines,
  renderAction,
}: {
  routines: T[];
  renderAction?: (routine: T) => ReactNode;
}) {
  const tBlocks = useTranslations("blocks");
  const tExercises = useTranslations("exercises");
  const equipmentName = useEquipmentName();
  return (
    <div className="space-y-3">
      {routines.map((routine, index) => (
        <section key={routine.id} className={cn(surfaceClass, "p-4")}>
          <div className="flex items-center gap-3">
            <span className="shrink-0 w-7 h-7 rounded-lg bg-secondary grid place-items-center font-display text-muted-foreground">
              {index + 1}
            </span>
            <h2 className="min-w-0 flex-1 font-bold text-foreground text-lg leading-tight truncate">
              {routine.name}
            </h2>
            {renderAction?.(routine)}
          </div>
          <ul className="mt-3">
            {routine.items.map((item) => {
              const target = [
                equipmentName(item.equipmentId ?? null, ""),
                formatBlocks(item.blocks, {
                  ramp: tBlocks("ramp"),
                  warmup: tBlocks("warmupShort"),
                }),
              ]
                .filter(Boolean)
                .join(" · ");
              return (
                <li key={item.id ?? item.position}>
                  <button
                    type="button"
                    onClick={() => openTikTok(item.exercise.name)}
                    className="flex w-full items-center gap-2 py-3 text-left text-sm"
                    aria-label={tExercises("tiktok", {
                      name: item.exercise.name,
                    })}
                  >
                    <Play className="w-3.5 h-3.5 shrink-0 fill-current text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate text-foreground">
                      {item.exercise.name}
                    </span>
                    {target && (
                      <span className="max-w-2/3 shrink-0 text-right text-xs text-muted-foreground">
                        {target}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
