import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { onlineManager } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { createDaySession, readDaySession } from "@/lib/daySession";
import { discardPendingSets } from "@/lib/pendingSets";
import { queryWrapper } from "@/lib/queryTesting";
import type {
  Equipment,
  EquipmentSheet,
  Exercise,
  Routine,
  RoutineSheet,
  TrainingSheet,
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

const exercise = (id: string, name: string): Exercise => ({
  id,
  name,
  slug: id,
});

const catalog = [
  exercise("press", "Press"),
  exercise("plank", "Plancha"),
  exercise("row", "Remo"),
  exercise("curl", "Curl"),
];

const rowSheet: TrainingSheet = {
  exerciseId: "row",
  equipmentId: "polea",
  byEquipment: [
    onEquipment("polea", null, [
      [40, 12],
      [45, 10],
      [45, 8],
    ]),
  ],
};

const isSheet = (url: string) => url.startsWith("/workouts/sheet");

const respond = (lastTimes: () => Promise<unknown>) =>
  vi.mocked(api.get).mockImplementation(async (url) => {
    if (isSheet(url)) return lastTimes();
    if (url.startsWith("/exercises")) return catalog;
    return equipment;
  });

const scrollIntoView = vi.fn();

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
  respond(async () => rowSheet);
  Element.prototype.scrollIntoView = scrollIntoView;
});

afterEach(() => {
  discardPendingSets();
  onlineManager.setOnline(true);
  vi.useRealTimers();
});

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

describe("replacing and adding exercises for today", () => {
  const picker = () => within(screen.getByRole("dialog"));
  const result = (name: string) => picker().findByRole("button", { name });
  const names = () =>
    screen
      .getAllByRole("region")
      .map((region) => region.querySelector("h2")?.textContent);
  const pick = async (name: string) => {
    fireEvent.click(await result(name));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  };
  const add = async (name: string) => {
    fireEvent.click(button("Agregar ejercicio"));
    await pick(name);
  };

  it("asks for the lists when the screen opens", async () => {
    open();
    await waitFor(() =>
      expect(vi.mocked(api.get).mock.calls.map(([url]) => url)).toEqual([
        "/equipment",
        "/exercises",
        "/sessions",
      ]),
    );
  });

  it("searches among the exercises that are not in the session", async () => {
    open();
    choose("Reemplazar ejercicio");
    expect(screen.getByRole("dialog", { name: "Reemplazar por" })).toBeTruthy();
    expect(await result("Remo")).toBeTruthy();
    expect(picker().queryByRole("button", { name: "Press" })).toBeNull();
    expect(picker().queryByRole("button", { name: "Plancha" })).toBeNull();

    fireEvent.change(
      picker().getByRole("searchbox", { name: "Buscar ejercicio" }),
      { target: { value: "cur" } },
    );
    expect(picker().queryByRole("button", { name: "Remo" })).toBeNull();
    expect(await result("Curl")).toBeTruthy();
  });

  it("replaces with the usual sets of the other one and goes back", async () => {
    open();
    choose("Reemplazar ejercicio");
    await pick("Remo");

    expect(names()).toEqual(["Remo", "Plancha"]);
    expect(section("Remo").getByText("En lugar de Press")).toBeTruthy();
    expect(section("Remo").getByText("Polea")).toBeTruthy();
    expect([1, 2, 3].map((set) => value("Reps", set, "Remo"))).toEqual([
      "12",
      "10",
      "8",
    ]);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(
      screen.getByRole("region", { name: "Remo" }),
    );

    openMenu("Remo");
    expect(menuItems()).toEqual([
      "Ver en TikTok",
      "Cambiar equipo",
      "Reemplazar ejercicio",
      "Volver a Press",
      "Saltar hoy",
    ]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Volver a Press" }));
    expect(names()).toEqual(["Press", "Plancha"]);
  });

  it("goes below an exercise with done sets and can be removed", async () => {
    open();
    mark(1);
    choose("Reemplazar ejercicio");
    await pick("Remo");
    expect(names()).toEqual(["Press", "Remo", "Plancha"]);
    expect(section("Press").getByText("saltada")).toBeTruthy();

    openMenu("Remo");
    expect(menuItems()).toEqual([
      "Ver en TikTok",
      "Cambiar equipo",
      "Reemplazar ejercicio",
      "Saltar hoy",
      "Quitar",
    ]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Quitar" }));
    expect(names()).toEqual(["Press", "Plancha"]);
  });

  it("adds at the end and stops offering to remove it with a done set", async () => {
    open();
    await add("Remo");
    expect(names()).toEqual(["Press", "Plancha", "Remo"]);
    expect(section("Remo").getByText("Agregado hoy")).toBeTruthy();
    mark(1, "Remo");
    openMenu("Remo");
    expect(menuItems()).not.toContain("Quitar");
    expect(
      vi.mocked(api.get).mock.calls.find(([url]) => isSheet(url))?.[0],
    ).toContain(readDaySession("u-1")!.sessionId);
  });

  it("gives an empty row right away without signal", async () => {
    open();
    fireEvent.click(button("Agregar ejercicio"));
    await result("Remo");
    onlineManager.setOnline(false);
    respond(() => Promise.reject(new TypeError("Failed to fetch")));
    await pick("Remo");
    expect(value("Peso", 1, "Remo")).toBe("");
    expect(
      screen.getAllByRole("button", { name: /^Marcar Remo/ }),
    ).toHaveLength(1);
  });

  it("waits five seconds at most, and shows which one is loading", async () => {
    open();
    fireEvent.click(button("Agregar ejercicio"));
    await result("Remo");
    respond(() => new Promise(() => {}));
    vi.useFakeTimers();
    fireEvent.click(picker().getByRole("button", { name: "Remo" }));
    const loading = picker().getByRole("button", { name: /^Remo/ });
    expect(within(loading).getByRole("status")).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(4900));
    expect(screen.getByRole("dialog")).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(200));
    expect(names()).toEqual(["Press", "Plancha", "Remo"]);
    expect(value("Peso", 1, "Remo")).toBe("");
  });

  it("adds nothing when it is closed while loading", async () => {
    let answer: (sheet: TrainingSheet) => void = () => {};
    respond(() => new Promise((resolve) => (answer = resolve)));
    open();
    fireEvent.click(button("Agregar ejercicio"));
    fireEvent.click(await result("Remo"));
    fireEvent.click(picker().getByRole("button", { name: "Cerrar" }));
    await act(async () => answer(rowSheet));
    expect(names()).toEqual(["Press", "Plancha"]);
  });

  it("creates an exercise that does not exist, in place of the search", async () => {
    vi.mocked(api.post).mockResolvedValue(exercise("new", "Jalón"));
    respond(async () => ({
      exerciseId: "new",
      equipmentId: null,
      byEquipment: [],
    }));
    open();
    fireEvent.click(button("Agregar ejercicio"));
    await result("Remo");
    fireEvent.change(picker().getByRole("searchbox"), {
      target: { value: "Jalón" },
    });
    fireEvent.click(await result('Crear "Jalón"...'));
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.queryByRole("searchbox")).toBeNull();
    fireEvent.click(await result("Crear y Seleccionar"));
    await waitFor(() => expect(names()).toEqual(["Press", "Plancha", "Jalón"]));
  });
});
