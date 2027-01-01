import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { ApiError, api } from "@/lib/api";
import {
  addSet,
  advanceSet,
  createDaySession,
  readDaySession,
  saveDaySession,
  type DaySession,
} from "@/lib/daySession";
import {
  discardPendingSets,
  discardRejectedSets,
  readPendingSets,
  readRejectedSets,
} from "@/lib/pendingSets";
import { queryWrapper } from "@/lib/queryTesting";
import type { Routine, RoutineSheet } from "@/lib/types";
import { trackAction } from "@/lib/usage";
import { WorkoutStart } from "./WorkoutStart";

const replace = vi.fn();

vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react");
  const listeners = new Set<() => void>();
  const native = window.history.replaceState.bind(window.history);
  window.history.replaceState = (...args) => {
    native(...args);
    listeners.forEach((listener) => listener());
  };
  return {
    useRouter: () => ({ replace }),
    useSearchParams: () =>
      new URLSearchParams(
        useSyncExternalStore(
          (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
          },
          () => window.location.search,
        ),
      ),
  };
});
vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ user: { id: "u-1" } }),
}));
vi.mock("@/lib/usage", () => ({ trackAction: vi.fn() }));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  api: { get: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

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
      blocks: [{ kind: "weight_reps", sets: 3, reps: 8, repsMax: 10 }],
    },
    {
      exerciseId: "dips",
      exercise: { id: "dips", name: "Fondos" },
      equipmentId: null,
      position: 1,
      blocks: [{ kind: "reps", sets: 1, reps: 8, repsMax: null }],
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
        {
          equipmentId: "barra",
          streak: 0,
          suggestion: null,
          last: {
            date: "2026-12-06",
            sets: [10, 9, 8].map((reps) => ({
              setType: "WORKING",
              step: null,
              weight: 60,
              reps,
              durationSec: null,
            })),
          },
          sessions: [],
        },
      ],
    },
    { position: 1, exerciseId: "dips", equipmentId: null, byEquipment: [] },
  ],
};

const respond = () =>
  vi.mocked(api.get).mockImplementation(async (url) => {
    if (url.startsWith("/sessions"))
      return { sessions: [], next: null, first: null, total: 47 };
    if (!url.startsWith("/routines")) return [];
    return url.includes("/sheet") ? sheet : routine;
  });

const expectNoRoutineRequest = () =>
  expect(api.get).not.toHaveBeenCalledWith(
    expect.stringContaining("/routines"),
  );

function open(routineId = "r-1") {
  const { wrapper } = queryWrapper();
  return render(<WorkoutStart routineId={routineId} />, { wrapper });
}

function resume(change: (session: DaySession) => DaySession = (s) => s) {
  const fresh = createDaySession("u-1", routine, sheet);
  saveDaySession(fresh);
  const session = change(fresh);
  if (session !== fresh) saveDaySession(session, fresh);
  open();
  return session;
}

const everyDone = (session: DaySession) =>
  session.exercises
    .flatMap((exercise) => exercise.sets)
    .reduce((day, set) => advanceSet(day, set.clientId), session);

const button = (name: RegExp | string) => screen.getByRole("button", { name });
const mark = (set: number, exercise = "Press") =>
  button(`Marcar ${exercise}, Serie ${set}`);
const field = (what: string, set: number, exercise = "Press") =>
  screen.getByRole<HTMLInputElement>("spinbutton", {
    name: new RegExp(`^${what}.*${exercise}, Serie ${set}$`),
  });
const type = (input: HTMLInputElement, value: string) =>
  fireEvent.change(input, { target: { value } });

beforeEach(() => {
  replace.mockReset();
  vi.mocked(api.get).mockReset().mockResolvedValue([]);
  vi.mocked(api.put).mockReset().mockResolvedValue(undefined);
  vi.mocked(api.delete).mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  discardPendingSets();
  discardRejectedSets();
  window.history.replaceState(null, "", "/");
});

