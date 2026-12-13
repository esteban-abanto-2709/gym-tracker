"use client";

import { useState } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/base/button";
import { BottomSheet, SheetHeader } from "@/components/base/sheet";
import { useEquipment, useEquipmentName } from "@/hooks/useEquipment";
import { equipmentSheet, type SessionExercise } from "@/lib/daySession";
import { setMeasure } from "@/lib/setDisplay";
import { showValues } from "@/lib/setRow";
import type { Unit } from "@/lib/units";

interface ChangeEquipmentSheetProps {
  exercise: SessionExercise;
  unit: Unit;
  onConfirm: (equipmentId: string | null) => void;
  onClose: () => void;
}

export function ChangeEquipmentSheet({
  exercise,
  unit,
  onConfirm,
  onClose,
}: ChangeEquipmentSheetProps) {
  const t = useTranslations("workout.equipment");
  const tEquipment = useTranslations("equipment");
  const locale = useLocale();
  const format = useFormatter();
  const { equipment } = useEquipment();
  const equipmentName = useEquipmentName();
  const [chosen, setChosen] = useState(exercise.equipmentId);

  const options = [
    ...equipment.map(({ id, name }) => ({ id, name: equipmentName(id, name) })),
    { id: null, name: tEquipment("none") },
  ];
  const kept = new Set(
    exercise.sets.flatMap(({ status, equipmentId }) =>
      status === "done" && equipmentId
        ? [equipmentName(equipmentId, "").toLocaleLowerCase(locale)]
        : [],
    ),
  );

  const lastTime = (equipmentId: string | null) => {
    const sets = equipmentSheet({ ...exercise, equipmentId })?.last.sets;
    const set = sets?.find((own) => own.setType === "WORKING") ?? sets?.[0];
    return set
      ? t("lastTime", { value: showValues(set, setMeasure(set), unit) })
      : t("noHistory");
  };

  return (
    <BottomSheet label={t("change")} onClose={onClose}>
      <div className="mx-auto max-w-md">
        <SheetHeader title={t("change")} onClose={onClose} />
        <p className="mt-2 text-sm text-muted-foreground">
          {t("justToday", { name: exercise.name })}
          {kept.size > 0 &&
            ` ${t("doneKeep", {
              equipment: format.list(kept),
            })}`}
        </p>

        <div
          role="radiogroup"
          aria-label={t("change")}
          className="mt-3 divide-y-2 divide-border border-y-2 border-border"
        >
          {options.map(({ id, name }) => (
            <label
              key={id}
              className="flex min-h-14 cursor-pointer items-center gap-3.5 px-1 py-1.5"
            >
              <input
                type="radio"
                name="equipment"
                checked={chosen === id}
                onChange={() => setChosen(id)}
                className="size-5.5 shrink-0 accent-primary"
              />
              <span>
                <span className="block font-bold leading-tight text-foreground">
                  {name}
                </span>
                <span className="block text-sm text-muted-foreground">
                  {lastTime(id)}
                </span>
              </span>
            </label>
          ))}
        </div>

        <Button
          type="button"
          onClick={() => onConfirm(chosen)}
          className="mt-4"
        >
          {t("confirm")}
        </Button>
      </div>
    </BottomSheet>
  );
}
