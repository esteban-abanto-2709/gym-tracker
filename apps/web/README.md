# Gym Tracker — Web

Gym Tracker's interface. Next.js (App Router) built for a phone held upright
and one hand. It talks to the [API](../api/README.md) through a proxy in the
Next server itself.

## Stack

| Piece           | Version                                                    |
| --------------- | ---------------------------------------------------------- |
| Runtime         | Node.js 22                                                 |
| Framework       | Next.js 16 (App Router, `standalone` output) + React 19    |
| UI              | Tailwind CSS 4 · shadcn/ui on Radix · `lucide-react` icons |
| Interaction     | `@dnd-kit` (reorder exercises) · `sonner` (toasts)         |
| Google auth     | `@react-oauth/google`                                      |
| Translations    | `next-intl` (no locale in the URL)                         |
| Tests           | Vitest + Testing Library on jsdom                          |
| Package manager | pnpm (pinned in `package.json`, via corepack)              |

## Getting started

```bash
corepack enable
pnpm install
cp .env.example .env.local   # optional if the API is on localhost:4000
pnpm dev                     # http://localhost:3000
```

It needs the API running (by default on `http://localhost:4000`).

## Environment variables

| Variable                       | When it's read              | Purpose                                                                                      |
| ------------------------------ | --------------------------- | -------------------------------------------------------------------------------------------- |
| `API_INTERNAL_URL`             | At build (`next.config.ts`) | Target of the `/api/*` proxy. Defaults to `http://localhost:4000`. Never reaches the browser |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | At build                    | Embedded in the bundle for the Google button. Empty = no Google login                        |
| `UMAMI_URL`                    | On each visit               | Where usage analytics are sent. Empty = nothing is sent                                      |
| `UMAMI_WEBSITE_ID`             | On each visit               | The website created in Umami by `apps/docker/scripts/umami-setup.sh`                         |

The first two are fixed at compile time: changing them requires a new build. In
Docker they arrive as build args.

## Commands

```bash
pnpm dev      # development
pnpm build    # production build (standalone)
pnpm start    # serves the build
pnpm lint     # ESLint
pnpm test     # Vitest, tests next to the code (src/**/*.test.ts[x])
pnpm format   # Prettier
pnpm test:e2e # Playwright (see below)
```

## End-to-end tests

`e2e/` runs full journeys in WebKit at iPhone 13 size against a web that's
already up: the `apps/docker` stack on `http://localhost:3000`, or the URL
in `E2E_BASE_URL`. Never against prod. Each run registers a throwaway user
(`e2e-…@example.test`) and creates its own routine through the API.

```bash
pnpm exec playwright install webkit   # once
pnpm test:e2e
```

Screenshots of the key moments land in `e2e-screenshots/` for reviewing the
UX; if a test fails, the trace lands in `e2e-results/` and the report in
`e2e-report/`. All three folders are ignored by git.

`a11y.spec.ts` runs axe (`expectAccessible` in `e2e/axe.ts`) on every main
page and its bottom sheets, in the light and dark themes. Call
`expectAccessible(page)` on any new page or sheet. Every rule is on: fix a
violation in the component, or in the theme token for contrast, never by
disabling the rule. An open menu hides the rest of the page from screen readers,
so it is checked alone: `expectAccessible(page, "[role=menu]")`.

On GitHub the **Full e2e** workflow (`.github/workflows/e2e.yml`) runs the suite
on every push to `dev` and every pull request to `main`; pull requests to `dev`
don't run it, so start it by hand from the Actions tab to check a branch. If it
fails, the report and traces are in the run's `playwright-a11y` or
`playwright-journeys` artifact for 7 days.

## How it talks to the API

- The browser **only calls its own origin**: `lib/api.ts` requests `/api/...`
  and `next.config.ts` rewrites those routes to `API_INTERNAL_URL`. The API's
  real URL never shows up in the client and there's no CORS to configure.
- The session is the httpOnly `token` cookie set by the API; it travels on its
  own with each request (`credentials: "include"`).
- A `401` on a data call sends you to `/login`. `AuthProvider`
  (`lib/auth-context.tsx`) queries `/auth/me` on mount and protects every route
  except `/login` and `/register`.
- **Sets don't wait for the network.** Each set is marked instantly and queued in
  `localStorage` (`lib/pendingSets.ts`) with its own `clientId`; it's sent in the
  background and, if it fails, retried without duplicating because the API
  recognizes the `clientId`.
- **The training screen** (`/workout/[routineId]`) queues marking, fixing
  and undoing each set the same way. When finishing without signal it only
  offers to retry or to leave and send later, never to discard: `AuthProvider`
  sends the queue when the account loads and when the connection returns. The
  exercise and equipment lists load when the screen opens, so the changes of the
  day also work without signal; without its sheet, a new exercise starts empty.
- Other failed writes show a toast with "Reintentar" (`lib/notify.ts`).

## Data fetching

Reads go through TanStack Query; lint enforces rules 1 and 2.

