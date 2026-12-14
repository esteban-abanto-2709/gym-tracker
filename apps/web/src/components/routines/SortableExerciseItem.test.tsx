import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { SortableExerciseItem } from "./SortableExerciseItem";
import { api } from "@/lib/api";
import { queryWrapper } from "@/lib/queryTesting";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  api: { get: vi.fn() },
}));

const onChangeEquipment = vi.fn();

const renderItem = (equipmentId: string | null = null) =>
  render(
    <SortableExerciseItem
      item={{
        key: "k-1",
        exerciseId: "e-1",
        exerciseName: "Press banca",
        equipmentId,
        blocks: [],
      }}
      index={0}
      onChangeEquipment={onChangeEquipment}
      onChangeBlock={vi.fn()}
      onAddBlock={vi.fn()}
      onRemoveBlock={vi.fn()}
      onRemove={vi.fn()}
    />,
    queryWrapper(),
  );

const equipmentSelect = () =>
  screen.getByLabelText<HTMLSelectElement>("Equipo");
const shownEquipment = () => equipmentSelect().selectedOptions[0].text;

beforeEach(() => {
  onChangeEquipment.mockReset();
  vi.mocked(api.get).mockResolvedValue([
    { id: "barra", name: "Barra" },
    { id: "polea", name: "Polea" },
  ]);
});

describe("SortableExerciseItem", () => {
  it("shows the video button before the exercise name", () => {
    renderItem();

    expect(
      screen.getByRole("button", { name: "Ver Press banca en TikTok" }),
    ).toBeTruthy();
  });

  it("shows the saved equipment and reports a change", async () => {
    renderItem("barra");
    await screen.findByRole("option", { name: "Polea" });
    expect(shownEquipment()).toBe("Barra");
    expect(screen.getAllByRole("option", { name: "Barra" })).toHaveLength(1);

    fireEvent.change(equipmentSelect(), { target: { value: "polea" } });
    expect(onChangeEquipment).toHaveBeenLastCalledWith("k-1", "polea");

    fireEvent.change(equipmentSelect(), { target: { value: "" } });
    expect(onChangeEquipment).toHaveBeenLastCalledWith("k-1", null);
  });

  it("says when there is no equipment", () => {
    renderItem();

    expect(shownEquipment()).toBe("Sin especificar");
  });

  it("keeps the saved equipment while the list has not loaded", () => {
    vi.mocked(api.get).mockReturnValue(new Promise(() => {}));
    renderItem("barra");

    expect(equipmentSelect().value).toBe("barra");
    expect(shownEquipment()).toBe("Barra");
  });
});