describe("opening a routine", () => {
  it("builds the day from the routine and its sheet and keeps it", async () => {
    respond();
    open();

    expect(
      await screen.findByRole("heading", { name: "Upper A" }),
    ).toBeTruthy();
    expect(screen.getByText("Barra · 3 × 8–10")).toBeTruthy();
    expect([1, 2, 3].map((set) => field("Reps", set).value)).toEqual([
      "10",
      "9",
      "8",
    ]);
    expect(screen.getByText("0/4")).toBeTruthy();
    expect(readDaySession("u-1")?.routineId).toBe("r-1");
    expect(vi.mocked(trackAction).mock.calls).toEqual([["workout_started"]]);
  });

  it("resumes the session without asking the API", () => {
    resume((session) =>
      advanceSet(session, session.exercises[0].sets[0].clientId),
    );
    expect(screen.getByText("1/4")).toBeTruthy();
    expect(mark(1).getAttribute("aria-pressed")).toBe("true");
    expectNoRoutineRequest();
  });

  it("asks which routine to follow when another one is in progress", async () => {
    saveDaySession({
      ...createDaySession("u-1", routine, sheet),
      routineId: "r-9",
      routineName: "Pierna",
    });
    respond();
    open();

    expect(screen.getByRole("alertdialog")).toBeTruthy();
    fireEvent.click(button("Seguir con Pierna"));
    expect(replace).toHaveBeenCalledWith("/workout/r-9");
    expectNoRoutineRequest();

    fireEvent.click(button("Empezar esta"));
    expect(
      await screen.findByRole("heading", { name: "Upper A" }),
    ).toBeTruthy();
    expect(readDaySession("u-1")?.routineId).toBe("r-1");
  });

  it("offers to retry when it does not load", async () => {
    vi.mocked(api.get).mockRejectedValue(new TypeError("Failed to fetch"));
    open();
    const retry = await screen.findByRole("button", { name: "Reintentar" });
    respond();
    fireEvent.click(retry);
    expect(
      await screen.findByRole("heading", { name: "Upper A" }),
    ).toBeTruthy();
  });

  it("says so when the routine does not exist", async () => {
    vi.mocked(api.get).mockRejectedValue(new ApiError("Not found", 404));
    open();
    expect(await screen.findByText("No hay una rutina activa")).toBeTruthy();
    expect(readDaySession("u-1")).toBeNull();
  });
});

