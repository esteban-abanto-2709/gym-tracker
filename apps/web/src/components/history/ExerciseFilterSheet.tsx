"use client";

import { useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/base/button";
import { SearchField } from "@/components/base/search-field";
import { BottomSheet, SheetHeader } from "@/components/base/sheet";
import { Spinner } from "@/components/base/spinner";
import { useExercises } from "@/hooks/useExercises";
import { useAboveKeyboard } from "@/hooks/useVisualViewport";
import { loggedExercisesQuery } from "@/lib/queries";

export function ExerciseFilterSheet({
  onPick,
  onClose,
}: {
  onPick: (exerciseId: string) => void;
  onClose: () => void;
}) {
  const t = useTranslations();
  const { search, setSearch, filteredExercises, loadingExercises } =
    useExercises();
  const logged = useQuery(loggedExercisesQuery);
  const exercises = filteredExercises.filter(({ id }) =>
    logged.data?.includes(id),
  );
  const title = t("history.filter");

  return (
    <BottomSheet
      label={title}
      onClose={onClose}
      style={useAboveKeyboard()}
      className="flex flex-col"
    >
      <div className="mx-auto flex min-h-0 w-full max-w-md flex-col">
        <SheetHeader title={title} onClose={onClose} />
        <div className="mt-3 flex flex-col">
          <SearchField
            value={search}
            onChange={setSearch}
            label={t("workout.picker.search")}
          />
        </div>
        <div className="mt-2 h-[46dvh] min-h-24 overflow-y-auto overscroll-contain">
          {exercises.length > 0 ? (
            <ul className="divide-y-2 divide-border">
              {exercises.map(({ id, name }) => (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => onPick(id)}
                    className="min-h-14 w-full px-1 py-2 text-left font-bold text-foreground"
                  >
                    {name}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="grid min-h-24 place-items-center text-muted-foreground">
              {logged.isFetching || loadingExercises ? (
                <Spinner className="size-8 text-primary" />
              ) : logged.data ? (
                <p>{t("history.noMatch")}</p>
              ) : (
                <Button
                  variant="muted"
                  size="md"
                  onClick={() => void logged.refetch()}
                >
                  {t("errors.retry")}
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
