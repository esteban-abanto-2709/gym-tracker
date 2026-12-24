# CLAUDE.md

Guidance for Claude Code when working in this repository. Read this first; the
per-app READMEs hold the technical detail.

## What this is

Gym Tracker: a strength-training logger meant to be used **between sets without
thinking** — you see what you did last time, repeat it or go up, log it and put
the phone away. The owner uses it every week; friends are next.

**Product certainties (judge every change against them):**

1. **No thinking.** Zero setup before training. The app does the math (last
   time, streak, suggestion to go up or down); the user decides. Nothing in the
   middle of a set should require leaving the screen.
2. **Character.** Aggressive, energetic look with identity — not a neutral
   notebook. The promise is "get in, train, get out", not that the gym is your
   life.

The full reasoning, including the progression rules, is in
`docs/product-vision.md`.

## Current state (2026-12)

- **Deployment:** the prod compose runs on an always-on server, exposed through
  a Cloudflare tunnel, with a daily `backup.sh` copied off the machine. Every
  push to `main` deploys itself (see **CD**). Self-hosting stays possible but is
  not a selling point.
- **Open work:** GitHub issues (see **Git and GitHub**); the product logic
  behind it is in `docs/product-vision.md`.
- **Reference research:** five reports comparing this app against open-source
  trackers (Liftosaur, LiftLog, wger, workout-cool) and two exercise datasets
  live outside the repo in `../references/reports/` (start with `SUMMARY.md`).
  Liftosaur, LiftLog and wger are AGPL: take ideas, never code.
- **CD:** `.github/workflows/cd.yml` runs on every push to `main`: it calls
  `ci.yml`, builds the `api` and `web` images for ARM64, pushes them to GHCR
  (`latest` + commit SHA) and tells the prod server to `git pull` and run
  `apps/docker/scripts/update.sh` (backup, pull images, `up -d`). Whatever lands
  on `main` reaches prod, migrations included.
- **CI:** `.github/workflows/ci.yml` runs lint, unit tests and build for both
  apps, plus the API e2e suites against a Postgres service, on every PR to
  `dev` or `main`, on pushes to `dev` and inside `cd.yml`. Lint is at zero
  problems; keep it there.
- **Full e2e:** `.github/workflows/e2e.yml` runs the Playwright suite against the
  Docker stack, split across two runners (about 8 minutes), on every push to
  `dev`, on every PR to `main` and by hand. PRs to `dev` don't wait for it.

## Repository layout

| Path | What | Detail |
|---|---|---|
| `apps/api` | NestJS 11 REST API, Prisma 7, PostgreSQL | [`apps/api/README.md`](./apps/api/README.md) |
| `apps/web` | Next.js 16 App Router, React 19, Tailwind 4, shadcn/ui | [`apps/web/README.md`](./apps/web/README.md) |
| `apps/docker` | `compose.yaml` + dev override + `compose.prod.yaml`, backup/restore scripts | [`apps/docker/README.md`](./apps/docker/README.md) |
| `docs/` | Product vision, UX foundations, in-app news | |
| `docs/logbook/` | Changelog of the work done until 2026-12, frozen | |

The two apps are **independent**: no workspace, each has its own `package.json`,
lockfile and `node_modules`. Run every command from inside its app folder.
Node 22 and pnpm via corepack in both.

## Commands

```bash
# apps/api
pnpm run start:dev            # API on :4000
pnpm run build                # prisma generate + nest build
pnpm run lint                 # check only; lint:fix to autofix
pnpm run test:unit            # jest (src/**/*.spec.ts)
pnpm run test:e2e             # jest + supertest (test/)
pnpm exec prisma migrate dev  # new migration (Prisma 7: does not regenerate the client)
pnpm exec prisma generate     # run after migrate dev, or tests see the old schema

# apps/web
pnpm dev                      # web on :3000
pnpm build
pnpm lint
pnpm test                     # vitest + testing library (src/**/*.test.ts[x])

# apps/docker  (dev: compose.yaml + compose.override.yaml)
docker compose up -d postgres         # only the DB, for native pnpm dev
docker compose up -d --build          # full stack, ports 3000/4000/5432
```

To verify a change, prefer commands that finish on their own: `pnpm run build`
and the test suites.

## How it fits together

```
browser ──/api/*──▶ web (Next server, rewrite proxy) ──▶ api (Nest) ──▶ postgres
        ──/usage──▶ web ──▶ umami (optional) ──▶ postgres (its own database)
```

- The browser only calls its own origin; `next.config.ts` rewrites `/api/*` to
  `API_INTERNAL_URL`. No API URL reaches the client bundle.
- Session = JWT in the httpOnly cookie `token`. A global `JwtAuthGuard`
  protects every endpoint except those marked `@Public()`; services scope all
  user data by `userId` from `@CurrentUser()`.
- Exercises and equipment are a **shared global catalog**; workouts, routines
  and programs are private per user.

- Usage analytics are anonymous: the browser sends the screen's generic name to
  the web's own `/usage`, which passes it to Umami. Never send ids, names or
  training data (see **Usage analytics** in `apps/web/README.md`).

## Domain essentials

Source of truth: `apps/api/prisma/schema.prisma`. What the schema doesn't say:

