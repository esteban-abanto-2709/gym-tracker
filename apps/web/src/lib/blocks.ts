import type { RoutineBlock, SetType } from "@/lib/types";
import { formatDuration, type SetMeasure } from "@/lib/setDisplay";

export function blockSetCount(block: RoutineBlock): number {
  return block.kind === "ramp" ? block.steps.length : (block.sets ?? 0);
}

export function plannedSetCount(blocks: RoutineBlock[]): number {
  return blocks.reduce((sum, block) => sum + blockSetCount(block), 0);
}

function locateSet(
  blocks: RoutineBlock[],
  setIndex: number,
): { block: RoutineBlock | null; indexInBlock: number } {
  let remaining = setIndex;
  for (const block of blocks) {
    const sets = blockSetCount(block);
    if (remaining < sets) return { block, indexInBlock: remaining };
    remaining -= sets;
  }
  // Past the plan (extra sets): stay on the last block, last position.
  const last = blocks[blocks.length - 1] ?? null;
  return {
    block: last,
    indexInBlock: last ? Math.max(0, blockSetCount(last) - 1) : 0,
  };
}

export function formatRepRange(
  reps: number | null,
  repsMax: number | null | undefined,
): string {
  if (reps == null) return "—";
  return repsMax != null && repsMax !== reps ? `${reps}–${repsMax}` : `${reps}`;
}

function formatSeconds(totalSec: number): string {
  const d = formatDuration(totalSec);
  return `${d.value} ${d.unit}`;
}

export interface BlockLabels {
  ramp: string;
  warmup: string;
}

function formatBlock(block: RoutineBlock, labels: BlockLabels): string | null {
  if (block.kind === "ramp") {
    return `${labels.ramp} ${block.steps.map((step) => step.reps ?? "—").join("/")}`;
  }
  if (block.sets == null) return null;
  const reps =
    "reps" in block
      ? formatRepRange(block.reps, "repsMax" in block ? block.repsMax : null)
      : "—";
  switch (block.kind) {
    case "time":
      return `${block.sets} × ${
        block.durationSec != null ? formatSeconds(block.durationSec) : "—"
      }`;
    case "warmup":
      return `${labels.warmup} ${block.sets} × ${reps}`;
    case "weight_reps":
    case "reps":
      return `${block.sets} × ${reps}`;
  }
}

export function formatBlocks(
  blocks: RoutineBlock[],
  labels: BlockLabels,
): string | null {
  const parts = blocks
    .map((block) => formatBlock(block, labels))
    .filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(" + ") : null;
}

export function streakTarget(blocks: RoutineBlock[]) {
  const block = blocks.find((own) => own.kind === "weight_reps");
  if (block?.kind !== "weight_reps" || block.reps == null) return null;
  return { sets: block.sets ?? 1, reps: block.reps, repsMax: block.repsMax };
}

export interface SetPlan {
  measure: SetMeasure;
  setType: SetType;
  targetReps: number | null;
  targetRepsMax: number | null;
  targetDurationSec: number | null;
  step: number | null;
  pct: number | null;
}

export function setPlan(blocks: RoutineBlock[], setIndex: number): SetPlan {
  const plan: SetPlan = {
    measure: "weight_reps",
    setType: "WORKING",
    targetReps: null,
    targetRepsMax: null,
    targetDurationSec: null,
    step: null,
    pct: null,
  };
  const { block, indexInBlock } = locateSet(blocks, setIndex);
  if (!block) return plan;
  switch (block.kind) {
    case "weight_reps":
      return {
        ...plan,
        targetReps: block.reps,
        targetRepsMax: block.repsMax ?? null,
      };
    case "reps":
      return {
        ...plan,
        measure: "reps",
        targetReps: block.reps,
        targetRepsMax: block.repsMax ?? null,
      };
    case "time":
      return { ...plan, measure: "time", targetDurationSec: block.durationSec };
    case "warmup":
      return { ...plan, setType: "WARMUP", targetReps: block.reps };
    case "ramp": {
      const step = block.steps[indexInBlock];
      return {
        ...plan,
        setType: "RAMP",
        targetReps: step?.reps ?? null,
        step: indexInBlock + 1,
        pct: step?.pct ?? null,
      };
    }
  }
}

export interface RampStepPlan {
  step: number;
  reps: number | null;
  pct: number | null;
}

export function pendingRampSteps(
  blocks: RoutineBlock[],
  setIndex: number,
): RampStepPlan[] {
  if (setIndex >= plannedSetCount(blocks)) return [];
  const { block, indexInBlock } = locateSet(blocks, setIndex);
  if (block?.kind !== "ramp") return [];
  return block.steps.slice(indexInBlock).map((step, i) => ({
    step: indexInBlock + i + 1,
    reps: step.reps,
    pct: step.pct,
  }));
}

const RAMP_SUGGEST_MARGIN_KG = 2.5;

export function rampSuggestedWeight(
  pct: number | null,
  lastWeight: number | null,
  workingWeight: number | null,
): number | null {
  if (pct == null || lastWeight == null || workingWeight == null) return null;
  const target = Math.round(((workingWeight * pct) / 100) * 2) / 2;
  return target >= lastWeight + RAMP_SUGGEST_MARGIN_KG ? target : null;
}
