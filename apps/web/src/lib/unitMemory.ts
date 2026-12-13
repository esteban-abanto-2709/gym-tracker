import type { Unit } from "@/lib/units";

const KEY = "gymtrack-unit-by-exercise";

function readUnits(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
}

export function getLastUnit(exerciseId: string): Unit {
  return readUnits()[exerciseId] === "lb" ? "lb" : "kg";
}

export function rememberUnit(exerciseId: string, unit: Unit): void {
  window.localStorage.setItem(
    KEY,
    JSON.stringify({ ...readUnits(), [exerciseId]: unit }),
  );
}
