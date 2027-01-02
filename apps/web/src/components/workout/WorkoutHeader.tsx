"use client";

import { useTranslations } from "next-intl";
import { Timer } from "lucide-react";
import { heading } from "@/components/base/heading";
import { BackAction } from "@/components/layout/AppHeader";
import { useRestSeconds } from "@/hooks/useRestSeconds";
import { routes } from "@/lib/routes";
import { formatClock } from "@/lib/setDisplay";

interface WorkoutHeaderProps {
  name: string;
  restingSince: string | undefined;
  done: number;
  total: number;
}

function Rest({ since }: { since: string | undefined }) {
  const t = useTranslations("train");
  const seconds = useRestSeconds(since);
  if (seconds == null) return null;
  return (
    <p className="flex items-center gap-1.5 font-display text-xl font-bold leading-none tabular-nums text-foreground">
      <Timer className="size-5 text-primary" strokeWidth={2.5} />
      <span className="sr-only">{t("restTime")}</span>
      {formatClock(seconds)}
    </p>
  );
}

export function WorkoutHeader({
  name,
  restingSince,
  done,
  total,
}: WorkoutHeaderProps) {
  const t = useTranslations("train.map");
  const progress = t("progress", { done, target: total });
  return (
    <header className="sticky top-0 z-20 shrink-0 border-b-2 border-border bg-background pt-[calc(1rem+env(safe-area-inset-top))]">
      <div className="mx-auto flex max-w-md items-center gap-3 px-4">
        <span className="-ml-2.5 grid size-11 shrink-0 place-items-center [&>a]:grid [&>a]:size-11 [&>a]:place-items-center">
          <BackAction href={routes.home()} />
        </span>
        <h1
          className={heading({
            size: "sm",
            className: "min-w-0 flex-1 truncate py-3 leading-tight",
          })}
        >
          {name}
        </h1>
        <Rest since={restingSince} />
        <p className="font-bold tabular-nums text-muted-foreground">
          <span aria-hidden="true">{`${done}/${total}`}</span>
          <span className="sr-only">{progress}</span>
        </p>
      </div>
      <div
        aria-hidden="true"
        className="absolute inset-x-0 -bottom-0.5 h-1 origin-left bg-primary transition-transform duration-300 motion-reduce:transition-none"
        style={{ transform: `scaleX(${total > 0 ? done / total : 0})` }}
      />
    </header>
  );
}
