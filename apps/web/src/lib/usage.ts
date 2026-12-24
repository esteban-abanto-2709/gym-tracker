export const LANDING = "/landing";

const SCREENS = [
  "/",
  LANDING,
  "/login",
  "/register",
  "/privacidad",
  "/explore",
  "/explore/programs/:slug",
  "/explore/routines/:slug",
  "/workout/:routineId",
  "/log",
  "/success",
  "/history",
  "/progress",
  "/progress/:exerciseId",
  "/perfil",
  "/perfil/ajustes",
  "/routines",
  "/routines/new",
  "/routines/:id",
  "/routines/:id/publish",
  "/programs",
  "/programs/new",
  "/programs/:id",
  "/programs/:id/publish",
];

const ACTIONS = [
  "account_created",
  "workout_started",
  "workout_finished",
  "summary_viewed",
] as const;

type UsageAction = (typeof ACTIONS)[number];

export interface UsageHit {
  screen: string;
  action?: UsageAction;
}

const patterns = SCREENS.map((screen) => ({
  screen,
  pattern: new RegExp(`^${screen.replace(/:\w+/g, "[^/]+")}$`),
}));

export const screenOf = (pathname: string) =>
  patterns.find(({ pattern }) => pattern.test(pathname))?.screen ?? null;

export function parseUsageHit(body: unknown): UsageHit | null {
  if (typeof body !== "object" || body === null) return null;
  const { screen, action } = body as Record<string, unknown>;
  if (!SCREENS.some((known) => known === screen)) return null;
  if (action === undefined) return { screen: screen as string };
  if (!ACTIONS.some((known) => known === action)) return null;
  return { screen: screen as string, action: action as UsageAction };
}

const send = (hit: UsageHit) =>
  void navigator.sendBeacon?.("/usage", JSON.stringify(hit));

export const trackScreen = (screen: string) => send({ screen });

export function trackAction(action: UsageAction) {
  const screen = screenOf(window.location.pathname);
  if (screen) send({ screen, action });
}
