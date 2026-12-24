import { Fragment } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Pencil, RotateCcw, Trash2 } from "lucide-react";
import { OptionsMenu, OptionsMenuItem } from "@/components/base/menu";
import { useEquipmentName } from "@/hooks/useEquipment";
import { setMetrics } from "@/lib/setDisplay";
import type { Workout } from "@/lib/types";

interface HistoryRowProps {
  set: Workout;
  timeZone: string;
  onRepeat: (set: Workout) => void;
  onEdit: (set: Workout) => void;
  onDelete: (set: Workout) => void;
}

export function HistoryRow({
  set,
  timeZone,
  onRepeat,
  onEdit,
  onDelete,
}: HistoryRowProps) {
  const t = useTranslations("history");
  const locale = useLocale();
  const equipmentName = useEquipmentName();
  return (
    <li>
      <OptionsMenu
        className="flex min-h-13 w-full items-center gap-3 bg-card px-3 py-1.5 text-left transition-colors hover:bg-muted data-[state=open]:bg-muted"
        trigger={
          <>
            <span className="shrink-0 font-mono text-xs text-muted-foreground">
              {new Date(set.createdAt).toLocaleTimeString(locale, {
                hour: "2-digit",
                minute: "2-digit",
                hourCycle: "h23",
                timeZone,
              })}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold leading-tight">
                {set.exercise.name}
              </span>
              {set.equipment && (
                <span className="block text-xs text-muted-foreground">
                  {equipmentName(set.equipment.id, set.equipment.name)}
                </span>
              )}
            </span>
            <span className="shrink-0 whitespace-nowrap font-bold tabular-nums">
              {setMetrics(set).map((metric, i) => (
                <Fragment key={metric.unit}>
                  {i > 0 && (
                    <span className="text-xs text-muted-foreground"> × </span>
                  )}
                  {metric.value}
                  {i === 0 && (
                    <span className="text-xs font-normal text-muted-foreground">
                      {" "}
                      {metric.unit}
                    </span>
                  )}
                </Fragment>
              ))}
            </span>
          </>
        }
      >
        <OptionsMenuItem icon={RotateCcw} onSelect={() => onRepeat(set)}>
          {t("repeatSet")}
        </OptionsMenuItem>
        <OptionsMenuItem icon={Pencil} onSelect={() => onEdit(set)}>
          {t("editSet")}
        </OptionsMenuItem>
        <OptionsMenuItem
          icon={Trash2}
          destructive
          onSelect={() => onDelete(set)}
        >
          {t("deleteSet")}
        </OptionsMenuItem>
      </OptionsMenu>
    </li>
  );
}
