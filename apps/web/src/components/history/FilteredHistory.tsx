"use client";

import { useTranslations } from "next-intl";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Button } from "@/components/base/button";
import { Spinner } from "@/components/base/spinner";
import { SessionSets, type SetActions } from "@/components/history/SessionSets";
import { useSessionNames } from "@/hooks/useSessionNames";
import { exerciseSessionsQuery } from "@/lib/queries";
import { notifyError } from "@/lib/notify";

export function FilteredHistory({
  exerciseId,
  ...actions
}: { exerciseId: string } & SetActions) {
  const t = useTranslations("history");
  const tErrors = useTranslations("errors");
  const history = useInfiniteQuery(exerciseSessionsQuery(exerciseId));
  const sessions = history.data?.pages.flatMap((page) => page.sessions) ?? [];
  const { sessionTitle } = useSessionNames(sessions);

  const loadMore = async () => {
    const result = await history.fetchNextPage();
    if (result.isFetchNextPageError) notifyError(t("loadMoreError"));
  };

  if (sessions.length === 0) {
    return (
      <div className="grid min-h-64 place-items-center text-sm text-muted-foreground">
        {history.isFetching ? (
          <Spinner className="size-10 text-primary" />
        ) : history.data ? (
          <p>{t("noExerciseSets")}</p>
        ) : (
          <Button
            variant="muted"
            size="md"
            onClick={() => void history.refetch()}
          >
            {tErrors("retry")}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {sessions.map((session) => (
        <SessionSets
          key={session.id}
          title={sessionTitle(session)}
          sets={session.sets}
          timeZone={session.timeZone}
          filtered
          {...actions}
        />
      ))}
      {history.hasNextPage && (
        <Button
          variant="muted"
          size="lg"
          className="w-full"
          onClick={() => void loadMore()}
          disabled={history.isFetchingNextPage}
        >
          {t("loadMore")}
        </Button>
      )}
    </div>
  );
}
