import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen } from "@testing-library/react";
import { renderWithIntl } from "@/i18n/testing";
import { createDaySession, saveDaySession } from "@/lib/daySession";
import { InstallCard } from "./InstallCard";

vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ user: { id: "u-1" } }),
}));

const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)";
const SAFARI = `${IOS} AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1`;
const IOS_CHROME = `${IOS} AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`;
const ANDROID =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";

const browser = (userAgent: string) =>
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);

const card = () => screen.queryByRole("region", { name: "Instala la app" });
const openSteps = () =>
  fireEvent.click(screen.getByRole("button", { name: "Ver cómo" }));

beforeEach(() => {
  browser(SAFARI);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("InstallCard", () => {
  it("shows the Safari steps on an iPhone", () => {
    renderWithIntl(<InstallCard />);
    openSteps();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("Agregar a Inicio")).toBeTruthy();
    expect(screen.getByText("Abrir como app web")).toBeTruthy();
    expect(screen.getByText(/entrar con tu cuenta otra vez/)).toBeTruthy();
  });

  it("shows other steps in Chrome on an iPhone", () => {
    browser(IOS_CHROME);
    renderWithIntl(<InstallCard />);
    openSteps();
    expect(screen.getByText("Agregar a Inicio")).toBeTruthy();
    expect(screen.queryByText("Abrir como app web")).toBeNull();
  });

  it("explains the browser menu on Android without an install prompt", () => {
    browser(ANDROID);
    renderWithIntl(<InstallCard />);
    openSteps();
    expect(screen.getByText("Agregar a la pantalla principal")).toBeTruthy();
    expect(screen.queryByText(/entrar con tu cuenta otra vez/)).toBeNull();
  });

  it("installs with one tap where the browser offers it", async () => {
    browser(ANDROID);
    renderWithIntl(<InstallCard />);
    const prompt = vi.fn().mockResolvedValue({ outcome: "dismissed" });
    act(() => {
      window.dispatchEvent(
        Object.assign(new Event("beforeinstallprompt"), { prompt }),
      );
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Instalar" }));
    });
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Ver cómo" })).toBeTruthy();
  });

  it("doesn't come back once dismissed", () => {
    const { unmount } = renderWithIntl(<InstallCard />);
    fireEvent.click(screen.getByRole("button", { name: "No mostrar más" }));
    expect(card()).toBeNull();
    unmount();
    renderWithIntl(<InstallCard />);
    expect(card()).toBeNull();
  });

  it("is hidden in the installed app", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    renderWithIntl(<InstallCard />);
    expect(card()).toBeNull();
  });

  it("is hidden on a computer", () => {
    browser("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0.0.0");
    renderWithIntl(<InstallCard />);
    expect(card()).toBeNull();
  });

  it("is hidden with a workout in progress", () => {
    const routine = {
      id: "r-upper",
      name: "Upper A",
      programId: null,
      createdAt: "2026-10-01T00:00:00Z",
      items: [],
    };
    saveDaySession(
      createDaySession("u-1", routine, { routineId: routine.id, items: [] }),
    );
    renderWithIntl(<InstallCard />);
    expect(card()).toBeNull();
  });
});
