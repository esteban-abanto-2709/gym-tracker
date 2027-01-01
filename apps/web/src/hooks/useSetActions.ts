import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { notifyError } from "@/lib/notify";
import {
  loggedExercisesQuery,
  progressKey,
  sessionQuery,
  sessionsQuery,
} from "@/lib/queries";
import { routes } from "@/lib/routes";
import { setMeasure } from "@/lib/setDisplay";
import type { Workout } from "@/lib/types";

export function useSetActions() {
  const t = useTranslations("history");
  const router = useRouter();
  const queryClient = useQueryClient();
  const [editingWorkout, setEditingWorkout] = useState<Workout | null>(null);
  const [deletingWorkout, setDeletingWorkout] = useState<Workout | null>(null);
  const [editReps, setEditReps] = useState("");
  const [editWeight, setEditWeight] = useState("");
  const [editDuration, setEditDuration] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  const handleRepeat = useCallback(
    (exercise: Workout) => {
      sessionStorage.setItem(
        "gymtrack-last-set",
        JSON.stringify({
          exerciseId: exercise.exercise.id,
          weight: exercise.weight?.toString() ?? "",
          reps: exercise.reps?.toString() ?? "",
          durationSec: exercise.durationSec?.toString() ?? "",
          measure: setMeasure(exercise),
          equipmentId: exercise.equipmentId,
        }),
      );
      router.push("/log?repeat=true");
    },
    [router],
  );

  const handleEditClick = useCallback((workout: Workout) => {
    setEditingWorkout(workout);
    setEditReps(workout.reps?.toString() ?? "");
    setEditWeight(workout.weight?.toString() ?? "");
    setEditDuration(workout.durationSec?.toString() ?? "");
  }, []);

  const saveEdit = useCallback(async () => {
    if (!editingWorkout) return;
    setActionLoading(true);
    const run = async () => {
      try {
        const measure = setMeasure(editingWorkout);
        const changes =
          measure === "time"
            ? { durationSec: Number(editDuration) }
            : measure === "reps"
              ? { reps: Number(editReps) }
              : {
                  reps: Number(editReps),
                  weight: Number(editWeight),
                };

        await api.patch(routes.api.workouts.update(editingWorkout.id), changes);

        queryClient.setQueryData(
          sessionQuery(editingWorkout.sessionId ?? "").queryKey,
          (prev) =>
            prev && {
              sets: prev.sets.map((w) =>
                w.id === editingWorkout.id ? { ...w, ...changes } : w,
              ),
            },
        );
        void queryClient.invalidateQueries({ queryKey: progressKey });
        await queryClient.invalidateQueries({
          queryKey: loggedExercisesQuery.queryKey,
        });
        setEditingWorkout(null);
      } catch {
        notifyError(t("saveError"), run);
      } finally {
        setActionLoading(false);
      }
    };
    await run();
  }, [editingWorkout, editReps, editWeight, editDuration, queryClient, t]);

  const confirmDelete = useCallback(async () => {
    if (!deletingWorkout) return;
    const { id, sessionId } = deletingWorkout;
    setActionLoading(true);
    const run = async () => {
      try {
        await api.delete(routes.api.workouts.delete(id));
        queryClient.setQueryData(
          sessionQuery(sessionId ?? "").queryKey,
          (prev) => prev && { sets: prev.sets.filter((w) => w.id !== id) },
        );
        queryClient.setQueryData(
          sessionsQuery.queryKey,
          (prev) =>
            prev && {
              ...prev,
              pages: prev.pages.map((page) => ({
                ...page,
                sessions: page.sessions
                  .map((s) =>
                    s.id === sessionId ? { ...s, sets: s.sets - 1 } : s,
                  )
                  .filter((s) => s.sets > 0),
              })),
            },
        );
        void queryClient.invalidateQueries({ queryKey: progressKey });
        await queryClient.invalidateQueries({
          queryKey: loggedExercisesQuery.queryKey,
        });
        setDeletingWorkout(null);
      } catch {
        notifyError(t("deleteError"), run);
      } finally {
        setActionLoading(false);
      }
    };
    await run();
  }, [deletingWorkout, queryClient, t]);

  return {
    handleRepeat,
    editingWorkout,
    setEditingWorkout,
    editReps,
    setEditReps,
    editWeight,
    setEditWeight,
    editDuration,
    setEditDuration,
    handleEditClick,
    saveEdit,
    deletingWorkout,
    setDeletingWorkout,
    confirmDelete,
    actionLoading,
  };
}
