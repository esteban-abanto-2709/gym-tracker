import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen } from "@testing-library/react";
import { renderWithIntl } from "@/i18n/testing";
import { InstallOffer } from "./InstallOffer";

const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)";
const SAFARI = `${IOS} AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1`;
const IOS_CHROME = `${IOS} AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`;
const ANDROID =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";

const browser = (userAgent: string) =>
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);

const offer = () => screen.queryByRole("dialog", { name: "Instala la app" });

beforeEach(() => {
  browser(SAFARI);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("InstallOffer", () => {
  it("opens on its own with the Safari steps on an iPhone", () => {
    renderWithIntl(<InstallOffer />);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("Agregar a Inicio")).toBeTruthy();
    expect(screen.getByText("Abrir como app web")).toBeTruthy();
  });

  it("shows other steps in Chrome on an iPhone", () => {
    browser(IOS_CHROME);
    renderWithIntl(<InstallOffer />);
    expect(screen.getByText("Agregar a Inicio")).toBeTruthy();
    expect(screen.queryByText("Abrir como app web")).toBeNull();
  });

  it("swaps the steps for one button once Android offers it", async () => {
    browser(ANDROID);
    renderWithIntl(<InstallOffer />);
    expect(screen.getByText("Agregar a la pantalla principal")).toBeTruthy();

    const prompt = vi.fn().mockResolvedValue({ outcome: "dismissed" });
    act(() => {
      window.dispatchEvent(
        Object.assign(new Event("beforeinstallprompt"), { prompt }),
      );
    });
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Instalar" }));
    });
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });

  it("stays closed for the rest of the visit and returns on the next one", () => {
    const first = renderWithIntl(<InstallOffer />);
    fireEvent.click(
      screen.getByRole("button", { name: "Seguir en el navegador" }),
    );
    expect(offer()).toBeNull();
    first.unmount();

    const sameVisit = renderWithIntl(<InstallOffer />);
    expect(offer()).toBeNull();
    sameVisit.unmount();

    sessionStorage.clear();
    renderWithIntl(<InstallOffer />);
    expect(offer()).toBeTruthy();
  });

  it("opens the steps again from the card after closing", () => {
    renderWithIntl(<InstallOffer />);
    const stay = () =>
      screen.getByRole("button", { name: "Seguir en el navegador" });
    fireEvent.click(stay());
    fireEvent.click(screen.getByRole("button", { name: /Instala la app/ }));
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    fireEvent.click(stay());
    expect(offer()).toBeNull();
  });

  it("is hidden in the installed app", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const { container } = renderWithIntl(<InstallOffer />);
    expect(container.innerHTML).toBe("");
    expect(offer()).toBeNull();
  });

  it("is hidden on a computer", () => {
    browser("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0.0.0");
    const { container } = renderWithIntl(<InstallOffer />);
    expect(container.innerHTML).toBe("");
    expect(offer()).toBeNull();
  });
});
