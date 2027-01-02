import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { api } from "@/lib/api";
import { lastDays } from "@/lib/dateRange";
import { queryWrapper } from "@/lib/queryTesting";
import type { ExerciseProgress } from "@/lib/types";
import { ProgressList } from "./ProgressList";

let search = "";
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(search),
  usePathname: () => "/progress",
}));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  api: { get: vi.fn() },
}));
vi.mock("@/lib/notify", () => ({ notifyError: vi.fn() }));

const progress = (name: string, values: number[]): ExerciseProgress => ({
  exercise: { id: name, name },
  equipment: null,
  measure: "weight_reps",
  sessions: values.length,
  avgWeight: 60,
  avgReps: 9,
  avgDurationSec: null,
  points: values.map((value, i) => ({
    at: `2026-10-0${i + 1}T15:00:00Z`,
    value,
    weight: 60,
    reps: 9,
  })),
});

const show = () => render(<ProgressList />, queryWrapper());

describe("ProgressList", () => {
  beforeEach(() => {
    search = "";
    vi.mocked(api.get).mockReset();
  });

  it("says how much each exercise went up or down", async () => {
    vi.mocked(api.get).mockResolvedValue({
      first: "2026-10-01T15:00:00Z",
      exercises: [
        progress("Press", [76, 85.5]),
        progress("Remo", [80, 77]),
        progress("Curl", [20, 20]),
        progress("Fondos", [30]),
      ],
    });
    show();

    expect(await screen.findByText("Subiste 9.5 kg")).toBeTruthy();
    expect(screen.getByText("Bajaste 3 kg")).toBeTruthy();
    expect(screen.getAllByText("Igual").length).toBeGreaterThan(0);
    expect(screen.getByText("1 sesión")).toBeTruthy();
  });

  it("starts at the last 90 days and follows the dates of the address", async () => {
    vi.mocked(api.get).mockResolvedValue({ first: null, exercises: [] });
    const { unmount } = show();
    await screen.findByText("Sin series en estas fechas.");
    expect(screen.getByLabelText<HTMLInputElement>("Desde").value).toBe(
      lastDays(90).from,
    );
    unmount();

    search = "from=2026-08-01&to=2026-09-01";
    show();
    expect(screen.getByLabelText<HTMLInputElement>("Desde").value).toBe(
      "2026-08-01",
    );
  });

  it("can retry when it fails to load", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(new Error("Request failed"));
    vi.mocked(api.get).mockResolvedValue({
      first: null,
      exercises: [progress("Press", [76, 85.5])],
    });
    show();

    fireEvent.click(await screen.findByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Press")).toBeTruthy();
  });
});
