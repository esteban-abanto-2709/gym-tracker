import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { RoutineEditor } from "./RoutineEditor";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { readRoutineDrafts } from "@/lib/routineDraft";
import { queryWrapper } from "@/lib/queryTesting";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), dismiss: vi.fn() }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  api: { get: vi.fn(), patch: vi.fn(), post: vi.fn() },
}));

vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ user: { id: "u-1" } }),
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

let lastSheet: Promise<object>;

beforeEach(() => {
  lastSheet = Promise.resolve({ equipmentId: "polea", byEquipment: [] });
  vi.mocked(api.patch).mockReset().mockResolvedValue({});
  vi.mocked(api.post).mockReset().mockResolvedValue({});
  vi.mocked(api.get).mockImplementation(async (url: string) => {
    if (url === "/equipment") return equipment;
    if (url === "/programs") return [];
    if (url.startsWith("/workouts/sheet")) return lastSheet;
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

  it("sends the latest changes when saving again after a failure", async () => {
    vi.mocked(api.patch).mockRejectedValueOnce(new Error("offline"));
    render(<RoutineEditor routineId="r-torso" />, queryWrapper());
    const save = await screen.findByRole("button", { name: "Guardar cambios" });

    fireEvent.click(save);
    await waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    expect(vi.mocked(toast.error).mock.calls[0][1]?.action).toBeUndefined();
    fireEvent.change(nameInput(), { target: { value: "Torso B" } });
    fireEvent.click(save);

    await waitFor(() => expect(api.patch).toHaveBeenCalledTimes(2));
    expect(vi.mocked(api.patch).mock.calls[1][1]).toMatchObject({
      name: "Torso B",
    });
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

  it("puts a removed exercise back where it was", async () => {
    const { unmount } = render(
      <RoutineEditor routineId="r-torso" />,
      queryWrapper(),
    );
    const [removeFirst] = await screen.findAllByRole("button", {
      name: "Quitar ejercicio",
    });

    fireEvent.click(removeFirst);
    expect(screen.queryByText("Press banca")).toBeNull();
    const [message, options] = vi.mocked(toast).mock.calls[0];
    expect(message).toBe("Press banca quitado");
    const { onClick } = options?.action as unknown as { onClick: () => void };
    act(() => onClick());
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(await savedEquipment("patch")).toEqual([
      ["e-1", "barra"],
      ["e-2", null],
    ]);
    unmount();
    expect(toast.dismiss).toHaveBeenCalled();
  });

  it("brings back the unsaved changes and forgets them on save", async () => {
    const first = render(<RoutineEditor routineId="r-torso" />, queryWrapper());
    await screen.findByDisplayValue("Torso A");
    expect(readRoutineDrafts("u-1")).toEqual({});
    fireEvent.change(nameInput(), { target: { value: "Torso B" } });
    first.unmount();

    render(<RoutineEditor routineId="r-torso" />, queryWrapper());
    expect(await screen.findByDisplayValue("Torso B")).toBeTruthy();
    expect(screen.getByText("Cambios sin guardar")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => expect(api.patch).toHaveBeenCalledOnce());
    await waitFor(() => expect(readRoutineDrafts("u-1")).toEqual({}));
  });

  it("discards a draft and can bring it back", async () => {
    const first = render(<RoutineEditor />, queryWrapper());
    fireEvent.change(nameInput(), { target: { value: "Push" } });
    first.unmount();
    render(<RoutineEditor />, queryWrapper());

    fireEvent.click(screen.getByRole("button", { name: "Descartar" }));
    expect(screen.queryByDisplayValue("Push")).toBeNull();
    expect(readRoutineDrafts("u-1")).toEqual({});

    const { onClick } = vi.mocked(toast).mock.calls[0][1]
      ?.action as unknown as { onClick: () => void };
    act(() => onClick());
    expect(screen.getByDisplayValue("Push")).toBeTruthy();
    expect(readRoutineDrafts("u-1").new?.name).toBe("Push");
  });

  const addPress = async () => {
    render(<RoutineEditor />, queryWrapper());
    fireEvent.change(nameInput(), { target: { value: "Push" } });
    await screen.findByPlaceholderText("Busca o escribe para crear...");
    fireEvent.click(
      screen.getByPlaceholderText("Busca o escribe para crear..."),
    );
    fireEvent.click(await screen.findByText("Press banca"));
    await screen.findByRole("option", { name: "Polea" });
    return screen.getByLabelText<HTMLSelectElement>("Equipo");
  };

  it("starts a new exercise with the equipment of its last set", async () => {
    const select = await addPress();
    await waitFor(() => expect(select.value).toBe("polea"));
    fireEvent.click(screen.getByRole("button", { name: "Crear rutina" }));

    expect(await savedEquipment("post")).toEqual([["e-1", "polea"]]);
  });

  it.each(["barra", ""])(
    "a late answer does not override the equipment picked by hand (%s)",
    async (picked) => {
      let answer!: (sheet: object) => void;
      lastSheet = new Promise((resolve) => (answer = resolve));
      const select = await addPress();
      fireEvent.change(select, { target: { value: "barra" } });
      fireEvent.change(select, { target: { value: picked } });
      await act(async () => answer({ equipmentId: "polea", byEquipment: [] }));

      expect(select.value).toBe(picked);
    },
  );

  it("tells where the weight is set", async () => {
    render(<RoutineEditor />, queryWrapper());

    expect(
      await screen.findByText(
        "El peso lo pones al entrenar; la app recuerda el último.",
      ),
    ).toBeTruthy();
  });
});
