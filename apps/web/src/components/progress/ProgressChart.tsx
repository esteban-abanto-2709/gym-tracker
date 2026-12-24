import { useLocale } from "next-intl";
import { Line, LineChart, XAxis, YAxis } from "recharts";
import { themeColors } from "@/components/base/theme-colors";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { rangeEdges, type DateRange } from "@/lib/dateRange";
import { formatShortDate } from "@/lib/measurements";
import type { ChartPoint } from "@/lib/progress";
import { cn } from "@/lib/utils";

const localDay = (at: number) => new Date(at).toLocaleDateString("en-CA");

export function ProgressChart({
  label,
  points,
  field,
  range,
  show,
  main = false,
}: {
  label: string;
  points: ChartPoint[];
  field: "value" | "weight" | "reps";
  range: DateRange;
  show: (value: number) => string;
  main?: boolean;
}) {
  const locale = useLocale();
  const dateOf = (at: number) => formatShortDate(localDay(at), locale);
  const edges = rangeEdges(range);
  const tick = { fill: themeColors.mutedForeground };
  const color = main ? themeColors.primary : themeColors.mutedForeground;
  return (
    <ChartContainer
      config={{ [field]: { label } }}
      className={cn("aspect-auto w-full", main ? "h-48" : "h-28")}
    >
      <LineChart
        title={label}
        data={points}
        syncId="exercise-progress"
        margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
      >
        <XAxis
          dataKey="at"
          type="number"
          scale="time"
          domain={edges}
          ticks={[edges[0], (edges[0] + edges[1]) / 2, edges[1] - 1]}
          interval="preserveStartEnd"
          tickFormatter={dateOf}
          tick={tick}
          tickMargin={6}
          tickLine={false}
          axisLine={{ stroke: themeColors.border }}
        />
        <YAxis
          width={36}
          domain={["auto", "auto"]}
          tickCount={3}
          allowDecimals={field !== "reps"}
          tick={tick}
          tickLine={false}
          axisLine={false}
        />
        <ChartTooltip
          isAnimationActive={false}
          cursor={{ stroke: themeColors.border }}
          content={({ active, payload }) => {
            const point = payload?.[0]?.payload as ChartPoint | undefined;
            const value = point?.[field];
            if (!active || !point || value == null) return null;
            return (
              <div className="rounded-xl border-2 border-input bg-card px-3 py-1.5 text-center">
                <p className="font-bold tabular-nums text-foreground">
                  {show(value)}
                </p>
                <p className="text-muted-foreground">{dateOf(point.at)}</p>
              </div>
            );
          }}
        />
        <Line
          dataKey={field}
          stroke={color}
          strokeWidth={2.5}
          dot={{ r: points.length > 40 ? 0 : 3, fill: color, strokeWidth: 0 }}
          activeDot={{ r: 5, fill: color, stroke: themeColors.card }}
          isAnimationActive={false}
        />
      </LineChart>
    </ChartContainer>
  );
}
