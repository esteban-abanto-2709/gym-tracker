"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/base/button";
import { PageShell } from "@/components/layout/PageShell";
import { RejectedSetsDialog } from "@/components/train/RejectedSetsDialog";
import { ExerciseSection } from "@/components/workout/ExerciseSection";
import { FinishWorkoutDialog } from "@/components/workout/FinishWorkoutDialog";
import { UnsentSetsDialog } from "@/components/workout/UnsentSetsDialog";
import { WorkoutHeader } from "@/components/workout/WorkoutHeader";
import { useDaySession } from "@/hooks/useDaySession";
import { useFinishWorkout } from "@/hooks/useFinishWorkout";
import { blurField } from "@/hooks/useSwipe";
import {
  clearDaySession,
  currentSetId,
  restingSince,
  sessionProgress,
  type DaySession,
} from "@/lib/daySession";
import { equipmentQuery } from "@/lib/queries";
import { routes } from "@/lib/routes";

export function WorkoutScreen({ initial }: { initial: DaySession }) {
  const t = useTranslations("workout");
  const router = useRouter();
  const day = useDaySession(initial);
  const { session, learned } = day;
  const [confirming, setConfirming] = useState(false);
  const closing = useFinishWorkout(() => {
    clearDaySession(session.userId);
    router.replace(routes.home());
  });

  useQuery(equipmentQuery);

  const { done, pending, total } = sessionProgress(session);
  const currentSet = currentSetId(session);

  return (
    <PageShell variant="history" className="overflow-clip">
      <WorkoutHeader
        name={session.routineName}
        restingSince={restingSince(session)}
        done={done}
        total={total}
      />

      <main className="relative z-10 flex-1 px-4 pb-10 pt-6">
        <div className="mx-auto max-w-md space-y-7">
          {!learned && (
            <p className="flex items-center justify-center gap-2 text-sm font-bold text-foreground">
              <ArrowRight className="size-5 text-primary" strokeWidth={2.75} />
              {t("swipeHint")}
            </p>
          )}

          {session.exercises.map((exercise, index) => (
            <ExerciseSection
              key={exercise.sets[0]?.clientId ?? index}
              exercise={exercise}
              index={index}
              currentSet={currentSet}
              day={day}
            />
          ))}

          <Button
            type="button"
            onClick={() => {
              blurField();
              if (pending > 0) setConfirming(true);
              else void closing.finish();
            }}
          >
            {t("finish.action")}
          </Button>
        </div>
      </main>

      <FinishWorkoutDialog
        open={confirming}
        pending={pending}
        onClose={() => setConfirming(false)}
        onFinish={() => void closing.finish()}
      />
      <UnsentSetsDialog
        sets={closing.unsent}
        sending={closing.sending}
        onRetry={() => void closing.finish()}
        onLeave={closing.leaveUnsent}
        onClose={closing.closeUnsent}
      />
      <RejectedSetsDialog
        sets={closing.rejected}
        onDiscard={closing.discardRejected}
        onClose={closing.closeRejected}
      />
    </PageShell>
  );
}