1. **Every read is defined once in `lib/queries.ts`**: its key, its `api.get`
   call and the `meta.errorMessage` shown if it fails, a key under `errors` in
   `src/i18n/messages/es.json`. Components and hooks use
   it with `useQuery(routinesQuery)`, never with `useEffect` + `fetch`. Keys
   are never written by hand outside that file.
2. **Nothing calls `fetch` directly**: the browser uses `api` (`lib/api.ts`),
   whose errors are an `ApiError` with the HTTP status; server components use
   `lib/server-api.ts`.
3. **After a write, update the cache**: `setQueryData` when the new value is
   known, otherwise invalidate the affected queries with `refetchAll` or
   `invalidateQueries({ queryKey: xQuery.queryKey })`. Writes are plain
   `async` functions with `try/catch` + `notifyError`.
4. **The global client (`lib/query.tsx`)** keeps data fresh for 30 s, retries
   once and shows a toast with the query's message when a read fails with
   nothing on screen; a `401` shows none, since `api` already redirects to
   `/login`.
5. **Not in the cache**: the offline set queue (`lib/pendingSets.ts`) and the
   sessions in progress (`lib/daySession.ts`, `lib/freeSession.ts`) stay in
   `localStorage`; after sending, the queue only invalidates the active program, the
   history and the exercise sheets.

## Usage analytics

