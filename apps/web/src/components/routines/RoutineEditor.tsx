"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import {
  restrictToVerticalAxis,
  restrictToParentElement,
} from "@dnd-kit/modifiers";
import { api } from "@/lib/api";
import { routes } from "@/lib/routes";
import { notifyError, notifyUndo } from "@/lib/notify";
import {
  exerciseSheetQuery,
  programsQuery,
  refetchAll,
  routineQuery,
  routinesQuery,
} from "@/lib/queries";
import {
  clearRoutineDraft,
  NEW_ROUTINE,
  readRoutineDrafts,
  sameRoutine,
  saveRoutineDraft,
  type DraftBlock,
  type DraftItem,
  type DraftStep,
  type RoutineDraft,
} from "@/lib/routineDraft";
import type { Exercise, Routine, RoutineBlock } from "@/lib/types";
import { useAuth } from "@/lib/auth-context";
import { useExercises } from "@/hooks/useExercises";
import { useRoutines } from "@/hooks/useRoutines";
import { ExerciseCombobox } from "@/components/exercises/ExerciseCombobox";
import { CreateExerciseModal } from "@/components/exercises/CreateExerciseModal";
import { PageShell } from "@/components/layout/PageShell";
import { AppHeader, BackAction } from "@/components/layout/AppHeader";
import { SortableExerciseItem } from "@/components/routines/SortableExerciseItem";
import Link from "next/link";
import { Globe, PencilLine, Plus } from "lucide-react";
import { Button } from "@/components/base/button";
import { LoadingOverlay, Spinner } from "@/components/base/spinner";
import { heading } from "@/components/base/heading";
import { surfaceClass } from "@/components/base/surface";
import { cn } from "@/lib/utils";
import { NAME_MAX } from "@/lib/limits";

interface RoutineEditorProps {
  routineId?: string;
}

const newKey = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);

const toNullableInt = (value: string): number | null => {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? Math.trunc(n) : null;
};

const toRepRange = (min: string, max: string) => {
  const [reps = null, repsMax = null] = [toNullableInt(min), toNullableInt(max)]
    .filter((n): n is number => n !== null)
    .sort((a, b) => a - b);
  return { reps, repsMax: repsMax === reps ? null : repsMax };
};

const DEFAULT_RAMP: DraftStep[] = [
  { reps: "10", pct: "50" },
  { reps: "5", pct: "70" },
  { reps: "3", pct: "85" },
];

const emptyBlock = (): DraftBlock => ({
  key: newKey(),
  kind: "weight_reps",
  sets: "",
  reps: "",
  repsMax: "",
  durationSec: "",
  steps: [],
});

const toDraftBlock = (block: RoutineBlock): DraftBlock => ({
  key: newKey(),
  kind: block.kind,
  sets: ("sets" in block ? block.sets : null)?.toString() ?? "",
  reps: ("reps" in block ? block.reps : null)?.toString() ?? "",
  repsMax: ("repsMax" in block ? block.repsMax : null)?.toString() ?? "",
  durationSec:
    ("durationSec" in block ? block.durationSec : null)?.toString() ?? "",
  steps:
    block.kind === "ramp"
      ? block.steps.map((step) => ({
          reps: step.reps?.toString() ?? "",
          pct: step.pct?.toString() ?? "",
        }))
      : [],
});

const toBlock = (block: DraftBlock): RoutineBlock => {
  const sets = toNullableInt(block.sets);
  const reps = toNullableInt(block.reps);
  const durationSec = toNullableInt(block.durationSec);
  switch (block.kind) {
    case "weight_reps":
      return {
        kind: "weight_reps",
        sets,
        ...toRepRange(block.reps, block.repsMax),
      };
    case "reps":
      return { kind: "reps", sets, ...toRepRange(block.reps, block.repsMax) };
    case "time":
      return { kind: "time", sets, durationSec };
    case "warmup":
      return { kind: "warmup", sets, reps };
    case "ramp":
      return {
        kind: "ramp",
        steps: block.steps.map((step) => ({
          reps: toNullableInt(step.reps),
          pct: toNullableInt(step.pct),
        })),
      };
  }
};

const EMPTY: RoutineDraft = { name: "", items: [] };

const toDraft = (routine: Routine): RoutineDraft => ({
  name: routine.name,
  items: routine.items.map((item) => ({
    key: newKey(),
    exerciseId: item.exerciseId,
    exerciseName: item.exercise.name,
    equipmentId: item.equipmentId ?? null,
    blocks: item.blocks.map(toDraftBlock),
  })),
});

