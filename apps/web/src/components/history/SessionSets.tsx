import { HistoryRow } from "@/components/history/HistoryRow";
import { surfaceClass } from "@/components/base/surface";
import type { Workout } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface SetActions {
  onRepeat: (set: Workout) => void;
  onEdit: (set: Workout) => void;
  onDelete: (set: Workout) => void;
  onFilter: (exerciseId: string) => void;
}

interface SessionSetsProps extends SetActions {
  title: string;
  sets: Workout[];
  timeZone: string;
  empty?: string;
  filtered?: boolean;
}

export function SessionSets({ title, sets, empty, ...row }: SessionSetsProps) {
  return (
    <section className="animate-fade-in-up">
      <h2 className="kicker text-3xs text-muted-foreground mb-4 px-1">
        {title}
      </h2>
      {sets.length === 0 ? (
        <p className="text-sm text-muted-foreground opacity-70">{empty}</p>
      ) : (
        <ul
          className={cn(surfaceClass, "divide-y divide-input overflow-hidden")}
        >
          {sets.map((set) => (
            <HistoryRow key={set.id} set={set} {...row} />
          ))}
        </ul>
      )}
    </section>
  );
}
