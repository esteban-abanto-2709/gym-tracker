import type { Unit } from "@/lib/units";

// ponytail: last equipment per exercise lives in localStorage, so a new device starts blank.
const KEY = "gymtrack-equipment-by-exercise";
const UNIT_KEY = "gymtrack-unit-by-exercise";

function readMap(key = KEY): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? "{}");
  } catch {
    return {};
  }
}

export function getLastEquipment(exerciseId: string): string | null {
  return readMap()[exerciseId] ?? null;
}

export function rememberEquipment(
  exerciseId: string,
  equipmentId: string | null,
): void {
  if (typeof window === "undefined") return;
  const map = readMap();
  if (equipmentId) {
    map[exerciseId] = equipmentId;
  } else {
    delete map[exerciseId];
  }
  window.localStorage.setItem(KEY, JSON.stringify(map));
}

export function getLastUnit(exerciseId: string): Unit {
  return readMap(UNIT_KEY)[exerciseId] === "lb" ? "lb" : "kg";
}

export function rememberUnit(exerciseId: string, unit: Unit): void {
  window.localStorage.setItem(
    UNIT_KEY,
    JSON.stringify({ ...readMap(UNIT_KEY), [exerciseId]: unit }),
  );
}
