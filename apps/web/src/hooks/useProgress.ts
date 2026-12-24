import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { lastDays, type DateRange } from "@/lib/dateRange";
import { progressQuery } from "@/lib/queries";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const isDay = (value: string | null): value is string =>
  value !== null && DAY.test(value) && !Number.isNaN(Date.parse(value));

export function useProgress() {
  const params = useSearchParams();
  const from = params.get("from");
  const to = params.get("to");
  const range: DateRange =
    isDay(from) && isDay(to) && from <= to ? { from, to } : lastDays(90);
  const { data, isFetching, refetch } = useQuery(progressQuery(range));

  const setRange = (next: DateRange) => {
    const search = new URLSearchParams(params);
    search.set("from", next.from);
    search.set("to", next.to);
    window.history.replaceState(null, "", `?${search}`);
  };

  return {
    range,
    setRange,
    exercises: data?.exercises ?? null,
    firstDay: data?.first
      ? new Date(data.first).toLocaleDateString("en-CA")
      : range.from,
    loading: isFetching,
    retry: () => void refetch(),
  };
}
