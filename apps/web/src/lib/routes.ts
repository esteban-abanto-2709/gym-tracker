import type { DateRange } from "@/lib/dateRange";
import type { ExploreSort, ExploreTab, PublicationKind } from "@/lib/types";

const kindPath: Record<PublicationKind, Exclude<ExploreTab, "mine">> = {
  ROUTINE: "routines",
  PROGRAM: "programs",
};

const dayStart = (day: string, offset = 0) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d + offset).toISOString();
};

const sheetParams = (tz: string, sessionId: string | null) =>
  `tz=${encodeURIComponent(tz)}${sessionId ? `&sessionId=${sessionId}` : ""}`;

export const routes = {
  home: () => "/",
  success: () => "/success",
  history: (exerciseId?: string) =>
    exerciseId
      ? `/history?exercise=${encodeURIComponent(exerciseId)}`
      : "/history",
  progress: (range?: DateRange) =>
    range ? `/progress?${new URLSearchParams({ ...range })}` : "/progress",
  progressExercise: (
    exerciseId: string,
    equipmentId: string | null,
    range: DateRange,
  ) =>
    `/progress/${exerciseId}?${new URLSearchParams({
      ...range,
      ...(equipmentId && { equipment: equipmentId }),
    })}`,
  profile: () => "/perfil",
  settings: () => "/perfil/ajustes",
  routines: () => "/routines",
  routineNew: () => "/routines/new",
  routineEdit: (id: string) => `/routines/${id}`,
  routinePublish: (id: string) => `/routines/${id}/publish`,
  programs: () => "/programs",
  programNew: () => "/programs/new",
  programEdit: (id: string) => `/programs/${id}`,
  programPublish: (id: string) => `/programs/${id}/publish`,
  explore: (tab?: ExploreTab) => (tab ? `/explore?tab=${tab}` : "/explore"),
  explorePublication: (kind: PublicationKind, slug: string) =>
    `/explore/${kindPath[kind]}/${slug}`,
  workout: (routineId: string) => `/workout/${routineId}`,
  workoutSummary: (routineId: string, sessionId: string) =>
    `/workout/${routineId}?done=${sessionId}`,
  log: () => "/log",
  login: (next?: string) =>
    next ? `/login?next=${encodeURIComponent(next)}` : "/login",
  register: (next?: string) =>
    next ? `/register?next=${encodeURIComponent(next)}` : "/register",
  publicationImage: (kind: PublicationKind, slug: string) =>
    `/og/${kindPath[kind]}/${encodeURIComponent(slug)}`,
  privacy: () => "/privacidad",

  api: {
    auth: {
      me: () => "/auth/me",
      login: () => "/auth/login",
      register: () => "/auth/register",
      google: () => "/auth/google",
      logout: () => "/auth/logout",
      password: () => "/auth/password",
    },
    workouts: {
      create: () => "/workouts",
      range: (fromDay: string, toDay: string) =>
        `/workouts?from=${encodeURIComponent(dayStart(fromDay))}&to=${encodeURIComponent(dayStart(toDay, 1))}`,
      sheet: (exerciseId: string, tz: string, sessionId: string | null) =>
        `/workouts/sheet?exerciseId=${exerciseId}&${sheetParams(tz, sessionId)}`,
      update: (id: string) => `/workouts/${id}`,
      delete: (id: string) => `/workouts/${id}`,
      byClientId: (clientId: string) => `/workouts/client/${clientId}`,
    },
    sessions: {
      list: (before: string | null = null) =>
        before ? `/sessions?before=${encodeURIComponent(before)}` : "/sessions",
      one: (id: string) => `/sessions/${id}`,
      exercises: () => "/sessions/exercises",
      byExercise: (exerciseId: string, before: string | null = null) =>
        `/sessions/exercises/${encodeURIComponent(exerciseId)}${before ? `?before=${encodeURIComponent(before)}` : ""}`,
    },
    progress: ({ from, to }: DateRange) =>
      `/progress?from=${encodeURIComponent(dayStart(from))}&to=${encodeURIComponent(dayStart(to, 1))}`,
    exercises: {
      create: () => "/exercises",
      list: () => "/exercises",
    },
    equipment: {
      list: () => "/equipment",
    },
    measurements: {
      list: () => "/measurements",
      upsert: () => "/measurements",
      delete: (date: string) => `/measurements/${date}`,
    },
    routines: {
      list: () => "/routines",
      create: () => "/routines",
      get: (id: string) => `/routines/${id}`,
      sheet: (id: string, tz: string, sessionId: string | null) =>
        `/routines/${id}/sheet?${sheetParams(tz, sessionId)}`,
      update: (id: string) => `/routines/${id}`,
      delete: (id: string) => `/routines/${id}`,
    },
    programs: {
      list: () => "/programs",
      create: () => "/programs",
      get: (id: string) => `/programs/${id}`,
      update: (id: string) => `/programs/${id}`,
      delete: (id: string) => `/programs/${id}`,
      active: () => "/programs/active",
    },
    publications: {
      publishRoutine: (id: string) => `/routines/${id}/publish`,
      publishProgram: (id: string) => `/programs/${id}/publish`,
      mine: () => "/publications/mine",
      update: (id: string) => `/publications/${id}`,
      delete: (id: string) => `/publications/${id}`,
      slugAvailable: (kind: PublicationKind, slug: string) =>
        `/publications/slug-available?kind=${kind}&slug=${encodeURIComponent(slug)}`,
    },
    explore: {
      list: (kind: PublicationKind, sort: ExploreSort) =>
        `/explore/${kindPath[kind]}?sort=${sort}`,
      get: (kind: PublicationKind, slug: string) =>
        `/explore/${kindPath[kind]}/${slug}`,
      copy: (kind: PublicationKind, slug: string) =>
        `/explore/${kindPath[kind]}/${slug}/copy`,
      like: (kind: PublicationKind, slug: string) =>
        `/explore/${kindPath[kind]}/${slug}/like`,
    },
  },
} as const;

const PUBLIC_PATHS = new Set<string>([routes.login(), routes.register()]);
const PRIVATE_SECTIONS = [
  "/workout",
  routes.log(),
  routes.success(),
  routes.history(),
  routes.progress(),
  routes.profile(),
  routes.routines(),
  routes.programs(),
];

export const isPublicPath = (pathname: string) => PUBLIC_PATHS.has(pathname);

export const isPrivatePath = (pathname: string) =>
  PRIVATE_SECTIONS.some(
    (section) => pathname === section || pathname.startsWith(`${section}/`),
  );
