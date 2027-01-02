import { useState, useCallback, useMemo } from "react";
import { useTranslations } from "next-intl";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { localDay, useSessionNames } from "@/hooks/useSessionNames";
import type { Workout } from "@/lib/types";
import { notifyError } from "@/lib/notify";
import { sessionQuery, sessionsQuery } from "@/lib/queries";

const NO_SETS: Workout[] = [];

export function useWorkoutHistory() {
  const t = useTranslations("history");
  const history = useInfiniteQuery(sessionsQuery);
  const [selectedId, setSelectedSession] = useState("");

  const sessions = useMemo(
    () => history.data?.pages.flatMap((page) => page.sessions) ?? [],
    [history.data],
  );
  const first = history.data?.pages[0]?.first ?? null;

  const { fetchNextPage, hasNextPage, isFetchingNextPage } = history;
  const loadMore = useCallback(async () => {
    if (!hasNextPage || isFetchingNextPage) return;
    const result = await fetchNextPage();
    if (result.isFetchNextPageError) {
      notifyError(t("loadMoreError"));
    }
  }, [fetchNextPage, hasNextPage, isFetchingNextPage, t]);

  const currentSession =
    sessions.find((s) => s.id === selectedId) ?? sessions[0] ?? null;
  const activeId = currentSession?.id ?? "";
  const detail = useQuery(sessionQuery(activeId));
  const currentWorkouts = detail.data?.sets ?? NO_SETS;

  const { sessionLabel, sessionTitle } = useSessionNames(sessions);

  return {
    sessions,
    currentSession,
    setSelectedSession,
    currentWorkouts,
    loading: history.isPending || (activeId !== "" && detail.isPending),
    hasMore: hasNextPage,
    loadMore,
    loadingMore: isFetchingNextPage,
    firstDay: first ? localDay(first) : null,
    sessionLabel,
    sessionTitle,
  };
}
