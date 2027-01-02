import type { LucideIcon } from "lucide-react";
import type { SwipeDirection } from "@/hooks/useSwipe";
import { cn } from "@/lib/utils";

export function SwipeAction({
  direction,
  icon: Icon,
  label,
  tone,
}: {
  direction: SwipeDirection;
  icon: LucideIcon;
  label: string;
  tone: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "absolute inset-0 flex items-center gap-2 px-5 font-bold",
        direction === "back" && "flex-row-reverse",
        tone,
      )}
    >
      <Icon className="size-5" strokeWidth={2.75} />
      {label}
    </div>
  );
}
