"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, SkipForward, Trash2, Undo2 } from "lucide-react";
import { DurationField } from "@/components/DurationPicker";
import { blurField, useSwipe } from "@/hooks/useSwipe";
import { isComplete, type SessionSet, type SetValues } from "@/lib/daySession";
import {
  previousValues,
  readCount,
  readWeight,
  showWeight,
} from "@/lib/setRow";
import type { Unit } from "@/lib/units";
import { cn } from "@/lib/utils";

const TAG = { RAMP: "ramp", WARMUP: "warmup", WORKING: "working" } as const;

const fieldClass =
  "h-11 scroll-mt-32 appearance-none rounded-xl bg-muted text-center font-mono text-xl font-bold text-foreground outline-none transition-colors focus:ring-2 focus:ring-ring [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

interface NumberFieldProps {
  value: string;
  label: string;
  decimal?: boolean;
  invalid: boolean;
  className: string;
  onChange: (value: string) => void;
  onLeave: () => void;
}

function NumberField({
  value,
  label,
  decimal = false,
  invalid,
  className,
  onChange,
  onLeave,
}: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="number"
      step={decimal ? "0.5" : "1"}
      inputMode={decimal ? "decimal" : "numeric"}
      aria-label={label}
      aria-invalid={invalid}
      autoComplete="off"
      data-1p-ignore
      value={draft ?? value}
      onFocus={(event) => event.target.select()}
      onChange={(event) => {
        setDraft(event.target.value);
        onChange(event.target.value);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") blurField();
      }}
      onBlur={() => {
        setDraft(null);
        onLeave();
      }}
      className={cn(fieldClass, className)}
    />
  );
}

interface SetRowProps {
  set: SessionSet;
  position: number;
  exercise: string;
  unit: Unit;
  current: boolean;
  doneWith?: string;
  onAdvance: () => void;
  onRetreat: () => void;
  onEdit: (values: Partial<SetValues>) => void;
  onEditEnd: () => void;
  onToggleUnit: () => void;
}

