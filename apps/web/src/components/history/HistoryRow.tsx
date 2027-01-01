import { Fragment } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ListFilter, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { OptionsMenu, OptionsMenuItem } from "@/components/base/menu";
import { SwipeAction } from "@/components/base/swipe-action";
import { useEquipmentName } from "@/hooks/useEquipment";
import { useSwipe } from "@/hooks/useSwipe";
import { setMetrics } from "@/lib/setDisplay";
import type { Workout } from "@/lib/types";

interface HistoryRowProps {
  set: Workout;
  timeZone: string;
  filtered?: boolean;
  onRepeat: (set: Workout) => void;
  onEdit: (set: Workout) => void;
  onDelete: (set: Workout) => void;
  onFilter: (exerciseId: string) => void;
}

export function HistoryRow({
  set,
  timeZone,
  filtered = false,
  onRepeat,
  onEdit,
  onDelete,
  onFilter,
}: HistoryRowProps) {
  const t = useTranslations("history");
  const locale = useLocale();
  const equipmentName = useEquipmentName();
  const { direction, handlers } = useSwipe({
    canSwipe: () => true,
    onSwipe: (way) => () => (way === "forward" ? onEdit(set) : onDelete(set)),
  });
  const action =
    direction === "forward"
      ? { icon: Pencil, label: t("edit"), tone: "bg-muted text-foreground" }
      : {
          icon: Trash2,
          label: t("delete"),
          tone: "bg-primary text-primary-foreground",
        };
  return (
    <li className="relative overflow-hidden">
      {direction && <SwipeAction direction={direction} {...action} />}
      <div {...handlers} className="relative touch-pan-y select-none bg-card">
        <OptionsMenu
          className="flex min-h-13 w-full items-center gap-3 px-3 py-1.5 text-left transition-colors hover:bg-muted -outline-offset-2 data-[state=open]:bg-muted"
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
                {!filtered && (
                  <span className="block text-sm font-bold leading-tight">
                    {set.exercise.name}
                  </span>
                )}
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
          {!filtered && (
            <OptionsMenuItem
              icon={ListFilter}
              onSelect={() => onFilter(set.exercise.id)}
            >
              {t("onlyExercise")}
            </OptionsMenuItem>
          )}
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
      </div>
    </li>
  );
}
