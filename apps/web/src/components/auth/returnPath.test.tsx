import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithIntl } from "@/i18n/testing";
import LoginPage from "@/app/login/page";
import RegisterPage from "@/app/register/page";

let searchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({ useSearchParams: () => searchParams }));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({}) }));
vi.mock("./GoogleButton", () => ({ GoogleButton: () => null }));

const hrefs = () =>
  screen.getAllByRole("link").map((link) => link.getAttribute("href"));

beforeEach(() => {
  searchParams = new URLSearchParams();
});

describe.each([
  ["login", LoginPage, "/register"],
  ["register", RegisterPage, "/login"],
])("%s page", (_, Page, other) => {
  it("keeps the return path when switching to the other page", () => {
    searchParams = new URLSearchParams({ next: "/explore/routines/push?a=b" });
    renderWithIntl(<Page />);

    expect(hrefs()).toContain(
      `${other}?next=%2Fexplore%2Froutines%2Fpush%3Fa%3Db`,
    );
  });

  it("links to the plain page when there is no return path", () => {
    renderWithIntl(<Page />);

    expect(hrefs()).toContain(other);
  });
});
