import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { api } from "@/lib/api";
import { createDaySession, readDaySession } from "@/lib/daySession";
import { discardPendingSets } from "@/lib/pendingSets";
import { queryWrapper } from "@/lib/queryTesting";
import type {
  Equipment,
  EquipmentSheet,
  Routine,
  RoutineSheet,
} from "@/lib/types";
import { WorkoutScreen } from "./WorkoutScreen";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  api: { get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));

const equipment: Equipment[] = [
  { id: "barra", name: "Barra" },
  { id: "mancuerna", name: "Mancuerna" },
  { id: "polea", name: "Polea" },
];

const onEquipment = (
  equipmentId: string,
  streak: number | null,
  sets: [number, number][],
): EquipmentSheet => ({
  equipmentId,
  streak,
  suggestion: null,
  last: {
    date: "2026-12-06",
    sets: sets.map(([weight, reps]) => ({
      setType: "WORKING",
      step: null,
      weight,
      reps,
      durationSec: null,
    })),
  },
  sessions: [
    {
      date: "2026-12-06",
      free: false,
      equipmentId,
      equipment: equipmentId,
      sets: sets.map(([weight, reps]) => ({ weight, reps, durationSec: null })),
    },
  ],
});

const routine: Routine = {
  id: "r-1",
  name: "Upper A",
  programId: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  items: [
    {
      exerciseId: "press",
      exercise: { id: "press", name: "Press" },
      equipmentId: "barra",
      position: 0,
      blocks: [{ kind: "weight_reps", sets: 2, reps: 8, repsMax: 10 }],
    },
    {
      exerciseId: "plank",
      exercise: { id: "plank", name: "Plancha" },
      equipmentId: null,
      position: 1,
      blocks: [{ kind: "time", sets: 1, durationSec: 40 }],
    },
  ],
};

const sheet: RoutineSheet = {
  routineId: "r-1",
  items: [
    {
      position: 0,
      exerciseId: "press",
      equipmentId: "barra",
      byEquipment: [
        onEquipment("barra", 2, [
          [60, 10],
          [60, 9],
        ]),
        onEquipment("mancuerna", 1, [[24, 10]]),
      ],
    },
    { position: 1, exerciseId: "plank", equipmentId: null, byEquipment: [] },
  ],
};

function open() {
  const { wrapper } = queryWrapper();
  render(<WorkoutScreen initial={createDaySession("u-1", routine, sheet)} />, {
    wrapper,
  });
}

const button = (name: RegExp | string) => screen.getByRole("button", { name });
const mark = (set: number, exercise = "Press") =>
  fireEvent.click(button(`Marcar ${exercise}, Serie ${set}`));
const value = (what: string, set: number, exercise = "Press") =>
  screen.getByRole<HTMLInputElement>("spinbutton", {
    name: new RegExp(`^${what}.*${exercise}, Serie ${set}$`),
  }).value;
const openMenu = (exercise = "Press") =>
  fireEvent.click(button(`Opciones, ${exercise}`));
const menuItems = () =>
  screen.getAllByRole("menuitem").map((item) => item.textContent);
const choose = (name: string, exercise = "Press") => {
  openMenu(exercise);
  fireEvent.click(screen.getByRole("menuitem", { name }));
};
const section = (name: string) => within(screen.getByRole("region", { name }));

beforeEach(() => {
  vi.mocked(api.put).mockResolvedValue(undefined);
  vi.mocked(api.get).mockImplementation(async (url) =>
    url.startsWith("/equipment") ? equipment : [],
  );
});

afterEach(() => discardPendingSets());

describe("changing the equipment for today", () => {
  const panel = () => screen.getByRole("dialog", { name: "Cambiar equipo" });
  const radio = (name: RegExp) => within(panel()).findByRole("radio", { name });

  it("shows the last time with each equipment, in the unit of the exercise", async () => {
    open();
    choose("Cambiar equipo");
    expect(within(panel()).getByText("Press, solo por hoy.")).toBeTruthy();
    expect(await radio(/^Barra\s*La última vez 60 × 10$/)).toHaveProperty(
      "checked",
      true,
    );
    expect(await radio(/^Mancuerna\s*La última vez 24 × 10$/)).toBeTruthy();
    expect(await radio(/^Polea\s*Sin historial$/)).toBeTruthy();
    expect(await radio(/^Sin especificar/)).toBeTruthy();
    fireEvent.click(within(panel()).getByRole("button", { name: "Cerrar" }));

    fireEvent.click(button(/^kg.*Serie 1$/));
    choose("Cambiar equipo");
    expect(await radio(/^Mancuerna\s*La última vez 53 × 10$/)).toBeTruthy();
  });

  it("changes nothing when it is closed without confirming", async () => {
    open();
    choose("Cambiar equipo");
    fireEvent.click(await radio(/^Mancuerna/));
    fireEvent.click(within(panel()).getByRole("button", { name: "Cerrar" }));
    expect(screen.getByText("Barra · 2 × 8–10")).toBeTruthy();
    expect(value("Peso", 1)).toBe("60");
  });

  it("moves the pending sets and the streak, and says what is already done", async () => {
    open();
    mark(1);
    choose("Cambiar equipo");
    expect(
      within(panel()).getByText(
        "Press, solo por hoy. Las series ya hechas se quedan con barra.",
      ),
    ).toBeTruthy();
    fireEvent.click(await radio(/^Mancuerna/));
    fireEvent.click(within(panel()).getByRole("button", { name: "Confirmar" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("Hoy mancuerna · 2 × 8–10")).toBeTruthy();
    expect(screen.getByText("con barra")).toBeTruthy();
    expect([value("Peso", 1), value("Peso", 2)]).toEqual(["60", "24"]);
    expect(button(/^Racha 1/)).toBeTruthy();
    expect(readDaySession("u-1")?.exercises[0].equipmentId).toBe("mancuerna");

    mark(2);
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(2));
    expect(
      vi
        .mocked(api.put)
        .mock.calls.map(
          ([, body]) => (body as { equipmentId: string }).equipmentId,
        ),
    ).toEqual(["barra", "mancuerna"]);
    choose("Cambiar equipo");
    expect(
      within(panel()).getByText(/se quedan con barra y mancuerna\.$/),
    ).toBeTruthy();
  });

  it("is not in the menu of an exercise measured by time", () => {
    open();
    expect(section("Plancha").getByText("1 × 40 s")).toBeTruthy();
    openMenu("Plancha");
    expect(menuItems()).not.toContain("Cambiar equipo");
  });
});
