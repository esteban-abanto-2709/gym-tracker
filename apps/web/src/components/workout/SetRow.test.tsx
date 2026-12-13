import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { renderWithIntl } from "@/i18n/testing";
import type { SessionSet } from "@/lib/daySession";
import { SetRow } from "./SetRow";

const WIDTH = 300;

const pending: SessionSet = {
  clientId: "c-1",
  setType: "WORKING",
  step: null,
  measure: "weight_reps",
  weight: 60,
  reps: 10,
  durationSec: null,
  targetReps: 8,
  targetRepsMax: 10,
  targetDurationSec: null,
  status: "pending",
  extra: false,
  last: { weight: 60, reps: 10, durationSec: null },
  performedAt: null,
  equipmentId: null,
};

const actions = {
  onAdvance: vi.fn(),
  onRetreat: vi.fn(),
  onEdit: vi.fn(),
  onEditEnd: vi.fn(),
  onToggleUnit: vi.fn(),
};

function renderRow(set: Partial<SessionSet> = {}, unit: "kg" | "lb" = "kg") {
  const { container } = renderWithIntl(
    <ul>
      <SetRow
        set={{ ...pending, ...set }}
        position={1}
        exercise="Press"
        unit={unit}
        current
        {...actions}
      />
    </ul>,
  );
  return container.querySelector<HTMLElement>(".touch-pan-y")!;
}

const pointer = (x: number, y = 0) => ({
  clientX: x,
  clientY: y,
  pointerId: 1,
  isPrimary: true,
  button: 0,
  pointerType: "touch",
});

function drag(row: HTMLElement, dx: number, dy = 0) {
  fireEvent.pointerDown(row, pointer(100));
  fireEvent.pointerMove(row, pointer(100 + dx / 2, dy / 2));
  fireEvent.pointerMove(row, pointer(100 + dx, dy));
}

function swipe(row: HTMLElement, dx: number) {
  drag(row, dx);
  fireEvent.pointerUp(row, pointer(100 + dx));
  act(() => vi.runAllTimers());
}

const weight = () => screen.getByRole("spinbutton", { name: /^Peso/ });
const reps = () => screen.getByRole("spinbutton", { name: /^Reps/ });
const tag = () => screen.getByRole("button", { name: /^(Marcar|Recuperar) / });

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(WIDTH);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("swiping", () => {
  it("to the right marks and to the left skips, past 22 % of the row", () => {
    const row = renderRow();
    swipe(row, 64);
    expect(actions.onAdvance).not.toHaveBeenCalled();
    expect(row.style.transform).toBe("");
    swipe(row, 68);
    expect(actions.onAdvance).toHaveBeenCalledTimes(1);
    swipe(row, -68);
    expect(actions.onRetreat).toHaveBeenCalledTimes(1);
  });

  it("never asks for more than 80 px", () => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(900);
    swipe(renderRow(), 81);
    expect(actions.onAdvance).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["pending", {}, "Hecha", "Saltar"],
    ["done", { status: "done" }, "Hecha", "Deshacer"],
    ["skipped", { status: "skipped" }, "Recuperar", "Saltar"],
    ["extra", { extra: true, last: null }, "Hecha", "Quitar"],
  ] as const)("shows the action under a %s row", (_, set, right, left) => {
    const row = renderRow(set);
    const under = () =>
      row.parentElement?.querySelector("div[aria-hidden]")?.textContent;
    drag(row, 40);
    expect(under()).toBe(right);
    fireEvent.pointerCancel(row, pointer(140));
    drag(row, -40);
    expect(under()).toBe(left);
  });

  it.each([
    ["done", 200],
    ["skipped", -200],
  ] as const)("a %s row resists at its end", (status, dx) => {
    const row = renderRow({ status });
    drag(row, dx);
    expect(row.style.transform).toBe(`translateX(${Math.sign(dx) * 14}px)`);
    fireEvent.pointerUp(row, pointer(100 + dx));
    act(() => vi.runAllTimers());
    expect(row.style.transform).toBe("");
    expect(actions.onAdvance).not.toHaveBeenCalled();
    expect(actions.onRetreat).not.toHaveBeenCalled();
  });

  it("leaves vertical drags to the scroll", () => {
    const row = renderRow();
    drag(row, 30, 60);
    fireEvent.pointerMove(row, pointer(300, 60));
    expect(row.style.transform).toBe("");
  });

  it("goes back to its place when the phone cancels the touch", () => {
    const row = renderRow();
    drag(row, 150);
    expect(row.style.transform).toBe("translateX(150px)");
    fireEvent.pointerCancel(row, pointer(250));
    act(() => vi.runAllTimers());
    expect(row.style.transform).toBe("");
    expect(actions.onAdvance).not.toHaveBeenCalled();
  });

  it("drops the focus, blocks the native drag and the click that follows", () => {
    const row = renderRow();
    weight().focus();
    drag(row, 100);
    expect(document.activeElement).toBe(document.body);
    expect(fireEvent.dragStart(weight())).toBe(false);
    fireEvent.pointerUp(row, pointer(200));
    fireEvent.click(tag(), { detail: 1 });
    act(() => vi.runAllTimers());
    expect(actions.onAdvance).toHaveBeenCalledTimes(1);
  });

  it("does not lose the mark when the screen closes mid-animation", () => {
    const row = renderRow();
    drag(row, 100);
    fireEvent.pointerUp(row, pointer(200));
    expect(actions.onAdvance).not.toHaveBeenCalled();
    cleanup();
    vi.runAllTimers();
    expect(actions.onAdvance).toHaveBeenCalledTimes(1);
  });

  it("does not slide with reduced motion", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const row = renderRow();
    drag(row, 100);
    fireEvent.pointerUp(row, pointer(200));
    expect(actions.onAdvance).toHaveBeenCalledTimes(1);
    expect(row.style.transform).toBe("");
    vi.unstubAllGlobals();
  });
});

