import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useWorkoutForm } from "./useWorkoutForm";
import { IntlWrapper } from "@/i18n/testing";
import { api } from "@/lib/api";
import { readPendingSets } from "@/lib/pendingSets";
import type { Exercise } from "@/lib/types";

let searchParams = new URLSearchParams();

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, prefetch: vi.fn() }),
  useSearchParams: () => searchParams,
}));

vi.mock("@/lib/api", () => ({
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

const rememberEquipment = (map: Record<string, string>) =>
  localStorage.setItem("gymtrack-equipment-by-exercise", JSON.stringify(map));

beforeEach(() => {
  searchParams = new URLSearchParams();
  get.mockResolvedValue({ lastMeasure: null });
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

    const { result } = renderHook(() => useWorkoutForm(exercises, false), {
      wrapper: IntlWrapper,
    });

    await waitFor(() => expect(result.current.selectedExercise).toEqual(squat));
    expect(result.current.weight).toBe("80");
    expect(result.current.reps).toBe("5");
    expect(result.current.measure).toBe("weight_reps");
  });

  it("repeats a timed set with its measure even if the API suggests another", async () => {
    searchParams = new URLSearchParams("repeat=true");
    saveRepeat({
      exerciseId: "ex-curl",
      weight: "",
      reps: "1",
      durationSec: "45",
      measure: "time",
    });
    get.mockResolvedValue({ lastMeasure: "weight_reps" });

    const { result } = renderHook(() => useWorkoutForm(exercises, false), {
      wrapper: IntlWrapper,
    });

    await waitFor(() => expect(result.current.selectedExercise).toEqual(curl));
    expect(result.current.seconds).toBe("45");
    expect(result.current.measure).toBe("time");
    expect(get).not.toHaveBeenCalled();
  });

  it("waits for the exercises to load before repeating", async () => {
    searchParams = new URLSearchParams("repeat=true");
    saveRepeat({ exerciseId: "ex-squat", weight: "80", reps: "5" });

    const { result, rerender } = renderHook(
      ({ list, loading }) => useWorkoutForm(list, loading),
      {
        initialProps: { list: [] as Exercise[], loading: true },
        wrapper: IntlWrapper,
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

    const { result, rerender } = renderHook(
      () => useWorkoutForm(exercises, false),
      {
        wrapper: IntlWrapper,
      },
    );
    await waitFor(() => expect(result.current.selectedExercise).toEqual(squat));

    act(() => result.current.setSelectedExercise(curl));
    rerender();

    expect(result.current.selectedExercise).toEqual(curl);
  });

  it("ignores the stored set without ?repeat=true", () => {
    saveRepeat({ exerciseId: "ex-squat", weight: "80", reps: "5" });

    const { result } = renderHook(() => useWorkoutForm(exercises, false), {
      wrapper: IntlWrapper,
    });

    expect(result.current.selectedExercise).toBeNull();
    expect(result.current.weight).toBe("");
  });
});

describe("useWorkoutForm: picking an exercise", () => {
  it("takes the last equipment used for that exercise", async () => {
    rememberEquipment({ "ex-squat": "eq-rack" });

    const { result } = renderHook(() => useWorkoutForm(exercises, false), {
      wrapper: IntlWrapper,
    });
    act(() => result.current.setSelectedExercise(squat));

    await waitFor(() => expect(result.current.equipmentId).toBe("eq-rack"));
  });

  it("has no equipment without an exercise", () => {
    const { result } = renderHook(() => useWorkoutForm(exercises, false), {
      wrapper: IntlWrapper,
    });

    expect(result.current.equipmentId).toBeNull();
  });

  it("uses the last measure the API returns", async () => {
    get.mockResolvedValue({ lastMeasure: "reps" });

    const { result } = renderHook(() => useWorkoutForm(exercises, false), {
      wrapper: IntlWrapper,
    });
    act(() => result.current.setSelectedExercise(curl));

    await waitFor(() => expect(result.current.measure).toBe("reps"));
  });

  it("the API does not override a measure the user already changed", async () => {
    let resolve!: (value: { lastMeasure: string }) => void;
    get.mockReturnValue(new Promise((r) => (resolve = r)));

    const { result } = renderHook(() => useWorkoutForm(exercises, false), {
      wrapper: IntlWrapper,
    });
    act(() => result.current.setSelectedExercise(curl));
    act(() => result.current.changeMeasure("time"));
    await act(async () => resolve({ lastMeasure: "reps" }));

    expect(result.current.measure).toBe("time");
  });

  it("switching exercise goes back to weight and reps while the API responds", async () => {
    get.mockReturnValue(new Promise(() => {}));

    const { result } = renderHook(() => useWorkoutForm(exercises, false), {
      wrapper: IntlWrapper,
    });
    act(() => result.current.setSelectedExercise(squat));
    act(() => result.current.changeMeasure("time"));
    act(() => result.current.setSelectedExercise(curl));

    expect(result.current.measure).toBe("weight_reps");
  });
});

describe("useWorkoutForm: saving a free set", () => {
  const submit = async () => {
    const { result } = renderHook(() => useWorkoutForm(exercises, false), {
      wrapper: IntlWrapper,
    });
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
    const { result } = renderHook(() => useWorkoutForm(exercises, false), {
      wrapper: IntlWrapper,
    });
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
