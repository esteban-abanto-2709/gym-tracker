# Roadmap

Committed work: what will be done. Code `RM-###` (never reused).
Ordered by priority, top first. When a task is finished it moves to the
changelog and is deleted from here.

**Entry format:**
- **Goal:** what we want to achieve.
- **Scope:** (optional) what's in and what's out.
- **Open questions:** (optional) what must be decided when starting.
- **Done when:** clear completion criterion.
- **Date** and **Status** (Open / In progress).

---

> The product logic behind each task is in
> [`../product-vision.md`](../product-vision.md).

## [RM-136] Tell the user to install the app
- **Goal:** someone who opens the app in a browser learns it can be installed and how, without asking anyone.
- **Problem:** every screen assumes the installed app (full screen, portrait, no scrolling at 390×844), but nothing mentions installing. On iPhone it hides under Share → Add to Home Screen.
- **Scope:** a card on Home shown only when the app is not running installed, with the steps for that phone (on Android, a real install button where the browser offers one). It can be dismissed and doesn't come back. Out: a service worker or offline support.
- **Done when:** opened in a phone browser, Home shows the card with the right steps for that platform; opened installed, it doesn't.
- **Date:** 2026-11-14 · **Status:** Open

## [RM-137] Don't lose a routine being edited
- **Goal:** leaving the routine editor by accident never throws work away.
- **Problem:** the back arrow, and the iOS back swipe, leave the editor with no warning and no draft; a routine typed on a phone is lost. Removing an exercise with its X is instant, with no undo.
- **Scope:** keep the unsaved routine as a draft on the phone (as the guided session already does) and restore it on return; the draft is dropped on save or on an explicit discard. Undo for a removed exercise. Out: syncing drafts across devices.
- **Done when:** adding three exercises to a new routine, going back and opening the editor again shows the three still there.
- **Date:** 2026-11-14 · **Status:** Open

## [RM-138] Undo the set just logged
- **Goal:** a mistyped set is fixed where it happens, without leaving the workout.
- **Problem:** after logging, the check shows for a second and the session moves on. Fixing 800 instead of 80 means leaving to History, finding the card and editing it; deleting it there leaves the session's count wrong, because the count lives in the browser.
- **Scope:** an undo on the saved-set screen that removes the set (from the offline queue or from the API) and puts the session back on that set with the values typed. Only the last set.
- **Open questions:** how long the undo stays on screen without slowing down someone who didn't make a mistake.
- **Done when:** logging a wrong set and tapping undo leaves the form on that same set, History without it and the session map with the right count.
- **Date:** 2026-11-14 · **Status:** Open

## [RM-139] Session summary when finishing
- **Goal:** finishing a workout gives something back: what was done and what improved.
- **Problem:** the end is a title, an icon and two buttons, then Home. Nothing shows the exercises done, the sets that reached the top of the range, the streaks that went up or how long it took.
- **Scope:** a summary screen on finishing a guided session, complete or not, built from what the API already computes. Start with a demo: it's a design call.
- **Open questions:** what goes in the first version; whether it can be shared as an image (ties in with WL-003).
- **Done when:** finishing a routine shows its exercises with their sets and marks the ones that went up, before going back to Home.
- **Date:** 2026-11-14 · **Status:** Open

## [RM-140] History by exercise, and progress outside the workout
- **Goal:** answer "am I stronger than a month ago?" without being in the middle of a workout.
- **Problem:** History shows one card per set, so a 20-set session is 20 cards repeating the exercise name, each with three buttons. An exercise's progress is only reachable while training, behind the streak badge, whose meaning is explained only after tapping it.
- **Scope:** a session in History groups its sets by exercise; from an exercise you open its progress (the view the streak badge opens today). Reuses the grouped view from RM-139, so it goes after it.
- **Open questions:** whether progress lives inside History or gets its own place.
- **Done when:** a 20-set session reads as its 5 or 6 exercises, and from any of them you reach that exercise's past sessions and streak.
- **Date:** 2026-11-14 · **Status:** Open

## [RM-054] Plate calculator
- **Goal:** no doing math while tired to know which plates to load on the bar.
- **Scope:** when logging with a barbell, show the bar (20 kg) visually with the plates on each side for the total weight. Fixed available plates: 20, 10, 5 and 2.5 kg. Customizing bars and plates per user stays in the wishlist (WL-063).
- **Done when:** with 90 kg on bench press you see "barra 20 + 35 por lado" drawn with its plates (20 + 10 + 5).
- **Date:** 2026-10-06 · **Status:** Open