describe("training", () => {
  it("marks, undoes and sends each set", async () => {
    resume();
    expect(screen.getByText("Desliza a la derecha para marcar")).toBeTruthy();
    fireEvent.click(mark(2));
    expect(screen.getByText("1/4")).toBeTruthy();
    expect(screen.queryByText("Desliza a la derecha para marcar")).toBeNull();
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));

    fireEvent.click(mark(2));
    expect(screen.getByText("0/4")).toBeTruthy();
    await waitFor(() => expect(api.delete).toHaveBeenCalledTimes(1));
    expect(readPendingSets()).toEqual([]);
  });

  it("copies an edited weight to the next pending sets", () => {
    resume();
    type(field("Peso", 1), "6");
    type(field("Peso", 1), "");
    type(field("Peso", 1), "65");
    expect([2, 3].map((set) => field("Peso", set).value)).toEqual(["65", "65"]);
    expect(screen.getAllByText(/^antes 60 × /)).toHaveLength(3);
  });

  it("sends a fixed done set, and goes back to the last valid value", async () => {
    resume();
    fireEvent.click(mark(1));
    type(field("Reps", 1), "8");
    fireEvent.blur(field("Reps", 1));
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(2));
    expect(vi.mocked(api.put).mock.lastCall?.[1]).toMatchObject({ reps: 8 });

    type(field("Reps", 1), "1");
    type(field("Reps", 1), "");
    expect(field("Reps", 1).value).toBe("");
    fireEvent.blur(field("Reps", 1));
    expect(field("Reps", 1).value).toBe("8");
    await waitFor(() => expect(readPendingSets()).toEqual([]));
    expect(vi.mocked(api.put).mock.lastCall?.[1]).toMatchObject({ reps: 8 });
  });

  it("remembers the unit of the exercise", () => {
    resume();
    fireEvent.click(button(/^kg.*Serie 1$/));
    expect(field("Peso", 2).value).toBe("132.5");
    expect(localStorage.getItem("gymtrack-unit-by-exercise")).toBe(
      '{"press":"lb"}',
    );
  });

  it("adds a set at the end of the exercise", () => {
    resume();
    fireEvent.click(button("Agregar serie, Press"));
    expect(field("Reps", 4).value).toBe("8");
    expect(screen.getByText("0/5")).toBeTruthy();
    fireEvent.click(button("Quitar, Press, Serie 4"));
    expect(screen.getByText("0/4")).toBeTruthy();
  });

  it("folds an exercise skipped whole until it is restored", () => {
    resume();
    fireEvent.click(button("Saltar, Fondos, Serie 1"));
    const section = screen.getByRole("region", { name: "Fondos" });
    expect(within(section).getByText("Saltado hoy")).toBeTruthy();
    expect(screen.getByText("0/3")).toBeTruthy();
    fireEvent.click(within(section).getByRole("button", { name: "Recuperar" }));
    expect(mark(1, "Fondos")).toBeTruthy();
  });
});

describe("the exercise menu and its streak", () => {
  const options = (exercise: string) => button(`Opciones, ${exercise}`);
  const items = () =>
    screen.getAllByRole("menuitem").map((item) => item.textContent);

  it("skips the exercise today and hides the option once nothing is left", () => {
    resume((session) =>
      advanceSet(session, session.exercises[1].sets[0].clientId),
    );
    fireEvent.click(options("Fondos"));
    expect(items()).toEqual([
      "Ver en TikTok",
      "Cambiar equipo",
      "Reemplazar ejercicio",
    ]);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });

    fireEvent.click(options("Press"));
    expect(items()).toEqual([
      "Ver en TikTok",
      "Cambiar equipo",
      "Reemplazar ejercicio",
      "Saltar hoy",
    ]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Saltar hoy" }));
    expect(screen.getByText("Saltado hoy")).toBeTruthy();
    expect(screen.getByText("1/1")).toBeTruthy();
  });

  it("finishes an exercise halfway and keeps what is done", () => {
    resume();
    fireEvent.click(mark(1));
    fireEvent.click(options("Press"));
    fireEvent.click(screen.getByRole("menuitem", { name: "Terminar aquí" }));
    expect(screen.getAllByText("saltada")).toHaveLength(2);
    expect(screen.getByText("1/2")).toBeTruthy();
  });

  it("opens TikTok with the name of the exercise", () => {
    const openWindow = vi.spyOn(window, "open").mockReturnValue(null);
    resume();
    fireEvent.click(options("Press"));
    fireEvent.click(screen.getByRole("menuitem", { name: "Ver en TikTok" }));
    expect(openWindow.mock.lastCall?.[0]).toContain("q=Press");
  });

  const withStreak = (streak: number | null): RoutineSheet => ({
    ...sheet,
    items: [
      {
        ...sheet.items[0],
        byEquipment: [
          {
            ...sheet.items[0].byEquipment[0],
            streak,
            suggestion: "up",
            sessions: [
              {
                date: "2026-12-06",
                free: false,
                equipmentId: "barra",
                equipment: "Barra",
                sets: [10, 10, 10].map((reps) => ({
                  weight: 60,
                  reps,
                  durationSec: null,
                })),
              },
            ],
          },
        ],
      },
      sheet.items[1],
    ],
  });

  it("opens the history from the streak without asking the API", () => {
    saveDaySession(createDaySession("u-1", routine, withStreak(2)));
    open();
    fireEvent.click(button("Racha 2, ver historial del ejercicio"));
    const history = screen.getByRole("dialog", { name: "Historial · 2" });
    expect(within(history).getByText("60 kg × 10 · 10 · 10")).toBeTruthy();
    expect(within(history).getByText("Meta 3 × 8-10")).toBeTruthy();
    expectNoRoutineRequest();
  });

  it("has no badge without a streak", () => {
    saveDaySession(createDaySession("u-1", routine, withStreak(null)));
    open();
    expect(screen.queryByRole("button", { name: /^Racha/ })).toBeNull();
  });
});

