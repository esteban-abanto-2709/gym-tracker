import { themeColors } from "@/components/base/theme-colors";
import { cn } from "@/lib/utils";

const PLATES = [
  { left: 64, right: 161, height: 104 },
  { left: 46, right: 179, height: 82 },
  { left: 28, right: 197, height: 60 },
];

export function Barbell({
  colors,
  delays,
}: {
  colors: string[];
  delays?: number[];
}) {
  return (
    <svg
      viewBox="0 0 240 120"
      className="w-full max-w-72 overflow-visible"
      aria-hidden="true"
    >
      <rect
        x="2"
        y="57"
        width="236"
        height="6"
        rx="3"
        fill={themeColors.mutedForeground}
      />
      {PLATES.map(({ left, right, height }, i) =>
        [left, right].map((x) => (
          <rect
            key={x}
            x={x}
            y={60 - height / 2}
            width="15"
            height={height}
            rx="5"
            fill={colors[i]}
            className={cn(
              delays &&
                (x === left ? "animate-load-left" : "animate-load-right"),
            )}
            style={{ animationDelay: `${delays?.[i] ?? 0}ms` }}
          />
        )),
      )}
    </svg>
  );
}
