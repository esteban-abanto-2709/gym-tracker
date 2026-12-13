"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { api } from "@/lib/api";
import { flushPendingSets } from "@/lib/pendingSets";
import { routes } from "@/lib/routes";
import type { ExerciseProgress as Progress } from "@/lib/types";
import {
  ExerciseHistory,
  HistoryGoal,
  StreakBadge,
} from "@/components/train/ExerciseHistory";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { Flame } from "lucide-react";

interface ExerciseProgressProps {
  exerciseId: string;
  routineId: string;
  setsDone: number;
}

export function ExerciseProgress({
  exerciseId,
  routineId,
  setsDone,
}: ExerciseProgressProps) {
  const t = useTranslations("train.progress");
  const [progress, setProgress] = useState<Progress | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    flushPendingSets()
      .then(() =>
        api.get<Progress>(
          routes.api.workouts.progress(
            exerciseId,
            routineId,
            Intl.DateTimeFormat().resolvedOptions().timeZone,
          ),
        ),
      )
      .then((data) => {
        if (active) setProgress(data);
      })
      .catch((e) => console.error("Error fetching exercise progress:", e));
    return () => {
      active = false;
    };
  }, [exerciseId, routineId, setsDone]);

  if (
    !progress ||
    progress.streak == null ||
    !progress.sessions.some((s) => !s.free)
  )
    return null;

  const lit = progress.streak > 0;
  const { target } = progress;

  return (
    <>
      <StreakBadge
        progress={progress}
        onClick={() => setOpen(true)}
        className={cn(
          "absolute -top-4 right-4 shadow-lg animate-pop",
          lit ? "shadow-primary/30" : "text-muted-foreground/70",
        )}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[425px] rounded-2xl max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display uppercase tracking-tight text-2xl flex items-center gap-2">
              <Flame
                className={cn(
                  "w-6 h-6",
                  lit ? "text-primary fill-current" : "text-muted-foreground",
                )}
              />
              {t("history", { streak: progress.streak })}
            </DialogTitle>
            {target && <HistoryGoal target={target} />}
          </DialogHeader>

          <ExerciseHistory progress={progress} />
        </DialogContent>
      </Dialog>
    </>
  );
}
