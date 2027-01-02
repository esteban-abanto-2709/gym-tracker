import * as React from "react";
import { EllipsisVertical, type LucideIcon } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function OptionsMenu({
  label,
  trigger = <EllipsisVertical className="size-6" strokeWidth={2.5} />,
  align = "end",
  className = "grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground transition-colors hover:text-foreground data-[state=open]:text-foreground",
  children,
}: {
  align?: "start" | "end";
  className?: string;
  children: React.ReactNode;
} & (
  | { label: string; trigger?: never }
  | { label?: never; trigger: React.ReactNode }
)) {
  const [open, setOpen] = React.useState(false);
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        aria-label={label}
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => setOpen(true)}
        className={className}
      >
        {trigger}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        sideOffset={0}
        collisionPadding={16}
        className="max-w-[calc(100vw-2rem)] rounded-2xl border-2 border-input bg-card p-1.5 text-foreground shadow-xl"
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function OptionsMenuItem({
  icon: Icon,
  onSelect,
  destructive = false,
  children,
}: {
  icon: LucideIcon;
  onSelect: () => void;
  destructive?: boolean;
  children: React.ReactNode;
}) {
  return (
    <DropdownMenuItem
      onSelect={onSelect}
      variant={destructive ? "destructive" : "default"}
      className="min-h-12 gap-3 rounded-xl pl-3 pr-5 text-base font-bold dark:data-[variant=destructive]:focus:bg-destructive/10"
    >
      <Icon className="size-5" strokeWidth={2.5} />
      {children}
    </DropdownMenuItem>
  );
}
