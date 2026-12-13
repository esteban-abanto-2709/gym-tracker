import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useWorkoutForm } from "./useWorkoutForm";
import { api } from "@/lib/api";
import { readPendingSets } from "@/lib/pendingSets";
import { queryWrapper } from "@/lib/queryTesting";
import type { Exercise, TrainingSheet } from "@/lib/types";

let searchParams = new URLSearchParams();

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, prefetch: vi.fn() }),
  useSearchParams: () => searchParams,
}));

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  api: { get: vi.fn(), post: vi.fn() },
}));

vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ user: { id: "u-1" } }),
}));

const get = vi.mocked(api.get);

const squat: Exercise = {
  id: "ex-squat",
  name: "Sentadilla",
  slug: "sentadilla",
};
const curl: Exercise = { id: "ex-curl", name: "Curl", slug: "curl" };
const exercises = [squat, curl];

const saveRepeat = (data: object) =>
  sessionStorage.setItem("gymtrack-last-set", JSON.stringify(data));

type LastSet = TrainingSheet["byEquipment"][number]["last"]["sets"][number];

const lastDone = (
  equipmentId: string | null,
  set: Partial<LastSet> = {},
): TrainingSheet => ({
  exerciseId: "",
  equipmentId,
  byEquipment: [
    {
      equipmentId,
      streak: null,
      suggestion: null,
      last: {
        date: "2026-12-06",
        sets: [
          {
            setType: "WORKING",
            step: null,
            weight: 60,
            reps: 8,
            durationSec: null,
            ...set,
          },
        ],
      },
      sessions: [],
    },
  ],
});

const inReps = lastDone(null, { weight: null });
const noHistory: TrainingSheet = {
  exerciseId: "",
  equipmentId: null,
  byEquipment: [],
};

const pending = () => {
  let resolve!: (sheet: TrainingSheet) => void;
  get.mockReturnValueOnce(new Promise((r) => (resolve = r)));
  return (sheet: TrainingSheet) => act(async () => resolve(sheet));
};

const open = () =>
  renderHook(() => useWorkoutForm(exercises, false), queryWrapper());

beforeEach(() => {
  searchParams = new URLSearchParams();
  get.mockReset().mockResolvedValue(noHistory);
});

describe("useWorkoutForm: repeating a set", () => {
  it("preloads exercise, weight, reps and measure with ?repeat=true", async () => {
    searchParams = new URLSearchParams("repeat=true");
    saveRepeat({
      exerciseId: "ex-squat",
      weight: "80",
      reps: "5",
      measure: "weight_reps",
    });

    const { result } = open();

    await waitFor(() => expect(result.current.selectedExercise).toEqual(squat));
    expect(result.current.weight).toBe("80");
    expect(result.current.reps).toBe("5");
    expect(result.current.measure).toBe("weight_reps");
  });

  it("repeats the set with its own equipment, not the one of the history", async () => {
    searchParams = new URLSearchParams("repeat=true");
    saveRepeat({
      exerciseId: "ex-squat",
      weight: "80",
      reps: "5",
      measure: "weight_reps",
      equipmentId: "maquina",
    });
    const answer = pending();
    const { result } = open();
    await answer(lastDone("barra"));
    expect(result.current.equipmentId).toBe("maquina");
  });

  it("repeats a timed set with its measure even if the history has another", async () => {
    searchParams = new URLSearchParams("repeat=true");
    saveRepeat({
      exerciseId: "ex-curl",
      weight: "",
      reps: "1",
      durationSec: "45",
      measure: "time",
    });
    const answer = pending();
    const { result } = open();
    await answer(lastDone("barra"));

    await waitFor(() => expect(result.current.selectedExercise).toEqual(curl));
    expect(result.current.seconds).toBe("45");
    expect(result.current.measure).toBe("time");
  });

  it("waits for the exercises to load before repeating", async () => {
    searchParams = new URLSearchParams("repeat=true");
    saveRepeat({ exerciseId: "ex-squat", weight: "80", reps: "5" });

    const { result, rerender } = renderHook(
      ({ list, loading }) => useWorkoutForm(list, loading),
      {
        initialProps: { list: [] as Exercise[], loading: true },
        wrapper: queryWrapper().wrapper,
      },
    );
    expect(result.current.selectedExercise).toBeNull();
    expect(result.current.weight).toBe("");

    rerender({ list: exercises, loading: false });

    await waitFor(() => expect(result.current.selectedExercise).toEqual(squat));
    expect(result.current.weight).toBe("80");
  });

  it("repeats only once: picking another exercise later does not go back", async () => {
    searchParams = new URLSearchParams("repeat=true");
    saveRepeat({ exerciseId: "ex-squat", weight: "80", reps: "5" });

    const { result, rerender } = open();
    await waitFor(() => expect(result.current.selectedExercise).toEqual(squat));

    act(() => result.current.setSelectedExercise(curl));
    rerender();

    expect(result.current.selectedExercise).toEqual(curl);
  });

  it("ignores the stored set without ?repeat=true", () => {
    saveRepeat({ exerciseId: "ex-squat", weight: "80", reps: "5" });

    const { result } = open();

    expect(result.current.selectedExercise).toBeNull();
    expect(result.current.weight).toBe("");
  });
});

