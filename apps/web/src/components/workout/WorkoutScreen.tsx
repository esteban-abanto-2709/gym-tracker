"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ArrowRight, Plus } from "lucide-react";
import { Button } from "@/components/base/button";
import { PageShell } from "@/components/layout/PageShell";
import { RejectedSetsDialog } from "@/components/train/RejectedSetsDialog";
import { ExercisePicker } from "@/components/workout/ExercisePicker";
import { ExerciseSection } from "@/components/workout/ExerciseSection";
import { FinishWorkoutDialog } from "@/components/workout/FinishWorkoutDialog";
import { UnsentSetsDialog } from "@/components/workout/UnsentSetsDialog";
import { WorkoutHeader } from "@/components/workout/WorkoutHeader";
import { useDaySession } from "@/hooks/useDaySession";
import { useFinishWorkout } from "@/hooks/useFinishWorkout";
import { blurField, reducedMotion } from "@/hooks/useSwipe";
import {
  currentSetId,
  finishDaySession,
  restingSince,
  sessionProgress,
  takenExerciseIds,
  type DaySession,
} from "@/lib/daySession";
import { equipmentQuery, exercisesQuery, sessionsQuery } from "@/lib/queries";
import { routes } from "@/lib/routes";
import { trackAction } from "@/lib/usage";

export function WorkoutScreen({ initial }: { initial: DaySession }) {
  const t = useTranslations("workout");
  const tMap = useTranslations("train.map");
  const router = useRouter();
  const day = useDaySession(initial);
  const { session, learned } = day;
  const [openedAt] = useState(() => Date.now());
  const [confirming, setConfirming] = useState(false);
  const [picking, setPicking] = useState<{ replacing?: number } | null>(null);
  const [arrived, setArrived] = useState<string | null>(null);
  const closing = useFinishWorkout((discarded) => {
    if (finishDaySession(session, discarded)) {
      trackAction("workout_finished");
      window.history.replaceState(
        null,
        "",
        routes.workoutSummary(session.routineId, session.sessionId),
      );
    } else router.replace(routes.home());
  });

  useQuery(equipmentQuery);
  useQuery(exercisesQuery);
  useInfiniteQuery({
    ...sessionsQuery,
    enabled: ({ state }) => state.dataUpdatedAt < openedAt,
  });

  useEffect(() => {
    if (!arrived) return;
    document
      .getElementById(arrived)
      ?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth" });
  }, [arrived]);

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
              key={exercise.id}
              exercise={exercise}
              index={index}
              currentSet={currentSet}
              day={day}
              onReplace={() => setPicking({ replacing: index })}
            />
          ))}

          <Button
            type="button"
            variant="dashed"
            size="md"
            onClick={() => {
              blurField();
              setPicking({});
            }}
            className="min-h-15 rounded-2xl text-foreground"
          >
            <Plus className="size-5" strokeWidth={2.75} />
            {tMap("addExercise")}
          </Button>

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

      {picking && (
        <ExercisePicker
          title={
            picking.replacing === undefined
              ? tMap("addExercise")
              : t("picker.replace")
          }
          taken={takenExerciseIds(session)}
          sessionId={session.sessionId}
          onPick={(exercise) => {
            if (picking.replacing === undefined) day.addExercise(exercise);
            else day.replace(picking.replacing, exercise);
            setPicking(null);
            setArrived(exercise.id);
          }}
          onClose={() => setPicking(null)}
        />
      )}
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