describe("finishing", () => {
  const summary = async () => {
    await screen.findByRole("link", { name: "Listo" });
    const next = screen.queryByRole("button", { name: "Siguiente" });
    if (next) fireEvent.click(next);
  };
  const summaryRows = () =>
    screen
      .getAllByRole("heading", { level: 2 })
      .map((name) => name.closest("li")?.textContent);

  it("shows what was done and forgets the session when everything is sent", async () => {
    const { sessionId } = resume(everyDone);
    fireEvent.click(button("Terminar"));
    await summary();
    expect(summaryRows()).toEqual(["Press1 min", "Fondos<1 min"]);
    expect(
      screen.getByRole("link", { name: "Listo" }).getAttribute("href"),
    ).toBe("/");
    expect(window.location.search).toBe(`?done=${sessionId}`);
    expect(replace).not.toHaveBeenCalled();
    expect(readDaySession("u-1")).toBeNull();
    expect(api.put).toHaveBeenCalledTimes(4);
    expect(vi.mocked(trackAction).mock.calls).toEqual([
      ["workout_finished"],
      ["summary_viewed"],
    ]);
  });

  it("opens with the training week and goes back and forth by hand", async () => {
    respond();
    resume(everyDone);
    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith(
        expect.stringContaining("/sessions"),
      ),
    );
    await act(async () => {});
    fireEvent.click(button("Terminar"));
    expect(await screen.findByText("48")).toBeTruthy();
    expect(screen.getByText("Entrenos")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Listo" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Anterior" })).toBeNull();

    fireEvent.click(button("Siguiente"));
    expect(summaryRows()).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Siguiente" })).toBeNull();

    fireEvent.click(button("Anterior"));
    expect(screen.getByText("48")).toBeTruthy();
  });

  it("celebrates the weight and the reps that went up, each in its scene", async () => {
    const last = (reps: number, weight: number | null) => ({
      equipmentId: null,
      streak: null,
      suggestion: null,
      last: {
        date: "2026-12-06",
        sets: [
          {
            setType: "WORKING" as const,
            step: null,
            weight,
            reps,
            durationSec: null,
          },
        ],
      },
      sessions: [],
    });
    const fresh = createDaySession("u-1", routine, sheet);
    const [press, dips] = fresh.exercises;
    const improve = (
      exercise: typeof press,
      set: Partial<(typeof press.sets)[number]>,
      before: ReturnType<typeof last>,
    ) => ({
      ...exercise,
      equipmentId: null,
      sheet: {
        exerciseId: exercise.exerciseId,
        equipmentId: null,
        byEquipment: [before],
      },
      sets: [{ ...exercise.sets[0], ...set }],
    });
    saveDaySession(
      everyDone({
        ...fresh,
        exercises: [
          improve(press, { weight: 62.5, reps: 8 }, last(8, 60)),
          improve(dips, { weight: null, reps: 10 }, last(8, null)),
        ],
      }),
    );
    open();
    fireEvent.click(button("Terminar"));
    expect(await screen.findByText("+2.5")).toBeTruthy();
    expect(screen.queryByText("Fondos")).toBeNull();

    fireEvent.click(button("Siguiente"));
    expect(screen.queryByText("Press")).toBeNull();
    expect(await screen.findByText("9")).toBeTruthy();
    expect(await screen.findByText("+2")).toBeTruthy();

    fireEvent.click(button("Siguiente"));
    expect(summaryRows()).toEqual(["Press+2.5 kg1 min", "Fondos+2 reps<1 min"]);
  });

  it("skips the week when the history never loaded", async () => {
    vi.mocked(api.get).mockRejectedValue(new TypeError("Failed to fetch"));
    resume(everyDone);
    fireEvent.click(button("Terminar"));
    await screen.findByRole("link", { name: "Listo" });
    expect(summaryRows()).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Siguiente" })).toBeNull();
  });

  it("asks first when there are sets left", async () => {
    resume((session) =>
      advanceSet(addSet(session, 0), session.exercises[0].sets[0].clientId),
    );
    fireEvent.click(button("Terminar"));
    const dialog = screen.getByRole("alertdialog", { name: "¿Terminar así?" });
    expect(within(dialog).getByText("Te faltan 4 series")).toBeTruthy();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Seguir entrenando" }),
    );
    expect(replace).not.toHaveBeenCalled();

    fireEvent.click(button("Terminar"));
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Terminar",
      }),
    );
    await summary();
    expect(summaryRows()).toEqual(["Press1 min"]);
  });

  it("goes straight to Home when nothing was done", async () => {
    resume();
    fireEvent.click(button("Terminar"));
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Terminar",
      }),
    );
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    expect(readDaySession("u-1")).toBeNull();
    expect(window.location.search).toBe("");
    expect(trackAction).not.toHaveBeenCalled();
  });

  it("goes Home when the summary in the address is no longer kept", async () => {
    window.history.replaceState(null, "", "/workout/r-1?done=old");
    open();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    expectNoRoutineRequest();
  });

  it("without signal it can leave and keeps every set in the queue", async () => {
    vi.mocked(api.put).mockRejectedValue(new TypeError("Failed to fetch"));
    resume(everyDone);
    fireEvent.click(button("Terminar"));
    expect(await screen.findByText("4 series sin guardar")).toBeTruthy();

    fireEvent.click(button("Salir y enviar después"));
    await summary();
    expect(summaryRows()).toHaveLength(2);
    expect(readPendingSets()).toHaveLength(4);
    expect(readDaySession("u-1")).toBeNull();
  });

  it("retries and leaves once the sets are sent", async () => {
    vi.mocked(api.put).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    resume(everyDone);
    fireEvent.click(button("Terminar"));
    fireEvent.click(await screen.findByRole("button", { name: "Reintentar" }));
    await summary();
    expect(readPendingSets()).toEqual([]);
  });

  it("does not leave on its own after going back to train while sending", async () => {
    let answer = () => {};
    vi.mocked(api.put).mockImplementation(
      () => new Promise<void>((resolve) => (answer = resolve)) as never,
    );
    resume((session) =>
      advanceSet(
        { ...session, exercises: session.exercises.slice(1) },
        session.exercises[1].sets[0].clientId,
      ),
    );
    fireEvent.click(button("Terminar"));
    fireEvent.click(button("Seguir entrenando"));
    await act(async () => answer());
    expect(readPendingSets()).toEqual([]);
    expect(readDaySession("u-1")).not.toBeNull();
    expect(window.location.search).toBe("");
  });

  it("shows the sets the server rejected", async () => {
    vi.mocked(api.put).mockRejectedValueOnce(new ApiError("Bad reps", 400));
    resume(everyDone);
    fireEvent.click(button("Terminar"));
    expect(await screen.findByText("1 serie no se guardó")).toBeTruthy();
    expect(window.location.search).toBe("");
    fireEvent.click(button("Borrar y salir"));
    await summary();
    expect(screen.getByText("3 series")).toBeTruthy();
    expect(readRejectedSets()).toEqual([]);
  });
});
