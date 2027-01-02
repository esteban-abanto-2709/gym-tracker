import { useTranslations } from "next-intl";
import { lastDays, type DateRange } from "@/lib/dateRange";
import { todayLocal } from "@/lib/measurements";
import { cn } from "@/lib/utils";

const dateInput =
  "mt-1.5 block w-full min-w-0 appearance-none px-3 py-2.5 bg-muted border-2 border-transparent rounded-xl font-bold text-sm text-foreground text-left focus:outline-none focus:border-primary transition-all [&::-webkit-date-and-time-value]:text-left";

export function DateRangePicker({
  range: { from, to },
  firstDay,
  onChange,
  className,
}: {
  range: DateRange;
  firstDay: string | null;
  onChange: (range: DateRange) => void;
  className?: string;
}) {
  const t = useTranslations("dateRange");
  const today = todayLocal();
  const presets = [
    ...[7, 30, 90].map((count) => ({
      label: t("days", { count }),
      range: lastDays(count, today),
    })),
    { label: t("all"), range: firstDay ? { from: firstDay, to: today } : null },
  ];
  return (
    <div className={className}>
      <div className="grid grid-cols-4 gap-2">
        {presets.map((preset) => {
          const active = from === preset.range?.from && to === preset.range.to;
          return (
            <button
              key={preset.label}
              type="button"
              onClick={() => preset.range && onChange(preset.range)}
              disabled={!preset.range}
              aria-pressed={active}
              className={cn(
                "py-2 rounded-xl kicker text-4xs border-2 transition-all active:scale-95",
                active
                  ? "bg-primary border-primary text-primary-foreground shadow-lg shadow-primary/25"
                  : "bg-card border-input text-muted-foreground",
              )}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="min-w-0 block">
          <span className="kicker text-4xs text-muted-foreground">
            {t("from")}
          </span>
          <input
            type="date"
            value={from}
            max={to}
            onChange={(e) =>
              e.target.value && onChange({ from: e.target.value, to })
            }
            className={dateInput}
          />
        </label>
        <label className="min-w-0 block">
          <span className="kicker text-4xs text-muted-foreground">
            {t("to")}
          </span>
          <input
            type="date"
            value={to}
            min={from}
            max={today}
            onChange={(e) =>
              e.target.value && onChange({ from, to: e.target.value })
            }
            className={dateInput}
          />
        </label>
      </div>
    </div>
  );
}
