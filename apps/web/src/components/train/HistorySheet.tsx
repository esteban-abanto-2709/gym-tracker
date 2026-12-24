import { useTranslations } from "next-intl";
import { Flame } from "lucide-react";
import { BottomSheet, SheetHeader } from "@/components/base/sheet";
import {
  ExerciseHistory,
  HistoryGoal,
} from "@/components/train/ExerciseHistory";
import type { streakTarget } from "@/lib/blocks";
import type { EquipmentSheet } from "@/lib/types";
import { cn } from "@/lib/utils";

export function HistorySheet({
  kicker,
  progress,
  target,
  onClose,
}: {
  kicker?: string;
  progress: Pick<EquipmentSheet, "streak" | "suggestion" | "sessions">;
  target: ReturnType<typeof streakTarget>;
  onClose: () => void;
}) {
  const t = useTranslations("train.progress");
  const { streak } = progress;
  const title = streak == null ? t("title") : t("history", { streak });
  return (
    <BottomSheet label={title} onClose={onClose}>
      <div className="mx-auto max-w-md">
        <SheetHeader
          kicker={kicker}
          title={
            <span className="flex items-center gap-2">
              {streak != null && (
                <Flame
                  className={cn(
                    "size-6",
                    streak
                      ? "fill-current text-primary"
                      : "text-muted-foreground",
                  )}
                />
              )}
              {title}
            </span>
          }
          onClose={onClose}
        />
        <div className={cn("space-y-4", target ? "mt-2" : "mt-4")}>
          {target && <HistoryGoal target={target} />}
          <ExerciseHistory progress={progress} />
        </div>
      </div>
    </BottomSheet>
  );
}
