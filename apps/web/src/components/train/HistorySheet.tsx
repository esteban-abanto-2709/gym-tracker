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
  progress,
  target,
  onClose,
}: {
  progress: Pick<EquipmentSheet, "streak" | "suggestion" | "sessions">;
  target: ReturnType<typeof streakTarget>;
  onClose: () => void;
}) {
  const t = useTranslations("train.progress");
  const title = t("history", { streak: progress.streak ?? 0 });
  return (
    <BottomSheet label={title} onClose={onClose}>
      <div className="mx-auto max-w-md">
        <SheetHeader
          title={
            <span className="flex items-center gap-2">
              <Flame
                className={cn(
                  "size-6",
                  progress.streak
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
          <ExerciseHistory progress={progress} />
        </div>
      </div>
    </BottomSheet>
  );
}
