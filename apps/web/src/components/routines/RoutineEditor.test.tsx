import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RoutineEditor } from "./RoutineEditor";
import { api } from "@/lib/api";
import { rememberEquipment } from "@/lib/equipmentMemory";
import { queryWrapper } from "@/lib/queryTesting";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  api: { get: vi.fn(), patch: vi.fn(), post: vi.fn() },
}));

vi.mock("@/hooks/useExercises", () => ({
  useExercises: () => ({
    exercises: [],
    loadingExercises: false,
    search: "",
    setSearch: vi.fn(),
    filteredExercises: [{ id: "e-1", name: "Press banca", slug: "bench" }],
    createExercise: vi.fn(),
    creatingExercise: false,
  }),
}));

const torso = {
  id: "r-torso",
  name: "Torso A",
  items: [
    {
      id: "i-1",
      exerciseId: "e-1",
      exercise: { id: "e-1", name: "Press banca" },
      equipmentId: "barra",
      position: 0,
      blocks: [],
    },
    {
      id: "i-2",
      exerciseId: "e-2",
      exercise: { id: "e-2", name: "Remo" },
      equipmentId: null,
      position: 1,
      blocks: [],
    },
  ],
};

const equipment = [
  { id: "barra", name: "Barra" },
  { id: "polea", name: "Polea" },
];

beforeEach(() => {
  localStorage.clear();
  vi.mocked(api.patch).mockReset().mockResolvedValue({});
  vi.mocked(api.post).mockReset().mockResolvedValue({});
  vi.mocked(api.get).mockImplementation(async (url: string) => {
    if (url === "/equipment") return equipment;
    if (url === "/programs") return [];
    return url === "/routines" ? [torso] : torso;
  });
});

const savedEquipment = async (method: "patch" | "post") => {
  await waitFor(() => expect(api[method]).toHaveBeenCalledOnce());
  const body = vi.mocked(api[method]).mock.calls[0][1] as {
    items: { exerciseId: string; equipmentId: string | null }[];
  };
  return body.items.map((item) => [item.exerciseId, item.equipmentId]);
};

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

  it("keeps the equipment when saving a routine untouched", async () => {
    render(<RoutineEditor routineId="r-torso" />, queryWrapper());

    fireEvent.click(
      await screen.findByRole("button", { name: "Guardar cambios" }),
    );

    expect(await savedEquipment("patch")).toEqual([
      ["e-1", "barra"],
      ["e-2", null],
    ]);
  });

  it("sends the equipment you choose", async () => {
    render(<RoutineEditor routineId="r-torso" />, queryWrapper());
    await screen.findAllByRole("option", { name: "Polea" });

    const [first, second] = screen.getAllByLabelText("Equipo");
    fireEvent.change(first, { target: { value: "" } });
    fireEvent.change(second, { target: { value: "polea" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(await savedEquipment("patch")).toEqual([
      ["e-1", null],
      ["e-2", "polea"],
    ]);
  });

  it("starts a new exercise with the last equipment used", async () => {
    rememberEquipment("e-1", "polea");
    render(<RoutineEditor />, queryWrapper());

    fireEvent.change(nameInput(), { target: { value: "Push" } });
    fireEvent.click(
      screen.getByPlaceholderText("Busca o escribe para crear..."),
    );
    fireEvent.click(await screen.findByText("Press banca"));
    fireEvent.click(screen.getByRole("button", { name: "Crear rutina" }));

    expect(await savedEquipment("post")).toEqual([["e-1", "polea"]]);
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
