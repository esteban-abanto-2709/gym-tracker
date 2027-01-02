import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { api } from "@/lib/api";
import { queryWrapper } from "@/lib/queryTesting";
import type { ExerciseProgress } from "@/lib/types";
import { ExerciseCharts } from "./ExerciseCharts";

let search = "";
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(search),
  usePathname: () => "/progress/bench",
}));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  api: { get: vi.fn() },
}));

const bench: ExerciseProgress = {
  exercise: { id: "bench", name: "Press" },
  equipment: { id: "barra", name: "Barra" },
  measure: "weight_reps",
  sessions: 2,
  avgWeight: 61.3,
  avgReps: 9.1,
  avgDurationSec: null,
  points: [
    { at: "2026-10-01T15:00:00Z", value: 76, weight: 60, reps: 8 },
    { at: "2026-10-04T15:00:00Z", value: 85.5, weight: 67.5, reps: 8 },
  ],
};

const show = (exercises: ExerciseProgress[]) => {
  vi.mocked(api.get).mockImplementation(async (url: string) =>
    url.startsWith("/progress")
      ? { first: "2026-10-01T15:00:00Z", exercises }
      : [{ id: "bench", name: "Press" }],
  );
  render(<ExerciseCharts exerciseId="bench" />, queryWrapper());
};

const titles = () =>
  screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);

describe("ExerciseCharts", () => {
  beforeEach(() => {
    search = "equipment=barra&from=2026-09-01&to=2026-10-31";
  });

  it("shows strength, weight and reps of that equipment", async () => {
    show([{ ...bench, equipment: null, points: [] }, bench]);

    expect(await screen.findByText("85.5 kg")).toBeTruthy();
    expect(screen.getByText("Subiste 9.5 kg")).toBeTruthy();
    expect(titles()).toEqual([
      "Press",
      "Fuerza estimada",
      "Peso",
      "Repeticiones",
    ]);
    expect(screen.getByText("61.3 kg")).toBeTruthy();
    expect(screen.getByText("9.1")).toBeTruthy();
  });

  it("a timed exercise only has its time", async () => {
    show([
      {
        ...bench,
        measure: "time",
        avgWeight: null,
        avgReps: null,
        avgDurationSec: 75,
        points: [
          { at: "2026-10-01T15:00:00Z", value: 90, weight: null, reps: null },
        ],
      },
    ]);

    expect(await screen.findByText("1:30 min")).toBeTruthy();
    expect(titles()).toEqual(["Press", "Tiempo"]);
    expect(screen.getByText("1:15 min")).toBeTruthy();
  });

  it("without sets in the dates it keeps the name and says so", async () => {
    show([]);

    expect(await screen.findByText("Sin series en estas fechas.")).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "Press" })).toBeTruthy();
  });
});
