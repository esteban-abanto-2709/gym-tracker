"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { PageShell } from "@/components/layout/PageShell";
import { AppHeader } from "@/components/layout/AppHeader";
import { BottomNav } from "@/components/layout/BottomNav";
import { useWorkoutHistory } from "@/hooks/useWorkoutHistory";
import { useSetActions } from "@/hooks/useSetActions";
import { ExerciseFilterSheet } from "@/components/history/ExerciseFilterSheet";
import { FilteredHistory } from "@/components/history/FilteredHistory";
import { SessionSets } from "@/components/history/SessionSets";
import { EditWorkoutDialog } from "@/components/history/EditWorkoutDialog";
import { DeleteWorkoutDialog } from "@/components/history/DeleteWorkoutDialog";
import { ExportSheet } from "@/components/history/ExportSheet";
import { exercisesQuery } from "@/lib/queries";
import { routes } from "@/lib/routes";
import { setMeasure } from "@/lib/setDisplay";
import { todayLocal } from "@/lib/measurements";
import {
  Calendar,
  ChevronRight,
  ListFilter,
  Share,
  X,
  type LucideIcon,
} from "lucide-react";
import { heading } from "@/components/base/heading";
import { cn } from "@/lib/utils";

export default function HistoryPage() {
  return (
    <Suspense>
      <History />
    </Suspense>
  );
}

