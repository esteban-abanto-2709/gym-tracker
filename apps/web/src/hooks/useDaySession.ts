import { useRef, useState } from "react";
import {
  addExercise,
  addSet,
  advanceSet,
  changeEquipment,
  editSet,
  hasStatus,
  rememberSwipeLearned,
  removeExercise,
  replaceExercise,
  restoreOriginal,
  restoreSkipped,
  retreatSet,
  saveDaySession,
  skipPending,
  swipeLearned,
  weightFollowers,
  type DaySession,
  type SessionExercise,
  type SetValues,
} from "@/lib/daySession";
import { flushPendingSets } from "@/lib/pendingSets";

interface Edit {
  clientId: string;
  before: SetValues;
  followers: string[];
  rejected: boolean;
}

export function useDaySession(initial: DaySession) {
  const [session, setSession] = useState(initial);
  const [learned, setLearned] = useState(swipeLearned);
  const latest = useRef(initial);
  const editing = useRef<Edit | null>(null);

  const update = (change: (session: DaySession) => DaySession): boolean => {
    const next = change(latest.current);
    if (next === latest.current) return false;
    saveDaySession(next, latest.current);
    latest.current = next;
    setSession(next);
    return true;
  };

  const step = (change: (session: DaySession) => DaySession) => {
    if (update(change)) void flushPendingSets();
  };

  const advance = (clientId: string) => {
    step((current) => advanceSet(current, clientId));
    const marked = latest.current.exercises.some((exercise) =>
      hasStatus(exercise, "done"),
    );
    if (learned || !marked) return;
    rememberSwipeLearned();
    setLearned(true);
  };

  const beginEdit = (clientId: string): Edit | null => {
    if (editing.current?.clientId === clientId) return editing.current;
    const before = latest.current.exercises
      .flatMap((exercise) => exercise.sets)
      .find((set) => set.clientId === clientId);
    if (!before) return null;
    const { weight, reps, durationSec } = before;
    return {
      clientId,
      before: { weight, reps, durationSec },
      followers: weightFollowers(latest.current, clientId),
      rejected: false,
    };
  };

  const edit = (clientId: string, values: Partial<SetValues>) => {
    const current = beginEdit(clientId);
    if (!current) return;
    const accepted = update((day) =>
      editSet(day, clientId, values, current.followers),
    );
    editing.current = { ...current, rejected: !accepted };
  };

  const endEdit = (clientId: string) => {
    const current = editing.current;
    editing.current = null;
    if (current?.clientId !== clientId) return;
    if (current.rejected)
      update((day) =>
        editSet(day, clientId, current.before, current.followers),
      );
    void flushPendingSets();
  };

  return {
    session,
    learned,
    advance,
    retreat: (clientId: string) =>
      step((current) => retreatSet(current, clientId)),
    edit,
    endEdit,
    add: (index: number) => step((current) => addSet(current, index)),
    skip: (index: number) => step((current) => skipPending(current, index)),
    changeEquipment: (index: number, equipmentId: string | null) =>
      step((current) => changeEquipment(current, index, equipmentId)),
    replace: (index: number, substitute: SessionExercise) =>
      step((current) => replaceExercise(current, index, substitute)),
    restoreOriginal: (index: number) =>
      step((current) => restoreOriginal(current, index)),
    addExercise: (exercise: SessionExercise) =>
      step((current) => addExercise(current, exercise)),
    removeExercise: (index: number) =>
      step((current) => removeExercise(current, index)),
    restore: (index: number) =>
      step((current) => restoreSkipped(current, index)),
  };
}
