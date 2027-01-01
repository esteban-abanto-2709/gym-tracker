import { useState, useCallback, useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { SessionSummary, Workout } from "@/lib/types";
import { notifyError } from "@/lib/notify";
import { sessionQuery, sessionsQuery } from "@/lib/queries";

const localDay = (iso: string, timeZone?: string) =>
  new Date(iso).toLocaleDateString("en-CA", { timeZone });

function displayDate(dateStr: string, locale: string): string {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  const dateObj = new Date(Number(y), Number(m) - 1, Number(d));

  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const label =
    dateObj.toDateString() === today.toDateString()
      ? relative.format(0, "day")
      : dateObj.toDateString() === yesterday.toDateString()
        ? relative.format(-1, "day")
        : new Intl.DateTimeFormat(locale, {
            weekday: "long",
            day: "2-digit",
            month: "short",
          }).format(dateObj);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

const NO_SETS: Workout[] = [];

const sessionDay = (session: SessionSummary) =>
  localDay(session.startedAt, session.timeZone);

const sessionTime = (session: SessionSummary, locale: string) =>
  new Date(session.startedAt).toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: session.timeZone,
  });

export function useWorkoutHistory() {
  const t = useTranslations("history");
  const locale = useLocale();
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

  const sessionLabel = useCallback(
    (session: SessionSummary) => {
      const day = sessionDay(session);
      const sameDay = sessions.filter((s) => sessionDay(s) === day).length;
      const label = displayDate(day, locale);
      return sameDay > 1 ? `${label} · ${sessionTime(session, locale)}` : label;
    },
    [sessions, locale],
  );

  const sessionTitle = useCallback(
    (session: SessionSummary) =>
      `${sessionLabel(session)} · ${session.routine?.name ?? t("freeDay")}`,
    [sessionLabel, t],
  );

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
