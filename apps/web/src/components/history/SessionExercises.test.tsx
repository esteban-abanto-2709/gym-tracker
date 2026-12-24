import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { api } from "@/lib/api";
import { queryWrapper } from "@/lib/queryTesting";
import type { ExerciseProgress, Workout } from "@/lib/types";
import { SessionExercises } from "./SessionExercises";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  api: { get: vi.fn() },
}));
vi.mock("@/lib/notify", () => ({ notifyError: vi.fn() }));

const set = {
  id: "w-1",
  exerciseId: "ex-1",
  exercise: { id: "ex-1", name: "Sentadilla" },
  equipmentId: "barra",
  equipment: { id: "barra", name: "Barra" },
  routineId: "r-1",
  weight: 80,
  reps: 5,
  createdAt: "2026-10-05T15:00:00Z",
} as Workout;

const progress: ExerciseProgress = {
  target: { sets: 3, reps: 8, repsMax: 10 },
  streak: 2,
  suggestion: "up",
  sessions: [
    {
      date: "2026-10-05",
      free: false,
      equipmentId: "barra",
      equipment: "Barra",
      sets: [{ weight: 80, reps: 10, durationSec: null }],
    },
  ],
};

const onEdit = vi.fn();
const openProgress = () => {
  render(
    <SessionExercises
      sets={[set]}
      onRepeat={vi.fn()}
      onEdit={onEdit}
      onDelete={vi.fn()}
    />,
    queryWrapper(),
  );
  fireEvent.click(screen.getByRole("button", { name: /Sentadilla/ }));
};

describe("SessionExercises", () => {
  beforeEach(() => vi.mocked(api.get).mockReset());

  it("opens the progress of that exercise with its equipment and routine", async () => {
    vi.mocked(api.get).mockResolvedValue(progress);
    openProgress();

    await screen.findByText("Historial · 2");
    screen.getByText("80 kg × 10");
    const url = new URL(vi.mocked(api.get).mock.calls[0][0], "http://x");
    expect(url.pathname).toBe("/workouts/progress");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      exerciseId: "ex-1",
      equipmentId: "barra",
      routineId: "r-1",
    });
  });

  it("without a target it shows the history and no streak", async () => {
    vi.mocked(api.get).mockResolvedValue({
      ...progress,
      target: null,
      streak: null,
      suggestion: null,
    });
    openProgress();

    await screen.findByText("80 kg × 10");
    screen.getByRole("heading", { name: "Historial" });
  });

  it("can retry when the progress fails to load", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(new Error("Request failed"));
    vi.mocked(api.get).mockResolvedValue(progress);
    openProgress();

    fireEvent.click(await screen.findByRole("button", { name: "Reintentar" }));

    await screen.findByText("Historial · 2");
  });

  it("a set opens its menu", async () => {
    render(
      <SessionExercises
        sets={[set]}
        onRepeat={vi.fn()}
        onEdit={onEdit}
        onDelete={vi.fn()}
      />,
      queryWrapper(),
    );
    fireEvent.click(screen.getByRole("button", { name: "80 kg × 5" }));
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Editar set" }),
    );

    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: "w-1" }));
  });
});
