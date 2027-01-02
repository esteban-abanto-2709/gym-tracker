import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";
const IOS_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1";
const IOS_FIREFOX =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/143.0 Mobile/15E148 Safari/605.1.15";
const IOS_EDGE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 EdgiOS/140.0.0.0 Mobile/15E148 Safari/604.1";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const ANDROID_FIREFOX =
  "Mozilla/5.0 (Android 15; Mobile; rv:143.0) Gecko/143.0 Firefox/143.0";
const DESKTOP =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

let install: typeof import("./install");

beforeEach(async () => {
  vi.resetModules();
  install = await import("./install");
});

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "standalone");
});

function offerInstall() {
  const prompt = vi.fn().mockResolvedValue({ outcome: "dismissed" });
  const event = Object.assign(
    new Event("beforeinstallprompt", { cancelable: true }),
    { prompt },
  );
  window.dispatchEvent(event);
  return { event, prompt };
}

describe("phoneOf", () => {
  it.each([
    ["Safari on iPhone", SAFARI, "ios-safari"],
    ["Chrome on iPhone", IOS_CHROME, "ios-other"],
    ["Firefox on iPhone", IOS_FIREFOX, "ios-other"],
    ["Edge on iPhone", IOS_EDGE, "ios-other"],
    ["Chrome on Android", ANDROID, "android"],
    ["Firefox on Android", ANDROID_FIREFOX, "android"],
    ["a computer", DESKTOP, null],
  ])("recognizes %s", (_, userAgent, phone) => {
    expect(install.phoneOf(userAgent)).toBe(phone);
  });
});

describe("isInstalled", () => {
  it("is false in a browser tab", () => {
    expect(install.isInstalled()).toBe(false);
  });

  it("is true in full screen", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "(display-mode: standalone)",
    }));
    expect(install.isInstalled()).toBe(true);
  });

  it("is true opened from the iPhone home screen", () => {
    Object.defineProperty(navigator, "standalone", {
      value: true,
      configurable: true,
    });
    expect(install.isInstalled()).toBe(true);
  });
});

describe("the browser's own install prompt", () => {
  it("is kept for the button and used once", async () => {
    const listener = vi.fn();
    install.subscribeInstall(listener);
    const { event, prompt } = offerInstall();
    expect(event.defaultPrevented).toBe(true);
    expect(install.canPromptInstall()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);

    await install.promptInstall();
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(install.canPromptInstall()).toBe(false);
  });

  it("gives way to the steps when it fails", async () => {
    const { prompt } = offerInstall();
    prompt.mockRejectedValue(new Error("not allowed"));
    const listener = vi.fn();
    install.subscribeInstall(listener);
    await install.promptInstall();
    expect(install.canPromptInstall()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("counts as installed once the browser says so", () => {
    offerInstall();
    window.dispatchEvent(new Event("appinstalled"));
    expect(install.canPromptInstall()).toBe(false);
    expect(install.isInstalled()).toBe(true);
    expect(install.isInstallDismissed()).toBe(true);
  });
});

it("remembers the dismissal during the visit", () => {
  expect(install.isInstallDismissed()).toBe(false);
  install.dismissInstall();
  expect(install.isInstallDismissed()).toBe(true);
});