describe("useWorkoutForm: picking an exercise", () => {
  it("proposes the equipment of the last set in the history", async () => {
    get.mockResolvedValue(lastDone("barra"));
    const { result } = open();
    act(() => result.current.setSelectedExercise(squat));
    await waitFor(() => expect(result.current.equipmentId).toBe("barra"));
    expect(get).toHaveBeenCalledWith(
      expect.stringContaining("/workouts/sheet?exerciseId=ex-squat"),
    );
  });

  it("has no equipment without history or when it does not load", async () => {
    const { result } = open();
    act(() => result.current.setSelectedExercise(squat));
    await waitFor(() => expect(get).toHaveBeenCalledTimes(1));
    expect(result.current.equipmentId).toBeNull();

    get.mockRejectedValue(new TypeError("Failed to fetch"));
    act(() => result.current.setSelectedExercise(curl));
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    expect(result.current.equipmentId).toBeNull();
  });

  it.each([["maquina"], [null]])(
    "the history does not override the equipment picked by hand (%s)",
    async (picked) => {
      const answer = pending();
      const { result } = open();
      act(() => result.current.setSelectedExercise(squat));
      act(() => result.current.setEquipmentId(picked));
      await answer(lastDone("barra"));
      expect(result.current.equipmentId).toBe(picked);
    },
  );

  it("a late answer does not reach the exercise picked afterwards", async () => {
    const answer = pending();
    const { result } = open();
    act(() => result.current.setSelectedExercise(squat));
    act(() => result.current.setSelectedExercise(curl));
    await answer(lastDone("barra", { weight: null }));
    expect(result.current.equipmentId).toBeNull();
    expect(result.current.measure).toBe("weight_reps");
  });

  it("has no equipment without an exercise", () => {
    const { result } = open();

    expect(result.current.equipmentId).toBeNull();
  });

  it("uses the measure of the last set", async () => {
    get.mockResolvedValue(inReps);

    const { result } = open();
    act(() => result.current.setSelectedExercise(curl));

    await waitFor(() => expect(result.current.measure).toBe("reps"));
  });

  it("the history does not override a measure the user already changed", async () => {
    const answer = pending();

    const { result } = open();
    act(() => result.current.setSelectedExercise(curl));
    act(() => result.current.changeMeasure("time"));
    await answer(inReps);

    expect(result.current.measure).toBe("time");
  });

  it("switching exercise goes back to weight and reps while the history loads", async () => {
    get.mockReturnValue(new Promise(() => {}));

    const { result } = open();
    act(() => result.current.setSelectedExercise(squat));
    act(() => result.current.changeMeasure("time"));
    act(() => result.current.setSelectedExercise(curl));

    expect(result.current.measure).toBe("weight_reps");
  });
});

describe("useWorkoutForm: saving a free set", () => {
  const submit = async () => {
    const { result } = open();
    act(() => result.current.setSelectedExercise(squat));
    act(() => {
      result.current.setWeight("60");
      result.current.setReps("8");
    });
    vi.mocked(api.post).mockResolvedValue(undefined);
    act(() =>
      result.current.handleSubmit({
        preventDefault: () => {},
      } as React.FormEvent<HTMLFormElement>),
    );
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    return vi.mocked(api.post).mock.calls.at(-1)?.[1] as Record<
      string,
      unknown
    >;
  };

  it("goes through the queue with a free session and its time", async () => {
    const body = await submit();
    expect(body).toMatchObject({
      exerciseId: "ex-squat",
      routineId: null,
      reps: 8,
      weight: 60,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
    expect(body.sessionId).toEqual(expect.any(String));
    expect(body.clientId).toEqual(expect.any(String));
  });

  it("does not queue a set with zero reps", () => {
    push.mockClear();
    const { result } = open();
    act(() => result.current.setSelectedExercise(squat));
    act(() => {
      result.current.setWeight("60");
      result.current.setReps("0");
    });
    expect(result.current.incomplete).toBe(true);
    act(() =>
      result.current.handleSubmit({
        preventDefault: () => {},
      } as React.FormEvent<HTMLFormElement>),
    );

    expect(readPendingSets()).toEqual([]);
    expect(push).not.toHaveBeenCalled();
  });

  it("two free sets in a row land in the same session", async () => {
    const first = await submit();
    const second = await submit();
    expect(second.sessionId).toBe(first.sessionId);
    expect(second.clientId).not.toBe(first.clientId);
  });
});
