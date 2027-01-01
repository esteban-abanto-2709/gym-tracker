import { localDay } from "@/hooks/useSessionNames";
import type { DaySession } from "@/lib/daySession";
import type { SessionPage } from "@/lib/types";

export interface TrainingWeek {
  total: number;
  days: { date: Date; trained: boolean; current: boolean }[];
}

export function trainingWeek(
  page: SessionPage | undefined,
  { sessionId, startedAt }: Pick<DaySession, "sessionId" | "startedAt">,
): TrainingWeek | null {
  if (page?.total == null) return null;
  const current = localDay(startedAt);
  const trained = new Set(
    page.sessions.map((session) =>
      localDay(session.startedAt, session.timeZone),
    ),
  );
  const counted = page.sessions.some(({ id }) => id === sessionId);
  const [year, month, day] = current.split("-").map(Number);
  const sinceMonday = (new Date(year, month - 1, day).getDay() + 6) % 7;
  return {
    total: page.total + (counted ? 0 : 1),
    days: Array.from({ length: 7 }, (_, i) => {
      const date = new Date(year, month - 1, day - sinceMonday + i);
      const key = localDay(date.toISOString());
      return {
        date,
        trained: key === current || trained.has(key),
        current: key === current,
      };
    }),
  };
}
