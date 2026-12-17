import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { UsageTracker } from "./UsageTracker";

let auth: { user: object | null; loading: boolean };
let pathname: string;
const sendBeacon = vi.fn();

vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => auth }));

beforeEach(() => vi.stubGlobal("navigator", { sendBeacon }));
afterEach(() => vi.unstubAllGlobals());

const sent = () => sendBeacon.mock.calls.map(([, body]) => JSON.parse(body));

it("counts each screen once, when the session is known", () => {
  auth = { user: null, loading: true };
  pathname = "/";
  const { rerender } = render(<UsageTracker />);
  expect(sendBeacon).not.toHaveBeenCalled();

  auth = { user: { id: "u-1" }, loading: false };
  rerender(<UsageTracker />);
  rerender(<UsageTracker />);
  pathname = "/routines/5f0c";
  rerender(<UsageTracker />);
  expect(sent()).toEqual([{ screen: "/" }, { screen: "/routines/:id" }]);
});

it("tells the landing from Home and skips unknown addresses", () => {
  auth = { user: null, loading: false };
  pathname = "/";
  const { rerender } = render(<UsageTracker />);
  pathname = "/no-existe";
  rerender(<UsageTracker />);
  expect(sent()).toEqual([{ screen: "/landing" }]);
});

it("does nothing when the browser blocks beacons", () => {
  vi.stubGlobal("navigator", {});
  auth = { user: null, loading: false };
  pathname = "/";
  expect(() => render(<UsageTracker />)).not.toThrow();
});
