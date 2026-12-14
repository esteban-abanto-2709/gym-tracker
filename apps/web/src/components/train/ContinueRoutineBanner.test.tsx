import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithIntl } from "@/i18n/testing";
import {
  createDaySession,
  saveDaySession,
  SESSION_GAP_MS,
} from "@/lib/daySession";
import { ContinueRoutineBanner } from "./ContinueRoutineBanner";

vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ user: { id: "u-1" } }),
}));

const routine = {
  id: "r-upper",
  name: "Upper A",
  programId: null,
  createdAt: "2026-10-01T00:00:00Z",
  items: [],
};

const saveSession = (userId: string, startedAt = new Date()) =>
  saveDaySession({
    ...createDaySession(userId, routine, { routineId: routine.id, items: [] }),
    startedAt: startedAt.toISOString(),
  });

const expectHidden = () =>
  expect(renderWithIntl(<ContinueRoutineBanner />).container.innerHTML).toBe(
    "",
  );

describe("ContinueRoutineBanner", () => {
  it("is hidden without a routine in progress", expectHidden);

  it("opens the routine in progress", () => {
    saveSession("u-1");
    renderWithIntl(<ContinueRoutineBanner />);
    expect(screen.getByText("En curso · Upper A")).toBeTruthy();
    expect(screen.getByRole("link").getAttribute("href")).toBe(
      "/workout/r-upper",
    );
  });

  it("is hidden with the session of another account", () => {
    saveSession("u-2");
    expectHidden();
  });

  it("is hidden after 3 hours without sets", () => {
    saveSession("u-1", new Date(Date.now() - SESSION_GAP_MS - 60_000));
    expectHidden();
  });
});
