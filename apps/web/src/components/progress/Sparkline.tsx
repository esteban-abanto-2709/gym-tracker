import { Line, LineChart, XAxis, YAxis } from "recharts";
import { themeColors } from "@/components/base/theme-colors";
import { rangeEdges, type DateRange } from "@/lib/dateRange";
import { chartPoints } from "@/lib/progress";
import type { ProgressPoint } from "@/lib/types";

export function Sparkline({
  points,
  range,
}: {
  points: ProgressPoint[];
  range: DateRange;
}) {
  return (
    <div aria-hidden="true" className="pointer-events-none shrink-0">
      <LineChart
        width={72}
        height={36}
        data={chartPoints(points)}
        margin={{ top: 4, right: 4, bottom: 4, left: 4 }}
        accessibilityLayer={false}
      >
        <XAxis dataKey="at" type="number" domain={rangeEdges(range)} hide />
        <YAxis domain={["dataMin", "dataMax"]} hide />
        <Line
          dataKey="value"
          stroke={themeColors.primary}
          strokeWidth={2}
          dot={
            points.length === 1
              ? { r: 3, fill: themeColors.primary, strokeWidth: 0 }
              : false
          }
          isAnimationActive={false}
        />
      </LineChart>
    </div>
  );
}
