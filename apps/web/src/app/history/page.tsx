"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { PageShell } from "@/components/layout/PageShell";
import { AppHeader } from "@/components/layout/AppHeader";
import { BottomNav } from "@/components/layout/BottomNav";
import { useWorkoutHistory } from "@/hooks/useWorkoutHistory";
import { useSetActions } from "@/hooks/useSetActions";
import { HistoryRow } from "@/components/history/HistoryRow";
import { EditWorkoutDialog } from "@/components/history/EditWorkoutDialog";
import { DeleteWorkoutDialog } from "@/components/history/DeleteWorkoutDialog";
import { ExportSheet } from "@/components/history/ExportSheet";
import { routes } from "@/lib/routes";
import { setMeasure } from "@/lib/setDisplay";
import { todayLocal } from "@/lib/measurements";
import { Calendar, ChevronRight, Share } from "lucide-react";
import { heading } from "@/components/base/heading";
import { surfaceClass } from "@/components/base/surface";
import { cn } from "@/lib/utils";

export default function HistoryPage() {
  const t = useTranslations("history");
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

  return (
    <PageShell variant="history">
      <AppHeader
        title={t("title")}
        sticky
        rightAction={
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            disabled={sessions.length === 0}
            aria-label={t("export")}
            title={t("export")}
            className="text-muted-foreground hover:text-foreground transition-all hover:scale-105 active:scale-95 disabled:opacity-30"
          >
            <Share className="w-6 h-6" />
          </button>
        }
      >
        {/* Date Selector Pills */}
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
      </AppHeader>

      {/* Main Content */}
      <main className="flex-1 px-6 pt-6 pb-nav overflow-y-auto relative z-10 max-w-md mx-auto w-full">
        {loading ? (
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
          <div className="space-y-10">
            <section className="animate-fade-in-up">
              <h2 className="kicker text-3xs text-muted-foreground mb-4 px-1">
                {sessionTitle(currentSession)}
              </h2>

              {currentWorkouts.length === 0 ? (
                <p className="text-sm text-muted-foreground opacity-70">
                  {t("noSets")}
                </p>
              ) : (
                <ul
                  className={cn(
                    surfaceClass,
                    "divide-y divide-input overflow-hidden",
                  )}
                >
                  {currentWorkouts.map((set) => (
                    <HistoryRow
                      key={set.id}
                      set={set}
                      timeZone={currentSession.timeZone}
                      onRepeat={handleRepeat}
                      onEdit={handleEditClick}
                      onDelete={setDeletingWorkout}
                    />
                  ))}
                </ul>
              )}
            </section>
          </div>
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
