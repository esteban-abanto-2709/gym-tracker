"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { routes } from "@/lib/routes";
import { Dumbbell, Home, History, TrendingUp, User } from "lucide-react";
import { cn } from "@/lib/utils";

const tabs = [
  { href: routes.home(), label: "today", Icon: Home },
  { href: routes.routines(), label: "routines", Icon: Dumbbell },
  { href: routes.progress(), label: "progress", Icon: TrendingUp },
  { href: routes.history(), label: "history", Icon: History },
  { href: routes.profile(), label: "profile", Icon: User },
] as const;

export function BottomNav() {
  const t = useTranslations("nav");
  const pathname = usePathname();

  return (
    <nav className="anchor-bottom fixed left-0 right-0 bottom-0 z-40 h-[calc(var(--nav-h)+env(safe-area-inset-bottom))] bg-background/80 backdrop-blur-md border-t border-border">
      <div className="max-w-md mx-auto h-full flex items-center px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        {tabs.map(({ href, label, Icon }) => {
          const active =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              prefetch
              className={cn(
                "flex-1 flex flex-col items-center gap-1 transition-colors",
                active ? "text-primary" : "text-muted-foreground",
              )}
            >
              <Icon className="w-5 h-5" strokeWidth={active ? 2.5 : 2} />
              <span className="text-3xs font-semibold tracking-wide">
                {t(label)}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