describe("tapping the number", () => {
  it("moves a pending or skipped set forward and undoes a done one", () => {
    renderRow();
    fireEvent.click(tag());
    expect(actions.onAdvance).toHaveBeenCalledTimes(1);
  });

  it("undoes a done set", () => {
    renderRow({ status: "done" });
    expect(tag().getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(tag());
    expect(actions.onRetreat).toHaveBeenCalledTimes(1);
  });

  it("restores a skipped set", () => {
    renderRow({ status: "skipped" });
    expect(screen.getByText("saltada")).toBeTruthy();
    fireEvent.click(tag());
    expect(actions.onAdvance).toHaveBeenCalledTimes(1);
  });

  it("points at the missing value instead of marking", () => {
    const row = renderRow({ weight: null, last: null });
    fireEvent.click(tag());
    expect(actions.onAdvance).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(weight());
    expect(weight().getAttribute("aria-invalid")).toBe("true");
    expect(reps().getAttribute("aria-invalid")).toBe("false");

    weight().blur();
    swipe(row, 100);
    expect(actions.onAdvance).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(weight());
  });

  it("points at the reps when they are the missing ones", () => {
    renderRow({ reps: null });
    fireEvent.click(tag());
    expect(document.activeElement).toBe(reps());
  });

  it("labels ramp and warm-up sets", () => {
    renderRow({ setType: "RAMP", step: 1 });
    expect(tag().textContent).toBe("R1");
  });
});

describe("editing in the row", () => {
  it("reports each valid value and the end of the edit", () => {
    renderRow();
    fireEvent.change(weight(), { target: { value: "62.5" } });
    expect(actions.onEdit).toHaveBeenLastCalledWith({ weight: 62.5 });
    fireEvent.change(reps(), { target: { value: "0" } });
    expect(actions.onEdit).toHaveBeenLastCalledWith({ reps: null });
    fireEvent.blur(reps());
    expect(actions.onEditEnd).toHaveBeenCalledTimes(1);
  });

  it("shows and saves pounds but keeps kilos inside", () => {
    renderRow({ weight: 61.2 }, "lb");
    expect((weight() as HTMLInputElement).value).toBe("135");
    expect(screen.getByText("antes 132.5 × 10")).toBeTruthy();
    fireEvent.change(weight(), { target: { value: "145" } });
    expect(actions.onEdit).toHaveBeenLastCalledWith({ weight: 65.8 });
  });

  it("shows the value of the last time only when it changed", () => {
    renderRow({ reps: 9 });
    expect(screen.getByText("antes 60 × 10")).toBeTruthy();
  });

  it("changes the unit", () => {
    renderRow();
    fireEvent.click(screen.getByRole("button", { name: /^kg/ }));
    expect(actions.onToggleUnit).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/antes/)).toBeNull();
  });

  it("only asks for what the set measures", () => {
    renderRow({ measure: "time", weight: null, reps: null, durationSec: 40 });
    expect(screen.queryByRole("spinbutton")).toBeNull();
    const time = screen.getByRole("button", { name: /^Tiempo, .*0:40/ });
    fireEvent.click(time);
    fireEvent.click(screen.getByRole("button", { name: "Listo" }));
    expect(actions.onEdit).toHaveBeenLastCalledWith({ durationSec: 40 });
  });

  it("ignores touches that come from the duration sheet", () => {
    const row = renderRow({
      measure: "time",
      weight: null,
      reps: null,
      durationSec: 40,
    });
    fireEvent.click(screen.getByRole("button", { name: /^Tiempo/ }));
    const sheet = screen.getByRole("dialog");
    fireEvent.pointerDown(sheet, pointer(100));
    fireEvent.pointerMove(sheet, pointer(250));
    fireEvent.pointerUp(sheet, pointer(250));
    act(() => vi.runAllTimers());
    expect(row.style.transform).toBe("");
    expect(actions.onAdvance).not.toHaveBeenCalled();
  });
});

describe("without swiping", () => {
  it("a button skips a pending set or removes an added one", () => {
    renderRow();
    fireEvent.click(screen.getByRole("button", { name: /^Saltar/ }));
    expect(actions.onRetreat).toHaveBeenCalledTimes(1);
  });

  it("a button removes an added set", () => {
    renderRow({ extra: true });
    expect(screen.getByRole("button", { name: /^Quitar/ })).toBeTruthy();
  });

  it("a done set has no skip button", () => {
    renderRow({ status: "done" });
    expect(screen.queryByRole("button", { name: /^Saltar/ })).toBeNull();
  });
});