export function RoutineEditor({ routineId }: RoutineEditorProps) {
  const t = useTranslations();
  const router = useRouter();
  const queryClient = useQueryClient();
  const isEdit = Boolean(routineId);

  const {
    loadingExercises,
    search,
    setSearch,
    filteredExercises,
    createExercise,
    creatingExercise,
  } = useExercises();

  const { routines } = useRoutines();

  const { user } = useAuth();
  const userId = user?.id ?? "";
  const draftId = routineId ?? NEW_ROUTINE;
  const [stored] = useState(() => readRoutineDrafts(userId)[draftId]);
  const [name, setName] = useState(stored?.name ?? "");
  const [items, setItems] = useState<DraftItem[]>(stored?.items ?? []);
  const [restored, setRestored] = useState(Boolean(stored));
  const [original, setOriginal] = useState(isEdit ? null : EMPTY);
  const source = useQuery(routineQuery(routineId ?? ""));
  const loadingRoutine = isEdit && source.isPending;
  const [saving, setSaving] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  if (!original && source.data) {
    const saved = toDraft(source.data);
    setOriginal(saved);
    if (!stored) {
      setName(saved.name);
      setItems(saved.items);
    }
  }

  const unsaved = original ? !sameRoutine(original, { name, items }) : restored;

  useEffect(() => {
    if (saving) return;
    if (unsaved) saveRoutineDraft(userId, draftId, { name, items });
    else if (original) clearRoutineDraft(userId, draftId);
  }, [saving, unsaved, original, userId, draftId, name, items]);

  const discard = () => {
    if (!original) return;
    toast.dismiss();
    setName(original.name);
    setItems(original.items);
    setRestored(false);
    notifyUndo(t("routines.editor.discarded"), t("common.undo"), () => {
      setName(name);
      setItems(items);
      setRestored(true);
    });
  };

  useEffect(() => () => void toast.dismiss(), []);

  const suggestEquipment = async (itemKey: string, exerciseId: string) => {
    const sheet = await queryClient
      .query(exerciseSheetQuery(exerciseId, null))
      .catch(() => null);
    if (!sheet) return;
    setItems((prev) =>
      prev.map((item) =>
        item.key === itemKey && item.equipmentId === undefined
          ? { ...item, equipmentId: sheet.equipmentId }
          : item,
      ),
    );
  };

  const addItem = (exercise: Exercise) => {
    const key = newKey();
    void suggestEquipment(key, exercise.id);
    setItems((prev) => [
      ...prev,
      {
        key,
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        blocks: [emptyBlock()],
      },
    ]);
    // Clear the search after the combobox sets it to the picked name
    setTimeout(() => setSearch(""), 0);
  };

  const handleChangeEquipment = (
    itemKey: string,
    equipmentId: string | null,
  ) => {
    setItems((prev) =>
      prev.map((item) =>
        item.key === itemKey ? { ...item, equipmentId } : item,
      ),
    );
  };

  const updateBlocks = (
    itemKey: string,
    update: (blocks: DraftBlock[]) => DraftBlock[],
  ) => {
    setItems((prev) =>
      prev.map((item) =>
        item.key === itemKey ? { ...item, blocks: update(item.blocks) } : item,
      ),
    );
  };

  const handleChangeBlock = (
    itemKey: string,
    blockKey: string,
    patch: Partial<DraftBlock>,
  ) =>
    updateBlocks(itemKey, (blocks) =>
      blocks.map((block) => {
        if (block.key !== blockKey) return block;
        const next = { ...block, ...patch };
        return next.kind === "ramp" && next.steps.length === 0
          ? { ...next, steps: DEFAULT_RAMP }
          : next;
      }),
    );

  const handleAddBlock = (itemKey: string) =>
    updateBlocks(itemKey, (blocks) => [...blocks, emptyBlock()]);

  const handleRemoveBlock = (itemKey: string, blockKey: string) =>
    updateBlocks(itemKey, (blocks) =>
      blocks.filter((block) => block.key !== blockKey),
    );

  const handleRemove = (key: string) => {
    const index = items.findIndex((item) => item.key === key);
    const removed = items[index];
    if (!removed) return;
    setItems((prev) => prev.filter((item) => item.key !== key));
    notifyUndo(
      t("routines.editor.removed", { name: removed.exerciseName }),
      t("common.undo"),
      () => setItems((prev) => prev.toSpliced(index, 0, removed)),
    );
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setItems((prev) => {
      const oldIndex = prev.findIndex((i) => i.key === active.id);
      const newIndex = prev.findIndex((i) => i.key === over.id);
      if (oldIndex === -1 || newIndex === -1) return prev;
      return arrayMove(prev, oldIndex, newIndex);
    });
  };

  const handleCreateExercise = async (exerciseName: string) => {
    try {
      const created = await createExercise(exerciseName);
      addItem(created);
      setIsDialogOpen(false);
    } catch (e) {
      console.error("Error creating exercise:", e);
    }
  };

  const duplicateName = routines.some(
    (r) => r.id !== routineId && r.name === name.trim(),
  );
  const canSave =
    name.trim().length > 0 && items.length > 0 && !duplicateName && !saving;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    const payload = {
      name: name.trim(),
      items: items.map((item, index) => ({
        exerciseId: item.exerciseId,
        equipmentId: item.equipmentId,
        position: index,
        blocks: item.blocks.map(toBlock),
      })),
    };

    try {
      if (routineId) {
        await api.patch(routes.api.routines.update(routineId), payload);
      } else {
        await api.post(routes.api.routines.create(), payload);
      }
      clearRoutineDraft(userId, draftId);
      await refetchAll(queryClient, routinesQuery, programsQuery);
      router.push(routes.routines());
    } catch {
      setSaving(false);
      notifyError(t("routines.editor.saveError"));
    }
  };

  if (loadingRoutine) {
    return (
      <PageShell>
        <AppHeader leftAction={<BackAction href={routes.routines()} />} />
        <div className="flex-1 flex items-center justify-center">
          <Spinner className="size-10 text-primary" />
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      {saving && <LoadingOverlay label={t("common.saving")} />}

      <AppHeader
        leftAction={<BackAction href={routes.routines()} />}
        title={t(isEdit ? "routines.edit" : "routines.new")}
        rightAction={
          routineId ? (
            <Link
              href={routes.routinePublish(routineId)}
              className="text-muted-foreground hover:text-primary transition-colors"
              title={t("routines.publish")}
              aria-label={t("routines.publish")}
            >
              <Globe className="w-5 h-5" />
            </Link>
          ) : undefined
        }
      />

      <main className="flex-1 px-6 py-8 relative z-10 animate-fade-in-up">
        <div className="max-w-md mx-auto space-y-6">
          {restored && unsaved && original && (
            <div
              className={cn(
                surfaceClass,
                "flex items-center justify-between gap-3 py-1 pl-4 pr-1",
              )}
            >
              <p className="flex items-center gap-2 text-sm font-bold">
                <PencilLine className="size-4 shrink-0 text-warning" />
                {t("routines.unsaved")}
              </p>
              <Button
                variant="danger"
                size="md"
                type="button"
                onClick={discard}
                className="bg-transparent text-sm text-destructive"
              >
                {t("routines.editor.discard")}
              </Button>
            </div>
          )}

          <div className="space-y-2">
            <label
              htmlFor="routine-name"
              className="kicker text-muted-foreground text-3xs"
            >
              {t("routines.editor.name")}
            </label>
            <input
              id="routine-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={NAME_MAX}
              placeholder={t("routines.editor.namePlaceholder")}
              className={heading({
                size: "md",
                className:
                  "w-full bg-transparent border-b-2 border-input focus:border-primary text-foreground px-0 py-2 outline-none transition-colors placeholder:text-muted-foreground/40",
              })}
              autoComplete="off"
            />
            {duplicateName && (
              <p className="text-sm text-destructive">
                {t("routines.editor.duplicate")}
              </p>
            )}
          </div>

          <ExerciseCombobox
            exercises={filteredExercises}
            loadingExercises={loadingExercises}
            selectedExercise={null}
            search={search}
            onSearchChange={setSearch}
            onSelect={addItem}
            onClearSelection={() => setSearch("")}
            onCreateClick={() => setIsDialogOpen(true)}
          />

          <div className="space-y-1">
            <p className="kicker text-muted-foreground text-3xs">
              {t("routines.editor.exercises", { count: items.length })}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("routines.editor.weightHint")}
            </p>
          </div>

          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-10 px-6 border-2 border-dashed border-border rounded-2xl text-muted-foreground">
              <Plus className="w-8 h-8 mb-2 opacity-50" />
              <p className="font-medium">{t("routines.editor.empty")}</p>
              <p className="text-sm opacity-70">
                {t("routines.editor.emptyHint")}
              </p>
            </div>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              modifiers={[restrictToVerticalAxis, restrictToParentElement]}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={items.map((i) => i.key)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-3">
                  {items.map((item, index) => (
                    <SortableExerciseItem
                      key={item.key}
                      index={index}
                      item={item}
                      onChangeEquipment={handleChangeEquipment}
                      onChangeBlock={handleChangeBlock}
                      onAddBlock={handleAddBlock}
                      onRemoveBlock={handleRemoveBlock}
                      onRemove={handleRemove}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}

          <Button
            type="button"
            onClick={handleSave}
            disabled={!canSave}
            className="hover:shadow-xl hover:shadow-primary/30"
          >
            {t(isEdit ? "common.saveChanges" : "routines.create")}
          </Button>
        </div>
      </main>

      <CreateExerciseModal
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        initialName={search}
        loading={creatingExercise}
        onCreate={handleCreateExercise}
      />
    </PageShell>
  );
}
