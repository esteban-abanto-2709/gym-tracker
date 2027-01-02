import { todayLocal } from "@/lib/measurements";

export interface DateRange {
  from: string;
  to: string;
}

const shiftDays = (date: string, days: number) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d + days).toLocaleDateString("en-CA");
};

const startOf = (date: string, offset = 0) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d + offset).getTime();
};

export const rangeEdges = ({ from, to }: DateRange): [number, number] => [
  startOf(from),
  startOf(to, 1),
];

export function lastDays(count: number, today = todayLocal()): DateRange {
  return { from: shiftDays(today, 1 - count), to: today };
}
