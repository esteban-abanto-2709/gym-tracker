const DISMISSED_KEY = "gymtrack-install-dismissed";

export type Phone = "ios-safari" | "ios-other" | "android";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>;
}

let promptEvent: InstallPromptEvent | null = null;
let installedNow = false;
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    promptEvent = event as InstallPromptEvent;
    installedNow = false;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    promptEvent = null;
    installedNow = true;
    dismissInstall();
  });
}

export function subscribeInstall(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function phoneOf(userAgent: string): Phone | null {
  if (/iPhone|iPod/.test(userAgent))
    return /Version\/[\d.]+ Mobile\/\S+ Safari\//.test(userAgent)
      ? "ios-safari"
      : "ios-other";
  return /Android.*Mobile/.test(userAgent) ? "android" : null;
}

export const isInstalled = (): boolean =>
  installedNow ||
  (window.matchMedia?.("(display-mode: standalone)").matches ?? false) ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const canPromptInstall = (): boolean => promptEvent !== null;

export async function promptInstall(): Promise<void> {
  const event = promptEvent;
  promptEvent = null;
  try {
    await event?.prompt();
  } catch {
    return;
  } finally {
    notify();
  }
}

export function isInstallDismissed(): boolean {
  try {
    return window.sessionStorage.getItem(DISMISSED_KEY) !== null;
  } catch {
    return false;
  }
}

export function dismissInstall(): void {
  window.sessionStorage.setItem(DISMISSED_KEY, "1");
  notify();
}