function History() {
  const t = useTranslations("history");
  const exerciseId = useSearchParams().get("exercise");
  const { data: catalog } = useQuery(exercisesQuery);
  const exerciseName = catalog?.find((e) => e.id === exerciseId)?.name ?? "";
  const [filterOpen, setFilterOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const {
    sessions,
    currentSession,
    setSelectedSession,
    currentWorkouts,
    loading,
    hasMore,
    loadMore,
    loadingMore,
    firstDay,
    sessionLabel,
    sessionTitle,
  } = useWorkoutHistory();
  const {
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
  } = useSetActions();

  const filterBy = (id: string) => {
    setFilterOpen(false);
    const url = routes.history(id);
    if (exerciseId) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
    window.scrollTo(0, 0);
  };

  const actions = {
    onRepeat: handleRepeat,
    onEdit: handleEditClick,
    onDelete: setDeletingWorkout,
    onFilter: filterBy,
  };

  return (
    <PageShell variant="history">
      <AppHeader
        title={t("title")}
        sticky
        leftAction={<div className="w-17" />}
        rightAction={
          <div className="flex items-center gap-5">
            <HeaderButton
              icon={ListFilter}
              label={t("filter")}
              onClick={() => setFilterOpen(true)}
              disabled={sessions.length === 0}
            />
            <HeaderButton
              icon={Share}
              label={t("export")}
              onClick={() => setExportOpen(true)}
              disabled={sessions.length === 0}
            />
          </div>
        }
      >
        {exerciseId ? (
          <div className="flex pb-2">
            <button
              type="button"
              onClick={() =>
                window.history.replaceState(null, "", routes.history())
              }
              aria-label={t("removeFilter", { name: exerciseName })}
              className="flex min-h-11 min-w-0 items-center gap-2 rounded-xl border-2 border-primary bg-primary/10 px-4 text-left text-sm font-bold text-primary"
            >
              <span className="truncate">{exerciseName}</span>
              <X className="size-4 shrink-0" strokeWidth={3} />
            </button>
          </div>
        ) : (
          <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide no-scrollbar items-center">
            <Calendar className="w-4 h-4 text-muted-foreground shrink-0" />
            {!loading && sessions.length === 0 && (
              <span className="text-sm text-muted-foreground">
                {t("noRecords")}
              </span>
            )}
            {sessions.map((session) => (
              <button
                key={session.id}
                onClick={() => setSelectedSession(session.id)}
                className={cn(
                  "flex-none px-4 py-2 rounded-xl kicker text-3xs transition-all border-2",
                  currentSession?.id === session.id
                    ? "bg-primary border-primary text-primary-foreground shadow-lg shadow-primary/25"
                    : "bg-card border-input text-muted-foreground hover:border-border",
                )}
              >
                {sessionLabel(session)}
              </button>
            ))}
            {hasMore && (
              <button
                type="button"
                onClick={() => void loadMore()}
                disabled={loadingMore}
                aria-label={t("loadOlder")}
                className="flex-none flex items-center gap-1 px-4 py-2 rounded-xl kicker text-3xs border-2 bg-card border-input text-muted-foreground hover:border-border disabled:opacity-50"
              >
                {t("more")}
                <ChevronRight className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
      </AppHeader>

      {/* Main Content */}
      <main className="flex-1 px-6 pt-6 pb-nav overflow-y-auto relative z-10 max-w-md mx-auto w-full">
        {exerciseId ? (
          <FilteredHistory
            key={exerciseId}
            exerciseId={exerciseId}
            {...actions}
          />
        ) : loading ? (
          <div className="flex flex-col items-center justify-center h-64 space-y-4">
            <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-muted-foreground font-medium animate-pulse">
              {t("loading")}
            </p>
          </div>
        ) : !currentSession ? (
          <div className="flex flex-col items-center justify-center h-64 space-y-6 text-center animate-fade-in-up">
            <div className="w-20 h-20 bg-muted/50 rounded-full flex items-center justify-center">
              <Calendar className="w-10 h-10 text-muted-foreground/50" />
            </div>
            <div className="space-y-2">
              <h2 className={heading({ size: "sm" })}>{t("empty")}</h2>
              <p className="text-sm text-muted-foreground max-w-[250px]">
                {t("emptyHint")}
              </p>
            </div>
            <Link
              href="/log"
              className="px-8 py-3 bg-primary text-primary-foreground rounded-2xl font-display uppercase tracking-wide text-lg shadow-lg shadow-primary/20 hover:scale-105 transition-all"
            >
              {t("startTraining")}
            </Link>
          </div>
        ) : (
          <SessionSets
            title={sessionTitle(currentSession)}
            sets={currentWorkouts}
            timeZone={currentSession.timeZone}
            empty={t("noSets")}
            {...actions}
          />
        )}
      </main>

      {/* Edit Dialog */}
      <EditWorkoutDialog
        open={!!editingWorkout}
        onOpenChange={(open) => !open && setEditingWorkout(null)}
        measure={editingWorkout ? setMeasure(editingWorkout) : "weight_reps"}
        weight={editWeight}
        onWeightChange={setEditWeight}
        reps={editReps}
        onRepsChange={setEditReps}
        durationSec={editDuration}
        onDurationChange={setEditDuration}
        loading={actionLoading}
        onSave={saveEdit}
      />

      {/* Delete Confirmation Dialog */}
      <DeleteWorkoutDialog
        open={!!deletingWorkout}
        onOpenChange={(open) => !open && setDeletingWorkout(null)}
        loading={actionLoading}
        onConfirm={confirmDelete}
      />

      {filterOpen && (
        <ExerciseFilterSheet
          onPick={filterBy}
          onClose={() => setFilterOpen(false)}
        />
      )}

      {exportOpen && (
        <ExportSheet
          firstDay={firstDay ?? todayLocal()}
          onClose={() => setExportOpen(false)}
        />
      )}

      <Suspense>
        <QueryExportSheet firstDay={firstDay ?? todayLocal()} />
      </Suspense>

      <BottomNav />
    </PageShell>
  );
}

function HeaderButton({
  icon: Icon,
  label,
  ...props
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  disabled: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="text-muted-foreground hover:text-foreground transition-all hover:scale-105 active:scale-95 disabled:opacity-30"
      {...props}
    >
      <Icon className="w-6 h-6" />
    </button>
  );
}

function QueryExportSheet({ firstDay }: { firstDay: string }) {
  const params = useSearchParams();
  const [dismissed, setDismissed] = useState(false);
  if (dismissed || !params.has("export")) return null;
  return (
    <ExportSheet
      firstDay={firstDay}
      onClose={() => {
        setDismissed(true);
        window.history.replaceState(null, "", routes.history());
      }}
    />
  );
}
