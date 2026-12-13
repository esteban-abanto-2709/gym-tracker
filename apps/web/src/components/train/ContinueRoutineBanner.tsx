"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowRight } from "lucide-react";
import { routes } from "@/lib/routes";
import { useAuth } from "@/lib/auth-context";
import { readDaySession } from "@/lib/daySession";
import { heading } from "@/components/base/heading";

export function ContinueRoutineBanner() {
  const t = useTranslations("home");
  const { user } = useAuth();
  const session = user && readDaySession(user.id);

  if (!session) return null;

  return (
    <Link
      href={routes.workout(session.routineId)}
      prefetch
      className="flex items-center justify-between gap-3 p-4 rounded-2xl border-2 border-primary bg-card shadow-lg shadow-primary/10 active:scale-[0.98] transition-all animate-fade-in"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="shrink-0 w-3 h-3 rounded-full bg-primary animate-pulse-red" />
        <div className="min-w-0">
          <p className="kicker text-primary text-4xs truncate">
            {t("inProgress", { routine: session.routineName })}
          </p>
          <p
            className={heading({
              className: "text-foreground text-xl leading-none mt-1.5",
            })}
          >
            {t("resume")}
          </p>
        </div>
      </div>
      <ArrowRight className="shrink-0 w-6 h-6 text-primary" strokeWidth={2.5} />
    </Link>
  );
}
