"use client";

import { useEffect, useEffectEvent, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList, RotateCcw, WifiOff } from "lucide-react";
import { Button, buttonVariants } from "@/components/base/button";
import { heading } from "@/components/base/heading";
import { Spinner } from "@/components/base/spinner";
import { AppHeader, BackAction } from "@/components/layout/AppHeader";
import { PageShell } from "@/components/layout/PageShell";
import { OtherRoutineDialog } from "@/components/workout/OtherRoutineDialog";
import { WorkoutScreen } from "@/components/workout/WorkoutScreen";
import { WorkoutSummary } from "@/components/workout/WorkoutSummary";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  clearDaySession,
  createDaySession,
  readDaySession,
  readFinishedSession,
  saveDaySession,
  type DaySession,
} from "@/lib/daySession";
import { routineQuery, routineSheetQuery } from "@/lib/queries";
import { routes } from "@/lib/routes";
import { trackAction } from "@/lib/usage";

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <PageShell>
      <AppHeader leftAction={<BackAction href={routes.home()} />} />
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center text-muted-foreground">
        {children}
      </main>
    </PageShell>
  );
}

function NoRoutine() {
  const t = useTranslations("train");
  return (
    <Frame>
      <ClipboardList className="mb-3 size-12 opacity-40" />
      <p className={heading({ size: "sm", className: "text-foreground" })}>
        {t("noRoutine")}
      </p>
      <p className="mb-6 text-sm">{t("noRoutineHint")}</p>
      <Link href={routes.routines()} className={buttonVariants({ size: "lg" })}>
        {t("seeRoutines")}
      </Link>
    </Frame>
  );
}

const isMissing = (error: unknown) =>
  error instanceof ApiError && [400, 404].includes(error.status);

function NewSession({
  userId,
  routineId,
  onReady,
}: {
  userId: string;
  routineId: string;
  onReady: (session: DaySession) => void;
}) {
  const t = useTranslations("errors");
  const routine = useQuery({
    ...routineQuery(routineId),
    refetchOnMount: "always",
  });
  const sheet = useQuery({
    ...routineSheetQuery(routineId, null),
    refetchOnMount: "always",
  });
  const queries = [routine, sheet];
  const ready = queries.every(
    (query) => query.isSuccess && query.isFetchedAfterMount,
  );
  const empty = ready && routine.data?.items.length === 0;

  const begin = useEffectEvent(() => {
    if (!routine.data || !sheet.data) return;
    const session = createDaySession(userId, routine.data, sheet.data);
    saveDaySession(session);
    trackAction("workout_started");
    onReady(session);
  });
  useEffect(() => {
    if (ready && !empty) begin();
  }, [ready, empty]);

  if (empty || queries.some((query) => isMissing(query.error)))
    return <NoRoutine />;

  if (queries.some((query) => query.isError || query.isPaused))
    return (
      <Frame>
        <WifiOff className="mb-3 size-12 opacity-40" />
        <p
          role="alert"
          className={heading({
            size: "sm",
            className: "mb-6 text-balance text-foreground",
          })}
        >
          {t("load.routine")}
        </p>
        <Button
          type="button"
          size="lg"
          onClick={() => queries.forEach((query) => void query.refetch())}
        >
          <RotateCcw className="size-5" strokeWidth={2.5} />
          {t("retry")}
        </Button>
      </Frame>
    );

  return (
    <Frame>
      <Spinner className="size-10 text-primary" />
    </Frame>
  );
}

export function WorkoutStart({ routineId }: { routineId: string }) {
  const { user } = useAuth();
  const finishedId = useSearchParams().get("done");
  if (!user) return null;
  if (finishedId)
    return <FinishedWorkout userId={user.id} sessionId={finishedId} />;
  return <OwnWorkout key={user.id} userId={user.id} routineId={routineId} />;
}

function FinishedWorkout({
  userId,
  sessionId,
}: {
  userId: string;
  sessionId: string;
}) {
  const router = useRouter();
  const [session] = useState(() => readFinishedSession(userId, sessionId));
  useEffect(() => {
    if (!session) router.replace(routes.home());
  }, [session, router]);
  return session && <WorkoutSummary session={session} />;
}

function OwnWorkout({
  userId,
  routineId,
}: {
  userId: string;
  routineId: string;
}) {
  const router = useRouter();
  const [session, setSession] = useState(() => readDaySession(userId));

  if (!session)
    return (
      <NewSession userId={userId} routineId={routineId} onReady={setSession} />
    );

  if (session.routineId !== routineId)
    return (
      <Frame>
        <OtherRoutineDialog
          name={session.routineName}
          onContinue={() => router.replace(routes.workout(session.routineId))}
          onStart={() => {
            clearDaySession(userId);
            setSession(null);
          }}
        />
      </Frame>
    );

  return <WorkoutScreen initial={session} />;
}