Anonymous visits per screen and four actions, kept in our own Umami
([`apps/docker`](../docker/README.md#usage-analytics-optional)).

1. **The browser only talks to its own origin:** `lib/usage.ts` sends
   `{ screen, action? }` to `POST /usage` with `sendBeacon`, which waits for
   nothing and never fails. Without signal, the visit is lost.
2. **Only known names get through:** `SCREENS` and `ACTIONS` in `lib/usage.ts`.
   A screen is its route without values (`/routines/:id`) or query; the server
   rejects anything else. Every new page needs its entry (`usage.test.ts`
   fails without it). `/landing` is `/` without an account.
3. **The server passes it on** (`lib/server-usage.ts`) after answering, with the
   browser, the IP (Umami hashes it and doesn't store it) and the country. Never
   the session cookie, the referrer, the city or any user id.

| Action             | When                                                                      |
| ------------------ | ------------------------------------------------------------------------- |
| `account_created`  | An account is created, with email or Google                               |
| `workout_started`  | A routine is opened for a new workout, before any set                     |
| `workout_finished` | A workout with at least one set is finished; free sets on their own don't |
| `summary_viewed`   | The summary is shown, also on reload                                      |

## Translations

The interface is in Spanish and English with `next-intl`, without a locale in
the URL; lint (`react/jsx-no-literals`) rejects loose text in JSX.

1. **Every text lives in `src/i18n/messages/es.json` and `en.json`**, grouped
   by area (`train`, `history`, `explore`…) with camelCase keys named for what
   they say. Both files must have the same keys (`messages.test.ts`), and the
   keys are typed from `es.json`, so a misspelled one doesn't compile.
2. **The language** comes from the `locale` cookie, then the phone
   (`Accept-Language`, only `es` or `en`), then English (`src/i18n/request.ts`).
   An account is created with the language it signed up in, for both the
   interface (`User.interfaceLocale`) and the exercise names
   (`User.exerciseLocale`); each is changed apart in Ajustes → Idioma, and
   `AuthProvider` copies the interface one to the cookie on each device.
3. **Components** use `useTranslations`; async server components, metadata
   and route handlers use `getTranslations`. Code outside React gets the text
   from its caller (`buildExport` takes a `t`, `formatBlocks` takes labels);
   query errors and the toast retry go through `src/i18n/errors.ts`.
4. **Dates and times** use the active locale (`useLocale()`); `en-CA` stays
   only to build ISO day keys. Equipment names are translated by id
   (`equipment.names`, `useEquipmentName`).
5. **Tests** render with `renderWithIntl` or `queryWrapper`, both in Spanish.

## Routes

| Route                                                  | Screen                                                                                                                                    |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                                                    | **Hoy** (today): hub to start or continue the routine, free day, active program and news                                                  |
| `/workout/[routineId]`                                 | The whole routine in one screen, a row per set, with changes just for today (replace, add, equipment)                                     |
| `/log`                                                 | Free day: log a standalone set                                                                                                            |
| `/success`                                             | Confirmation after logging on a free day                                                                                                  |
| `/routines`, `/routines/new`, `/routines/[id]`         | List, create and edit routines                                                                                                            |
| `/programs`, `/programs/new`, `/programs/[id]`         | List, create and edit programs                                                                                                            |
| `/explore`                                             | Publications by tab (`?tab=programs\|routines\|mine`) and sort (popular, most copied, recent); "Mías" lets you rename and delete your own |
| `/explore/programs/[slug]`, `/explore/routines/[slug]` | A publication: copy it whole or, in a program, a single routine                                                                           |
| `/routines/[id]/publish`, `/programs/[id]/publish`     | Publish a routine or a program with its slug                                                                                              |
| `/history`                                             | History by session, one row per set: swipe to edit or delete, tap to repeat too; export a range for your AI (`.md`)                       |
| `/progress`, `/progress/[exerciseId]`                  | Every exercise with its trend in a date range, and the charts of one: estimated strength, weight and reps                                 |
| `/perfil`                                              | Account, interface and exercise languages, birth date, body measurements and logout                                                       |
| `/login`, `/register`                                  | Sign in with email or Google                                                                                                              |

The main navigation is the five-tab bottom bar
(`components/layout/BottomNav.tsx`): Hoy · Rutinas · Progreso · Historial · Perfil.

## Architecture

```
src/
├── app/            # routes (App Router), root layout, manifest and icons
├── components/
│   ├── ui/         # shadcn/ui primitives
│   ├── base/       # own design system: Button, heading(), Spinner, BottomSheet
│   ├── layout/     # PageShell, AppHeader, BottomNav
│   ├── train/      # start and resume from Hoy, exercise history, rejected sets
│   ├── workout/    # training screen: WorkoutScreen, ExerciseSection, SetRow
│   ├── routines/   # routine editor with drag & drop
│   ├── programs/   # program editor and explore detail
│   ├── progress/   # exercise trends and charts (Recharts)
│   ├── history/    # history cards and dialogs, export for AI
│   ├── profile/    # language, birth date and measurements
│   ├── news/       # news button and panel
│   ├── exercises/  # exercise search and creation
│   ├── equipment/  # equipment picker
│   └── auth/       # Google button, password input
├── hooks/          # state and data per domain (useDaySession, useWorkoutForm…)
└── lib/            # HTTP client, auth, routes, types and pure logic
```

- **No global state library.** Server data lives in the TanStack Query cache
  (see **Data fetching**); each domain has its hook in `hooks/`, and
  `lib/api.ts` is the only point of contact with the API.
- **Centralized routes** in `lib/routes.ts`, both the app's and the API's.
- **News** in `lib/news.ts`: each entry has its id, and the API stores which
  ones each user opened or saw. How to add one: `docs/news.md`.
- **Pure logic in `lib/`**: `blocks.ts` flattens a routine's blocks into
  planned sets, `daySets.ts` fills them with what was done last time,
  `units.ts` converts kg/lb (everything is stored in kg),
  `setDisplay.ts` formats sets.
- **Local browser state** (`localStorage`):
  - `lib/routineDraft.ts`: the unsaved changes of each routine, plus one new
    routine, per account. The editor writes them on every change and restores
    them; saving, discarding or deleting the routine drops them.
  - `lib/freeSession.ts`: the session free sets join: the workout in progress or,
    without one, a free session that expires after 3 hours without sets.
  - `lib/pendingSets.ts`: sets whose latest change hasn't reached the API yet,
    with their session, the time they were done and the time zone. Saving or
    undoing a set (`savePendingSet`, `removePendingSet`) keeps one entry per
    `clientId` with its latest state.
  - `lib/daySession.ts`: the workout in progress, one per
    account: every exercise with its sheet, the state of each set and the
    equipment it was done with. Replacing or adding an exercise and changing its
    equipment stay here and never reach the routine. It expires after 3 hours
    without sets.
    Finishing moves it to a second key with only what was done, which
    `WorkoutSummary` shows from `?done=<session id>`, so the summary works without
    signal and survives a reload.
    It plays like stories: the training week, the weight that went up, the reps
    that went up, and a short summary; a scene with nothing to show is skipped.
    Gains compare with the last time in the session's own sheet
    (`lib/workoutSummary.ts`). The week needs the history loaded when the workout
    opened, and with reduced motion it opens straight on the summary.
  - `lib/unitMemory.ts`: the weight unit used per exercise. The equipment comes
    from the last set in the history, never from the phone.
- **`components/ui/` isn't edited by hand**: it's adjusted with Tailwind from
  the parent component or by wrapping the primitive.
- **Design system in `components/base/` and `globals.css`**: brand colors
  (`from-brand-start`, `to-brand-end`) and small sizes (`text-2xs`…`text-5xs`)
  are `@theme` tokens; a repeated style goes into `base/` as a `cva` variant,
  not copied into each component.

## Installed app experience

`app/manifest.ts` declares `display: standalone` and portrait orientation, so
when added to the home screen it opens full screen.
In a phone browser, the landing page opens `components/install/InstallOffer.tsx`
before signing up, because on iPhone the installed app asks to log in again. It
shows the steps for that browser, or a real install button where the browser
offers one (`lib/install.ts`). Closing it lasts for the visit; a card on the
landing page opens it again, and the same steps stay in Settings.
`hooks/useVisualViewport.ts` fits the height to iOS's visible viewport
(keyboard and bars).

## Docker

Multi-stage `Dockerfile` on `node:22-alpine` that uses Next's `standalone`
output and runs as an unprivileged user. It receives `API_INTERNAL_URL` and
`NEXT_PUBLIC_GOOGLE_CLIENT_ID` as build args. The orchestration lives in
[`apps/docker/`](../docker/README.md).