export function SetRow({
  set,
  position,
  exercise,
  unit,
  current,
  doneWith,
  onAdvance,
  onRetreat,
  onEdit,
  onEditEnd,
  onToggleUnit,
}: SetRowProps) {
  const t = useTranslations("workout.set");
  const tTrain = useTranslations("train");
  const tUnit = useTranslations("weightUnit");
  const values = useRef<HTMLDivElement>(null);
  const tagButton = useRef<HTMLButtonElement>(null);
  const [flagged, setFlagged] = useState(false);
  const { status, measure } = set;
  const done = status === "done";
  const skipped = status === "skipped";

  const flagInvalid = () => {
    const field =
      measure === "weight_reps" && set.weight != null ? "reps" : undefined;
    setFlagged(true);
    values.current
      ?.querySelector<HTMLElement>(
        field ? `[data-field=${field}] input` : "input, button",
      )
      ?.focus();
  };

  const advance = () => {
    if (status === "pending" && !isComplete(set)) {
      flagInvalid();
      return null;
    }
    return onAdvance;
  };

  const { direction, handlers } = useSwipe({
    canSwipe: (way) => (way === "forward" ? !done : !skipped),
    onSwipe: (way) => (way === "forward" ? advance() : onRetreat),
  });

  const tap = () => {
    blurField();
    if (done) onRetreat();
    else advance()?.();
  };

  const tag = t(`tag.${TAG[set.setType]}`, { position });
  const name = `${exercise}, ${tTrain("setNumber", { number: tag })}`;
  const before = previousValues(set, unit);
  const bad = {
    weight: flagged && set.weight == null,
    reps: flagged && set.reps == null,
    time: flagged && !set.durationSec,
  };

  const forward = skipped
    ? { icon: Undo2, label: t("restore"), tone: "bg-muted text-foreground" }
    : {
        icon: Check,
        label: t("done"),
        tone: "bg-success text-foreground dark:text-success-foreground",
      };
  const removing = {
    icon: Trash2,
    label: t("remove"),
    tone: "bg-primary text-primary-foreground",
  };
  const skipping = {
    icon: SkipForward,
    label: tTrain("map.skip"),
    tone: "bg-muted text-foreground",
  };
  const setAside = set.extra ? removing : skipping;
  const back = done
    ? { icon: Undo2, label: t("undo"), tone: "bg-muted text-foreground" }
    : setAside;
  const action = direction === "forward" ? forward : back;

  const inputTone = cn(
    done && "bg-transparent",
    skipped && "bg-transparent text-muted-foreground line-through",
  );
  const invalidTone = "ring-2 ring-primary";

  const repsField = (
    <span data-field="reps">
      <NumberField
        value={String(set.reps ?? "")}
        label={`${tTrain("set.reps")}, ${name}`}
        invalid={bad.reps}
        className={cn("w-12", inputTone, bad.reps && invalidTone)}
        onChange={(value) => onEdit({ reps: readCount(value) })}
        onLeave={onEditEnd}
      />
    </span>
  );

  return (
    <li data-status={status} className="relative overflow-hidden">
      {direction && (
        <div
          aria-hidden="true"
          className={cn(
            "absolute inset-0 flex items-center gap-2 px-5 font-bold",
            direction === "back" && "flex-row-reverse",
            action.tone,
          )}
        >
          <action.icon className="size-5" strokeWidth={2.75} />
          {action.label}
        </div>
      )}
      <div
        {...handlers}
        className={cn(
          "relative flex min-h-15 touch-pan-y select-none items-center gap-1 bg-card pl-1 pr-3",
          done && "bg-linear-to-r from-success/15 to-success/15",
          skipped && "bg-muted",
          current && "shadow-[inset_4px_0_0_var(--color-primary)]",
        )}
      >
        <button
          ref={tagButton}
          type="button"
          onClick={tap}
          aria-pressed={done}
          aria-label={t(skipped ? "restoreSet" : "mark", { name })}
          className={cn(
            "grid h-15 w-11 shrink-0 scroll-mt-32 place-items-center font-display text-lg font-bold text-muted-foreground",
            current && "text-primary",
            done && "text-success",
            skipped && "line-through",
          )}
        >
          {done ? <Check className="size-6" strokeWidth={3.5} /> : tag}
        </button>

        <div
          ref={values}
          className="flex shrink-0 items-center gap-1 text-sm text-muted-foreground"
        >
          {measure === "weight_reps" && (
            <>
              <span data-field="weight">
                <NumberField
                  decimal
                  value={showWeight(set.weight, unit)}
                  label={`${tTrain("set.weight", { unit })}, ${name}`}
                  invalid={bad.weight}
                  className={cn("w-17", inputTone, bad.weight && invalidTone)}
                  onChange={(value) =>
                    onEdit({ weight: readWeight(value, unit) })
                  }
                  onLeave={onEditEnd}
                />
              </span>
              <button
                type="button"
                onClick={() => {
                  blurField();
                  onToggleUnit();
                }}
                aria-label={`${unit}${tUnit("current", { unit })}, ${name}`}
                className="h-11 w-11 scroll-mt-32 rounded-xl font-mono font-bold"
              >
                {unit}
              </button>
              <span aria-hidden="true" className="-ml-1 mr-1">
                ×
              </span>
              {repsField}
            </>
          )}
          {measure === "reps" && (
            <>
              {repsField}
              <span aria-hidden="true">reps</span>
            </>
          )}
          {measure === "time" && (
            <span
              data-field="time"
              className={cn(
                "rounded-xl text-xl font-bold text-foreground",
                skipped && "text-muted-foreground line-through",
                bad.time && invalidTone,
              )}
            >
              <DurationField
                size="sm"
                value={String(set.durationSec ?? "")}
                label={`${tTrain("set.time")}, ${name}`}
                onChange={(value) => {
                  onEdit({ durationSec: readCount(value) });
                  onEditEnd();
                }}
              />
            </span>
          )}
        </div>

        {(skipped || doneWith || before) && (
          <p className="ml-auto min-w-0 text-right text-xs leading-tight text-muted-foreground">
            {skipped
              ? t("skipped")
              : (doneWith ??
                t("was", { value: (before ?? "").replaceAll(" ", "\u00a0") }))}
          </p>
        )}

        {status === "pending" && (
          <button
            type="button"
            onClick={() => {
              tagButton.current?.focus();
              onRetreat();
            }}
            aria-label={`${setAside.label}, ${name}`}
            className="sr-only focus:not-sr-only focus:absolute focus:right-2 focus:top-2 focus:flex focus:h-11 focus:items-center focus:gap-2 focus:rounded-xl focus:bg-muted focus:px-3 focus:font-bold focus:text-foreground"
          >
            <setAside.icon className="size-5" />
            {setAside.label}
          </button>
        )}
      </div>
    </li>
  );
}
