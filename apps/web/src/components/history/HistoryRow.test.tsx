import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithIntl } from "@/i18n/testing";
import type { Workout } from "@/lib/types";
import { HistoryRow } from "./HistoryRow";

const set = {
  id: "w-1",
  exerciseId: "ex-1",
  exercise: { id: "ex-1", name: "Sentadilla" },
  equipmentId: "barra",
  equipment: { id: "barra", name: "Barra" },
  weight: 80,
  reps: 5,
  createdAt: "2026-10-05T15:07:00Z",
} as Workout;

const actions = {
  onRepeat: vi.fn(),
  onEdit: vi.fn(),
  onDelete: vi.fn(),
  onFilter: vi.fn(),
};

const renderRow = (extra: Partial<Workout> = {}) => {
  renderWithIntl(
    <HistoryRow
      set={{ ...set, ...extra }}
      timeZone="America/Lima"
      {...actions}
    />,
  );
  return screen.getByRole("button");
};

describe("HistoryRow", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows the time of the session's zone, the exercise and the set", () => {
    expect(renderRow().textContent).toBe("10:07SentadillaBarra80 kg × 5");
  });

  it.each([
    [{ weight: null, reps: 12 }, "12 reps"],
    [{ weight: null, reps: null, durationSec: 90 }, "1:30 min"],
  ])("shows sets without weight (%o)", (values, text) => {
    expect(renderRow(values).textContent).toMatch(new RegExp(`${text}$`));
  });

  it.each([
    ["Repetir set", "onRepeat"],
    ["Editar set", "onEdit"],
    ["Eliminar set", "onDelete"],
  ] as const)("its menu offers %s", async (name, action) => {
    fireEvent.click(renderRow());
    fireEvent.click(await screen.findByRole("menuitem", { name }));
    expect(actions[action]).toHaveBeenCalledWith(set);
  });

  it("its menu opens the exercise's own history", async () => {
    fireEvent.click(renderRow());
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Ver solo este ejercicio" }),
    );
    expect(actions.onFilter).toHaveBeenCalledWith("ex-1");
  });

  it.each([
    [100, "onEdit"],
    [-100, "onDelete"],
  ] as const)(
    "swiping %i px calls %s once and opens no menu",
    async (dx, action) => {
      const button = renderRow();
      const row = button.parentElement!;
      Object.defineProperty(row, "offsetWidth", { value: 340 });
      const at = (clientX: number) => ({
        pointerId: 1,
        isPrimary: true,
        button: 0,
        clientX,
        clientY: 10,
      });
      fireEvent.pointerDown(button, at(150));
      fireEvent.pointerMove(button, at(150 + dx));
      fireEvent.pointerUp(button, at(150 + dx));
      fireEvent.click(button, { detail: 1 });

      await vi.waitFor(() => expect(actions[action]).toHaveBeenCalledOnce());
      expect(screen.queryByRole("menu")).toBeNull();
    },
  );
});
