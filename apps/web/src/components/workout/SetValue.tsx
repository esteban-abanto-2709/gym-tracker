import { useTranslations } from "next-intl";
import type { SetValues } from "@/lib/daySession";
import { formatClock, setMeasure } from "@/lib/setDisplay";
import { showWeight } from "@/lib/setRow";
import type { SetType } from "@/lib/types";
import type { Unit } from "@/lib/units";

const small = "text-xs text-muted-foreground";

function Value({ set, unit }: { set: SetValues; unit: Unit }) {
  const measure = setMeasure(set);
  if (measure === "time") return formatClock(set.durationSec ?? 0);
  if (measure === "reps")
    return (
      <>
        {set.reps} <span className={small}>reps</span>
      </>
    );
  return (
    <>
      {showWeight(set.weight, unit)} <span className={small}>{unit} ×</span>{" "}
      {set.reps}
    </>
  );
}

export function SetValue({
  set,
  unit,
}: {
  set: SetValues & { setType: SetType; position: number };
  unit: Unit;
}) {
  const t = useTranslations("workout.set.tag");
  return (
    <>
      {set.setType !== "WORKING" && (
        <span className={small}>
          {t(set.setType === "RAMP" ? "ramp" : "warmup", {
            position: set.position,
          })}{" "}
        </span>
      )}
      <Value set={set} unit={unit} />
    </>
  );
}
