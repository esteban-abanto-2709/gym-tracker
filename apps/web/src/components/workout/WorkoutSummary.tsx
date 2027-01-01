"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/base/button";
import { PageShell } from "@/components/layout/PageShell";
import { ShortSummary } from "@/components/workout/ShortSummary";
import type { DaySession } from "@/lib/daySession";
import { routes } from "@/lib/routes";
import { trackAction } from "@/lib/usage";
import { cn } from "@/lib/utils";
import { summarizeSession } from "@/lib/workoutSummary";

export function WorkoutSummary({ session }: { session: DaySession }) {
  const tCommon = useTranslations("common");
  const title = useRef<HTMLHeadingElement>(null);
  const [summary] = useState(() => summarizeSession(session));

  useEffect(() => {
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
    trackAction("summary_viewed");
  }, []);

  return (
    <PageShell variant="history" className="overflow-clip pb-0">
      <main className="relative z-10 flex flex-1 flex-col px-4 pb-4 pt-[calc(1.25rem+env(safe-area-inset-top))]">
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
          <h1
            ref={title}
            tabIndex={-1}
            className="text-balance text-center text-sm text-muted-foreground outline-none"
          >
            {session.routineName}
          </h1>
          <div className="flex flex-1 items-center">
            <ShortSummary summary={summary} />
          </div>
        </div>
      </main>
      <footer className="sticky bottom-0 z-20 border-t-2 border-border bg-background px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3">
        <Link
          href={routes.home()}
          replace
          prefetch
          className={cn(buttonVariants(), "mx-auto max-w-md")}
        >
          {tCommon("done")}
        </Link>
      </footer>
    </PageShell>
  );
}
