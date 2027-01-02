import { PencilLine } from "lucide-react";

export function UnsavedLabel({ children }: { children: string }) {
  return (
    <span className="mb-1 flex items-center gap-1.5 kicker text-4xs text-foreground">
      <PencilLine className="size-3 shrink-0 text-warning" />
      {children}
    </span>
  );
}