- **A `Workout` row is one set**; sets belong to a **`Session`** (`sessionId`).
  The browser creates the session id (a UUID, like the set's `clientId`) and
  sends it with each set, plus `performedAt` (when the set was done, so offline
  sets keep their real time) and its timezone. A session closes after 3 hours
  without sets (`session-rules.ts`); a set without a session id joins the last
  session under that same rule. History pages through sessions
  (`GET /sessions`), never through every day at once.
- **The offline queue** (`apps/web/src/lib/pendingSets.ts`, localStorage) keeps
  the latest wanted state of each set, not a list of steps: fixing or undoing a
  set replaces its entry, sent by `clientId` so repeating it is harmless.
- **The workout in progress lives in the browser** (`apps/web/src/lib/daySession.ts`,
  localStorage, per account) and expires after 3 hours without sets, not at
  midnight. It does not sync across devices. Free sets join it, or a free
  session with the same 3-hour rule (`apps/web/src/lib/freeSession.ts`).
- **The training screen** (`/workout/[routineId]`) keeps the training sheet inside
  that session; it only asks the API again for the sheet of an exercise picked
  during the session. Each set moves one step at a time: skipped, pending, done,
  and a done set keeps the equipment it was done with. Skipping, replacing or
  adding an exercise and changing its equipment last for that session and never
  change the routine.
- **`RoutineItem.blocks`** is a JSON list of typed blocks (`weight_reps`,
  `reps`, `time`, `warmup`, `ramp`). Free-form JSON in the DB; its shape is
  enforced by `apps/api/src/modules/routines/blocks.ts` + `dto/routine-block.dto.ts`
  and mirrored in `apps/web/src/lib/types.ts` and `apps/web/src/lib/blocks.ts`.
  `RoutineItem.equipmentId` is optional; publishing or copying a routine keeps it.
- **Publications** are frozen snapshots: publishing copies a routine or
  program into `Publication` → `PublicationRoutine` → `PublicationRoutineItem`
  with no link back to the source, so editing or deleting the original never
  changes what was published. The slug is unique per kind.
- **Programs** order routines; the user's active program decides "today's
  routine" by rotating from the last logged set.
- **Streak** (part of the training sheet): sessions (by `sessionId`) in a row
  with every planned set at the top of the routine's rep range, same weight and
  equipment. Counts
  routine sets from any routine; free-day sets never add or break it. Logic in
  `apps/api/src/modules/workouts/streak.ts`.
- **Progress** (`GET /progress`): one point per session, its best working set by
  estimated strength, per exercise and equipment. It answers "am I stronger?";
  the streak answers "what do I do today?". Logic in
  `apps/api/src/modules/progress/progress.ts`.
- **Training sheet** (`GET /routines/:id/sheet`, `GET /workouts/sheet`): last
  time set by set, streak and history per equipment, in one request. It prefills
  the sets and proposes the equipment; it never suggests a weight. Logic in
  `apps/api/src/modules/workouts/training-sheet.ts`.
- Weights are stored in **kg**; the UI lets you enter lb and converts.

## Conventions

- **All code is English**: identifiers, enums, slugs, seed data, log
  messages, test names. What the user sees is translated: reference data
  (like exercise names) in a language layer, not stored in Spanish in seeds.
- UI copy lives in `apps/web/src/i18n/messages/` (Spanish and English, same
  keys), short and direct; see **Translations** in `apps/web/README.md`.
  Icons come from `lucide-react`; `components/ui/` (shadcn) is not edited by
  hand.
- Before adding or changing any web UI, read `docs/design-system.md` and
  follow it; lint enforces its main rules.
- Before adding a web read or write to the API, follow **Data fetching** in
  `apps/web/README.md`; lint enforces its main rules.
- Schema changes go through `prisma migrate dev`; containers run
  `prisma migrate deploy` on start, so every migration must be safe on real
  data in `prod`.
- Backend modules follow controller + service + `dto/`; controllers stay thin.
- When the owner asks to register something as a novedad (in-app news), read
  `docs/news.md` first. Never add one unasked.

## Environments

`apps/docker/compose.yaml` holds what both environments share, with the same
project, container and volume names everywhere: the machine decides the
environment. On the owner's machine a plain `docker compose` adds
`compose.override.yaml` (dev); on the prod server the `.env` sets
`COMPOSE_FILE=compose.yaml:compose.prod.yaml`, and that server's volume
`gym-tracker_postgres_data` holds the **real training data**. Each machine has
one `apps/docker/.env` and its own Cloudflare tunnel; never put prod's
`TUNNEL_TOKEN` on a development machine. Never run destructive commands
(`down -v`, resets, restores) against prod without the owner asking.

## Git and GitHub

Open work lives in [GitHub issues](https://github.com/esteban-abanto-2709/gym-tracker/issues),
not in files. Issues, pull requests and commits are written in English.

| Label | Holds |
|---|---|
| `enhancement` | New functionality that will be done. |
| `bug` | Something that fails. |
| `documentation` | Documentation only. |
| `tech-debt` | Something done badly in existing code: location, risk (N/10), problem and future impact. |
| `idea` | Not planned; maybe never. |

- **Branches:** `main` is production and `dev`, the default, is where work comes
  together. Features and fixes go on a branch from `dev` with a pull request to
  `dev`; only small text or documentation changes are committed straight to
  `dev`.
- **Publishing:** a pull request from `dev` to `main`. Merging it deploys.
- **Merging:** always a merge commit, never squash or rebase.
- **Commits and pull request titles:** `type(scope): description`, with the
  scope as `app/module` (`fix(web/history): …`).
- **Technical debt** noticed while working becomes a `tech-debt` issue, never a
  code comment.
- **Old codes:** `TD-###`, `RM-###` and `WL-###` come from the logbook used
  until 2026-12. Finished ones are in `docs/logbook/changelog.md`, which is
  frozen; the ones still open name their old code at the end of the issue.
