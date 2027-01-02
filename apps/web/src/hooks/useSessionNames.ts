import { useCallback } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { SessionInfo } from "@/lib/types";

export const localDay = (iso: string, timeZone?: string) =>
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

const sessionDay = (session: SessionInfo) =>
  localDay(session.startedAt, session.timeZone);

const sessionTime = (session: SessionInfo, locale: string) =>
  new Date(session.startedAt).toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: session.timeZone,
  });

export function useSessionNames(sessions: SessionInfo[]) {
  const t = useTranslations("history");
  const locale = useLocale();

  const sessionLabel = useCallback(
    (session: SessionInfo) => {
      const day = sessionDay(session);
      const sameDay = sessions.filter((s) => sessionDay(s) === day).length;
      const label = displayDate(day, locale);
      return sameDay > 1 ? `${label} · ${sessionTime(session, locale)}` : label;
    },
    [sessions, locale],
  );

  const sessionTitle = useCallback(
    (session: SessionInfo) =>
      `${sessionLabel(session)} · ${session.routine?.name ?? t("freeDay")}`,
    [sessionLabel, t],
  );

  return { sessionLabel, sessionTitle };
}