## [RM-055] One-tap logging (demo)
- **Goal:** validate whether logging by tapping is faster than the current form.
- **Scope:** isolated demo, not wired into production. Each set is a card preloaded with weight and target: one tap marks it done; tapping again subtracts a rep; a long press opens editing.
- **Done when:** the demo is used in a real session and it's decided whether it replaces `SetForm` + `SetDoneScreen`.
- **Date:** 2026-10-06 · **Status:** Open

## [RM-090] Exercise dictionary: aliases and variants
- **Goal:** find an exercise by any name it's known by, including the ones that carry the equipment in the name. Depends on RM-086.
- **Scope:**
  - **Aliases:** other names for the same exercise, each in one language ("press plano" → Press de banca).
  - **Variants:** an alias can carry an equipment. "Smith squat" or "sentadilla en Smith" isn't another exercise: it's Squat + Smith equipment, and choosing it selects both. Rule: if the movement or the muscles change, it's another exercise; if only the equipment changes, it's the same exercise with other equipment. Requires TD-091.
  - A variant's name is built automatically ("Sentadilla · Smith"), not stored by hand; the TikTok button searches with that full name.
- **Open questions:** whether users can add aliases and who sees them. Proposal: curated official aliases for everyone and personal aliases only their creator sees, so nobody pollutes other people's search.
- **Done when:** searching "press plano" finds Press de banca, and searching "smith squat" leaves Squat and the Smith equipment selected.
- **Date:** 2026-10-12 · **Status:** Open

## [RM-033] Replacement with the exercise's real shape + edit the slot in session
- **Goal:** replacing an exercise in guided mode leaves the slot the way **you usually do that exercise**, not with the replaced slot's blocks, and you can adjust the day's slot with a pencil.
- **Problem:** today the substitute inherits the slot's blocks (RM-020 rule). When replacing Incline Press (`[warmup 2×25] + [weight_reps 3×8]`) with Plank, the map counts "0/5 series" and the target says `Cal. 2 × 25 + 3 × 8` for a timed exercise. Found while testing RM-031 on 2026-09-19.
- **Rule:** when replacing, the slot is rebuilt from the **last day** you did the substitute: its warm-ups go into a `warmup` block (sets and reps from that day) and its working sets into a block with the measurement you used (`weight_reps`/`reps`/`time`). No history → free slot and the measurement is chosen in the form. Weights still come from "la última vez".
- **API:** new endpoint that returns the shape of an exercise's last session (how many warm-ups, how many working sets and with which measurement).
- **Pencil (edit slot):** available on any slot, not only after a replacement; lets you change sets, reps or seconds and add/remove the warm-up. **Affects only today's session** (stored in `ActiveSession`); the saved routine isn't touched, same as skip/replace/add. Offering "guardar en la rutina" is left for later.
- **Steps:** (1) endpoint + test; (2) the replacement uses it; (3) the pencil.
- **Done when:** replacing Incline Press with Plank leaves "3 × 40 s" (what you usually do) instead of inheriting the warm-up, and from the pencil I can lower it to 2 sets just for today.
- **Date:** 2026-09-19 · **Status:** Open

## [RM-027] Equipment default from the DB (the exercise's last real Workout)
- **Goal:** when starting an exercise, preselect the equipment by asking the DB **how it was done last time** (the equipment of that exercise's last `Workout`), instead of relying only on RM-026's per-browser localStorage memory. Robust across devices and against storage clearing/incognito.
- **Scope:** extend `GET /workouts/recommendation` (or another lightweight endpoint) to return `lastEquipmentId` from that exercise's last set; the front end uses it as the selector's default, with the localStorage memory as an optimistic/offline fallback.
- **Done when:** when choosing an exercise from any device, the default equipment = that of the exercise's last real `Workout` in the DB.
- **Date:** 2026-07-23 · **Status:** Open

## [RM-075] Managed database
- **Goal:** prod data no longer depends on a single disk or on hand-made backups: automatic backups, restore to any recent minute and patches handled by the provider.
- **Scope:** move Postgres from the prod compose to a managed service. Migration with `backup.sh`/`restore.sh` and reversible: if it doesn't convince, the database goes back to the compose. The API only changes `DATABASE_URL`/`DIRECT_URL`. If migrations stop running at API startup, `prisma` goes back to devDependencies and the image drops the CLI (`node_modules` 371 → 136 MB measured); the CLI loads Studio at startup, so it can't be trimmed from inside.
- **Done when:** prod runs against the managed database with all the data, the service's automatic backup exists and restoring one in dev was tested.
- **Date:** 2026-10-08 · **Status:** Open
