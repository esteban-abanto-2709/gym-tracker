import { themeColors } from "@/components/base/theme-colors";
import { Barbell } from "@/components/workout/Barbell";
import { GainList } from "@/components/workout/GainList";
import { GainValue } from "@/components/workout/GainValue";
import { SHOWN } from "@/lib/gainScenes";
import { getLastUnit } from "@/lib/unitMemory";
import type { Improved } from "@/lib/workoutSummary";

const landsAt = (gain: number) => 600 + gain * 450;

export function WeightScene({ improved }: { improved: Improved<"weight">[] }) {
  const old = SHOWN - Math.min(improved.length, SHOWN);
  const plates = Array.from({ length: SHOWN }, (_, i) => i);

  return (
    <div className="w-full space-y-10">
      <div className="flex justify-center">
        <Barbell
          colors={plates.map((i) =>
            i < old ? themeColors.primary : themeColors.gainWeight,
          )}
          delays={plates.map((i) =>
            i < old ? 100 + i * 150 : landsAt(i - old),
          )}
        />
      </div>
      <GainList
        improved={improved}
        rowClassName={() => "animate-slam"}
        rowDelay={landsAt}
      >
        {({ exerciseId, gain }, _, className) => (
          <GainValue
            gain={gain}
            unit={getLastUnit(exerciseId)}
            className={className}
            unitClassName="text-inherit"
          />
        )}
      </GainList>
    </div>
  );
}
