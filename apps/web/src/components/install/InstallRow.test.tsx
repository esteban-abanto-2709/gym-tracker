import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithIntl } from "@/i18n/testing";
import { dismissInstall } from "@/lib/install";
import { InstallRow } from "./InstallRow";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const onIphone = () =>
  vi
    .spyOn(navigator, "userAgent", "get")
    .mockReturnValue(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1",
    );

it("keeps the steps after dismissing the card on Home", () => {
  onIphone();
  dismissInstall();
  renderWithIntl(<InstallRow />);
  fireEvent.click(screen.getByRole("button", { name: /Instala la app/ }));
  expect(screen.getByText("Agregar a Inicio")).toBeTruthy();
});

it("is hidden in the installed app", () => {
  onIphone();
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  renderWithIntl(<InstallRow />);
  expect(screen.queryByRole("button")).toBeNull();
});
