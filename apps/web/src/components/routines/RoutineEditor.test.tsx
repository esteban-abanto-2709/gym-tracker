import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { RoutineEditor } from "./RoutineEditor";
import { api } from "@/lib/api";
import { queryWrapper } from "@/lib/queryTesting";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  api: { get: vi.fn() },
}));

vi.mock("@/hooks/useExercises", () => ({
  useExercises: () => ({
    exercises: [],
    loadingExercises: false,
    search: "",
    setSearch: vi.fn(),
    filteredExercises: [],
    createExercise: vi.fn(),
    creatingExercise: false,
  }),
}));

const torso = { id: "r-torso", name: "Torso A", items: [] };

beforeEach(() => {
  vi.mocked(api.get).mockImplementation(async (url: string) =>
    url === "/routines" ? [torso] : torso,
  );
});

const nameInput = () => screen.getByLabelText("Nombre de la rutina");
const warning = "Ya tienes una rutina con ese nombre.";

describe("RoutineEditor", () => {
  it("warns when the name belongs to another routine of yours", async () => {
    render(<RoutineEditor />, queryWrapper());
    await screen.findByLabelText("Nombre de la rutina");

    fireEvent.change(nameInput(), { target: { value: "Torso A " } });

    expect(await screen.findByText(warning)).toBeTruthy();
  });

  it("does not warn when editing a routine that keeps its name", async () => {
    render(<RoutineEditor routineId="r-torso" />, queryWrapper());

    expect(await screen.findByDisplayValue("Torso A")).toBeTruthy();
    expect(screen.queryByText(warning)).toBeNull();
  });

  it("tells where the weight is set", async () => {
    render(<RoutineEditor />, queryWrapper());

    expect(
      await screen.findByText(
        "El peso lo pones al entrenar; la app recuerda el último.",
      ),
    ).toBeTruthy();
  });
});
