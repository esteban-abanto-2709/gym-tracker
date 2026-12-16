import { useState, useCallback, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth-context";
import { exerciseSheetQuery } from "@/lib/queries";
import { routes } from "@/lib/routes";
import type { Exercise } from "@/lib/types";
import { convertWeight, toKg, type Unit } from "@/lib/units";
import { describeSet, setMeasure, type SetMeasure } from "@/lib/setDisplay";
import { recordFreeSet } from "@/lib/daySession";
import { freeSessionId } from "@/lib/freeSession";
import { setInputComplete } from "@/lib/setInput";
import {
  type PendingSet,
  addPendingSets,
  flushPendingSets,
  newClientId,
  setMoment,
} from "@/lib/pendingSets";

const STORAGE_KEY = "gymtrack-last-set";

interface RepeatData {
  exercise?: Exercise | null;
  exerciseId?: string;
  weight: string;
  reps: string;
  durationSec?: string;
  measure?: SetMeasure;
  equipmentId?: string | null;
}

function repeatMeasure(data: RepeatData): SetMeasure {
  if (data.measure) return data.measure;
  if (data.durationSec) return "time";
  return data.weight ? "weight_reps" : "reps";
}

function readRepeatData(): RepeatData | null {
  const savedData = sessionStorage.getItem(STORAGE_KEY);
  if (!savedData) return null;
  try {
    return JSON.parse(savedData) as RepeatData;
  } catch (e) {
    console.error("Error loading last set data:", e);
    return null;
  }
}

export function useWorkoutForm(
  exercises: Exercise[],
  loadingExercises: boolean,
) {
  const router = useRouter();
  const { user } = useAuth();

  useEffect(() => {
    router.prefetch(routes.success());
  }, [router]);
  const searchParams = useSearchParams();

  const t = useTranslations("log");
  const [weight, setWeight] = useState("");
  const [unit, setUnit] = useState<Unit>("kg");
  const [reps, setReps] = useState("");
  const [seconds, setSeconds] = useState("");
  const [selectedExercise, setSelectedExerciseState] =
    useState<Exercise | null>(null);
  const [chosenEquipment, setEquipmentId] = useState<string | null>();
  const [chosenMeasure, changeMeasure] = useState<SetMeasure>();
  const [loading, setLoading] = useState(false);
  const [repeatChecked, setRepeatChecked] = useState(false);

  useEffect(() => {
    const sync = () => void flushPendingSets();
    sync();
    window.addEventListener("online", sync);
    return () => window.removeEventListener("online", sync);
  }, []);

  const selectExercise = useCallback(
    (exercise: Exercise | null, repeated?: RepeatData) => {
      if (exercise === selectedExercise) return;
      setSelectedExerciseState(exercise);
      setEquipmentId(repeated?.equipmentId);
      changeMeasure(repeated && repeatMeasure(repeated));
    },
    [selectedExercise],
  );

  const { data: sheet } = useQuery(
    exerciseSheetQuery(selectedExercise?.id ?? "", null),
  );
  const equipmentId =
    chosenEquipment === undefined
      ? (sheet?.equipmentId ?? null)
      : chosenEquipment;
  const lastSet = sheet?.byEquipment[0]?.last.sets.at(-1);
  const measure =
    chosenMeasure ?? (lastSet ? setMeasure(lastSet) : "weight_reps");

  const setSelectedExercise = useCallback(
    (exercise: Exercise | null) => selectExercise(exercise),
    [selectExercise],
  );

  if (!loadingExercises && !repeatChecked) {
    setRepeatChecked(true);
    const data =
      searchParams.get("repeat") === "true" ? readRepeatData() : null;
    if (data) {
      const exerciseId = data.exercise?.id || data.exerciseId;
      const exToRepeat = exercises.find((ex) => ex.id === exerciseId);
      if (exToRepeat) selectExercise(exToRepeat, data);
      setWeight(data.weight || "");
      setReps(data.reps || "");
      setSeconds(data.durationSec || "");
    }
  }

  // Switch unit, converting the current input value to the new unit
  const toggleUnit = useCallback(() => {
    setUnit((prev) => {
      const next: Unit = prev === "kg" ? "lb" : "kg";
      setWeight((current) => {
        if (current === "") return current;
        const value = Number(current);
        if (Number.isNaN(value)) return current;
        return String(convertWeight(value, prev, next));
      });
      return next;
    });
  }, []);

  const incomplete = !setInputComplete(measure, { weight, reps, seconds });

  // Submit workout set
  const handleSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (!selectedExercise) {
        alert(t("pickExercise"));
        return;
      }
      if (incomplete) return;

      setLoading(true);

      // Persist always in kg, regardless of the unit shown in the form
      const weightKg =
        measure === "weight_reps" ? toKg(Number(weight), unit) : null;

      const timed = measure === "time";
      const metrics = {
        weight: weightKg,
        reps: timed ? null : Number(reps),
        durationSec: timed ? Number(seconds) : null,
      };
      const set: PendingSet = {
        clientId: newClientId(),
        label: `${selectedExercise.name} · ${describeSet(metrics)}`,
        body: {
          ...metrics,
          exerciseId: selectedExercise.id,
          routineId: null,
          sessionId: freeSessionId(user?.id),
          ...setMoment(),
          equipmentId: timed ? null : equipmentId,
          setType: "WORKING",
          step: null,
        },
      };
      addPendingSets([set]);
      if (user)
        recordFreeSet(user.id, {
          ...metrics,
          clientId: set.clientId,
          exerciseId: selectedExercise.id,
          name: selectedExercise.name,
          performedAt: set.body.performedAt,
        });
      void flushPendingSets();

      // Save for "Repeat" flow from Success page (always in kg)
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          exerciseId: selectedExercise.id,
          weight: weightKg == null ? "" : String(weightKg),
          reps: timed ? "1" : reps,
          durationSec: timed ? seconds : "",
          measure,
          equipmentId: set.body.equipmentId,
        }),
      );

      router.push(routes.success());
    },
    [
      selectedExercise,
      incomplete,
      measure,
      reps,
      seconds,
      weight,
      unit,
      equipmentId,
      router,
      user,
      t,
    ],
  );

  return {
    weight,
    setWeight,
    unit,
    toggleUnit,
    reps,
    setReps,
    seconds,
    setSeconds,
    selectedExercise,
    setSelectedExercise,
    equipmentId,
    setEquipmentId,
    measure,
    changeMeasure,
    loading,
    incomplete,
    handleSubmit,
  };
}
