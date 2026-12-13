"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { BottomSheet, SheetHeader } from "@/components/base/sheet";
import { Spinner } from "@/components/base/spinner";
import { CreateExerciseModal } from "@/components/exercises/CreateExerciseModal";
import { useExercises } from "@/hooks/useExercises";
import { useAboveKeyboard } from "@/hooks/useVisualViewport";
import { pickedExercise, type SessionExercise } from "@/lib/daySession";
import { exerciseSheetQuery } from "@/lib/queries";
import type { Exercise, TrainingSheet } from "@/lib/types";

const SHEET_WAIT_MS = 5000;

async function loadSheet(
  client: QueryClient,
  exerciseId: string,
  sessionId: string,
): Promise<TrainingSheet | null> {
  const query = exerciseSheetQuery(exerciseId, sessionId);
  await Promise.race([
    client
      .query({ ...query, networkMode: "always", retry: false })
      .catch(() => null),
    new Promise((resolve) => setTimeout(resolve, SHEET_WAIT_MS)),
  ]);
  return client.getQueryData(query.queryKey) ?? null;
}

interface ExercisePickerProps {
  title: string;
  taken: Set<string>;
  sessionId: string;
  onPick: (exercise: SessionExercise) => void;
  onClose: () => void;
}

export function ExercisePicker({
  title,
  taken,
  sessionId,
  onPick,
  onClose,
}: ExercisePickerProps) {
  const t = useTranslations();
  const client = useQueryClient();
  const {
    loadingExercises,
    search,
    setSearch,
    filteredExercises,
    createExercise,
    creatingExercise,
  } = useExercises();
  const [creating, setCreating] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const attempt = useRef(0);
  const style = useAboveKeyboard();

  useEffect(
    () => () => {
      attempt.current += 1;
    },
    [],
  );

  const pick = async (exercise: Exercise) => {
    const mine = ++attempt.current;
    setLoadingId(exercise.id);
    const sheet = await loadSheet(client, exercise.id, sessionId);
    if (mine === attempt.current) onPick(pickedExercise(exercise, sheet));
  };

  const create = async (name: string) => {
    const mine = ++attempt.current;
    const created = await createExercise(name).catch(() => null);
    if (created && mine === attempt.current) await pick(created);
  };

  if (creating)
    return (
      <CreateExerciseModal
        open
        onOpenChange={() => {
          attempt.current += 1;
          setLoadingId(null);
          setCreating(false);
        }}
        initialName={search}
        loading={creatingExercise || loadingId !== null}
        onCreate={(name) => void create(name)}
      />
    );

  const exercises = filteredExercises.filter(({ id }) => !taken.has(id));

  return (
    <BottomSheet
      label={title}
      onClose={onClose}
      style={style}
      className="flex flex-col"
    >
      <div className="mx-auto flex min-h-0 w-full max-w-md flex-col">
        <SheetHeader title={title} onClose={onClose} />
        <div className="mt-3 flex shrink-0 items-center rounded-2xl border-2 border-input bg-muted focus-within:border-primary">
          <Search className="ml-4 size-5 shrink-0 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("workout.picker.search")}
            aria-label={t("workout.picker.search")}
            autoComplete="off"
            enterKeyHint="search"
            className="min-w-0 flex-1 bg-transparent px-3 py-3 text-lg text-foreground outline-none placeholder:text-muted-foreground"
          />
        </div>

        <div className="mt-2 h-[46dvh] min-h-24 overflow-y-auto overscroll-contain">
          {loadingExercises && (
            <p className="px-1 py-4 text-muted-foreground">
              {t("exercises.loading")}
            </p>
          )}
          <ul className="divide-y-2 divide-border">
            {exercises.map((exercise) => (
              <li key={exercise.id}>
                <button
                  type="button"
                  disabled={loadingId !== null}
                  onClick={() => void pick(exercise)}
                  className="flex min-h-14 w-full items-center justify-between gap-3 px-1 py-2 text-left font-bold text-foreground"
                >
                  {exercise.name}
                  {loadingId === exercise.id ? (
                    <Spinner className="size-5 shrink-0 text-primary" />
                  ) : (
                    exercise.createdById && (
                      <span className="kicker shrink-0 text-4xs text-muted-foreground">
                        {t("exercises.unofficial")}
                      </span>
                    )
                  )}
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            disabled={loadingId !== null}
            onClick={() => setCreating(true)}
            className="flex min-h-14 w-full items-center gap-3 px-1 py-2 text-left font-bold text-primary"
          >
            <Plus className="size-5 shrink-0" strokeWidth={2.75} />
            {t("exercises.create", { name: search || t("exercises.newName") })}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
