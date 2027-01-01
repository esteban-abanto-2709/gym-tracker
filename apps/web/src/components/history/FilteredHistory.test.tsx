import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useSetActions } from "@/hooks/useSetActions";
import { api } from "@/lib/api";
import { queryWrapper } from "@/lib/queryTesting";
import type { ExerciseSessionPage, Workout } from "@/lib/types";
import { ExerciseFilterSheet } from "./ExerciseFilterSheet";
import { FilteredHistory } from "./FilteredHistory";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  api: { get: vi.fn(), delete: vi.fn() },
}));

const session = (id: string, startedAt: string, routine: string | null) => ({
  id,
  startedAt,
  endedAt: startedAt,
  timeZone: "America/Lima",
  routine: routine ? { id: `r-${id}`, name: routine } : null,
  sets: [
    {
      id: `w-${id}`,
      sessionId: id,
      exerciseId: "ex-1",
      exercise: { id: "ex-1", name: "Press banca" },
      equipmentId: "barra",
      equipment: { id: "barra", name: "Barra" },
      weight: 80,
      reps: 8,
      createdAt: startedAt,
    } as Workout,
  ],
});

const recent = session("s-1", "2026-10-05T15:00:00Z", "Empuje");
const old = session("s-2", "2026-09-20T15:00:00Z", null);

const mockGet = (answers: Record<string, unknown>) =>
  vi.mocked(api.get).mockImplementation(async (url) => {
    if (!(url in answers)) throw new Error(`Unexpected ${url}`);
    return answers[url];
  });

const nothing = vi.fn();
const FIRST = "/sessions/exercises/ex-1";
const SECOND = `${FIRST}?before=${encodeURIComponent(recent.startedAt)}`;

function Filtered() {
  const { setDeletingWorkout, deletingWorkout, confirmDelete } =
    useSetActions();
  return (
    <>
      <FilteredHistory
        exerciseId="ex-1"
        onRepeat={nothing}
        onEdit={nothing}
        onDelete={setDeletingWorkout}
        onFilter={nothing}
      />
      {deletingWorkout && (
        <button onClick={() => void confirmDelete()}>{"confirm"}</button>
      )}
    </>
  );
}

const titles = () =>
  screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);

describe("FilteredHistory", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows each session's sets and loads older ones on request", async () => {
    mockGet({
      [FIRST]: { sessions: [recent], next: recent.startedAt },
      [SECOND]: { sessions: [old], next: null },
    });
    render(<Filtered />, queryWrapper());

    const more = await screen.findByRole("button", { name: "Cargar más" });
    expect(screen.getByRole("listitem").textContent).toBe(
      "10:00Barra80 kg × 8",
    );
    fireEvent.click(more);

    await vi.waitFor(() => expect(titles()).toHaveLength(2));
    expect(titles()[0]).toMatch(/· Empuje$/);
    expect(titles()[1]).toMatch(/· Día libre$/);
    expect(screen.queryByRole("button", { name: "Cargar más" })).toBeNull();
  });

  it("drops a deleted set from the list", async () => {
    mockGet({ [FIRST]: { sessions: [recent, old], next: null } });
    vi.mocked(api.delete).mockResolvedValue(undefined);
    render(<Filtered />, queryWrapper());

    fireEvent.click((await screen.findAllByRole("button"))[0]);
    const remove = await screen.findByRole("menuitem", {
      name: "Eliminar set",
    });
    expect(
      screen.queryByRole("menuitem", { name: "Ver solo este ejercicio" }),
    ).toBeNull();
    fireEvent.click(remove);
    const left: ExerciseSessionPage = { sessions: [old], next: null };
    mockGet({ [FIRST]: left });
    await act(async () =>
      fireEvent.click(screen.getByText("confirm", { selector: "button" })),
    );

    await vi.waitFor(() => expect(titles()).toHaveLength(1));
    expect(api.delete).toHaveBeenCalledWith("/workouts/w-s-1");
  });

  it("says so when the exercise has no sets", async () => {
    mockGet({ [FIRST]: { sessions: [], next: null } });
    render(<Filtered />, queryWrapper());
    expect(
      await screen.findByText("No hay series de este ejercicio."),
    ).toBeTruthy();
  });
});

describe("ExerciseFilterSheet", () => {
  it("offers only logged exercises and filters them by name", async () => {
    mockGet({
      "/exercises": [
        { id: "ex-1", name: "Press banca", slug: "bench-press" },
        { id: "ex-2", name: "Sentadilla", slug: "squat" },
        { id: "ex-3", name: "Peso muerto", slug: "deadlift" },
      ],
      "/sessions/exercises": ["ex-1", "ex-2"],
    });
    const onPick = vi.fn();
    render(
      <ExerciseFilterSheet onPick={onPick} onClose={nothing} />,
      queryWrapper(),
    );

    await screen.findByRole("button", { name: "Sentadilla" });
    expect(screen.queryByRole("button", { name: "Peso muerto" })).toBeNull();
    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "muerto" } });
    expect(screen.getByText("Ningún ejercicio con ese nombre.")).toBeTruthy();
    fireEvent.change(search, { target: { value: "press" } });
    fireEvent.click(screen.getByRole("button", { name: "Press banca" }));
    expect(onPick).toHaveBeenCalledWith("ex-1");
  });
});
