import { todayLocal } from "@/lib/measurements";

export interface DateRange {
  from: string;
  to: string;
}

const shiftDays = (date: string, days: number) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d + days).toLocaleDateString("en-CA");
};

export function lastDays(count: number, today = todayLocal()): DateRange {
  return { from: shiftDays(today, 1 - count), to: today };
}
