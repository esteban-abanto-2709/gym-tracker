import { expect, test, type Locator, type Page } from "@playwright/test";
import { expectAccessible } from "./axe";

const SHOTS = "e2e-screenshots/workout";

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `${SHOTS}/${name}.png`, animations: "disabled" });

interface Exercise {
  id: string;
  name: string;
}

interface LoggedSet {
  exerciseId: string;
  setType: string;
  step: number | null;
  weight: number | null;
  reps: number | null;
  equipmentId: string | null;
  routineId: string | null;
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

let cookies: Awaited<ReturnType<ReturnType<Page["context"]>["cookies"]>>;
let catalog: Exercise[];

test.beforeAll(async ({ browser }, testInfo) => {
  const context = await browser.newContext({
    baseURL: testInfo.project.use.baseURL,
  });
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const register = await context.request.post("/api/auth/register", {
    data: {
      email: `e2e-${id}@example.test`,
      username: `e2e${id}`,
      password: `pw-${id}-${Math.random().toString(36).slice(2)}`,
      locale: "es",
    },
  });
  expect(register.ok()).toBeTruthy();
  cookies = (await context.cookies()).map((cookie) => ({
    ...cookie,
    secure: false,
  }));
  await context.addCookies(cookies);
  catalog = await (await context.request.get("/api/exercises")).json();
  await context.close();
});

test.beforeEach(({ page }) => page.context().addCookies(cookies));

const weightReps = (sets: number) => ({
  kind: "weight_reps",
  sets,
  reps: 8,
  repsMax: 10,
});

async function createRoutine(
  page: Page,
  name: string,
  items: { exercise: Exercise; blocks: object[]; equipmentId?: string }[],
) {
  const response = await page.request.post("/api/routines", {
    data: {
      name,
      items: items.map(({ exercise, blocks, equipmentId }, position) => ({
        exerciseId: exercise.id,
        position,
        blocks,
        equipmentId,
      })),
    },
  });
  expect(response.ok()).toBeTruthy();
  const { id }: { id: string } = await response.json();
  return id;
}

const expectTraining = async (page: Page, id: string, name: string) => {
  await expect(page).toHaveURL(`/workout/${id}`);
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
};

async function openRoutine(
  page: Page,
  name: string,
  items: Parameters<typeof createRoutine>[2],
) {
  const id = await createRoutine(page, name, items);
  await page.goto(`/workout/${id}`);
  await expectTraining(page, id, name);
  return id;
}

async function loggedSets(page: Page): Promise<LoggedSet[]> {
  const day = 24 * 60 * 60 * 1000;
  const from = new Date(Date.now() - day).toISOString();
  const to = new Date(Date.now() + day).toISOString();
  const response = await page.request.get(
    `/api/workouts?from=${from}&to=${to}`,
  );
  return response.json();
}

async function logged(page: Page, ...exercises: Exercise[]) {
  const sets = await loggedSets(page);
  return exercises.flatMap(({ id }) =>
    sets
      .filter((set) => set.exerciseId === id)
      .map(({ setType, step, weight, reps }) => [setType, step, weight, reps])
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
  );
}

const tag = (page: Page, { name }: Exercise, set: string) =>
  page.getByRole("button", {
    name: new RegExp(`^(Marcar|Recuperar) ${escape(name)}, Serie ${set}$`),
  });

const field = (
  page: Page,
  what: "Peso" | "Reps",
  { name }: Exercise,
  set: string,
) =>
  page.getByRole("spinbutton", {
    name: new RegExp(`^${what}.*, ${escape(name)}, Serie ${set}$`),
  });

async function swipe(
  page: Page,
  exercise: Exercise,
  set: string,
  direction: "right" | "left",
) {
  const row = page
    .getByRole("listitem")
    .filter({ has: tag(page, exercise, set) });
  await swipeRow(page, row, direction, set === "R1" ? "02-swiping" : undefined);
}

async function swipeRow(
  page: Page,
  row: Locator,
  direction: "right" | "left",
  picture?: string,
) {
  await row.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const box = await row.boundingBox();
  if (!box) throw new Error("The row is not on screen");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + (direction === "right" ? 100 : -100), y, {
    steps: 8,
  });
  if (picture) await shot(page, picture);
  await page.mouse.up();
}

const expectDone = (page: Page, exercise: Exercise, set: string, done = true) =>
  expect(tag(page, exercise, set)).toHaveAttribute(
    "aria-pressed",
    String(done),
  );

const finish = (page: Page) =>
  page.getByRole("button", { name: "Terminar", exact: true }).click();

async function skipToSummary(page: Page) {
  await expect(page).toHaveURL(/\/workout\/.+\?done=/);
  const next = page.getByRole("button", { name: "Siguiente", exact: true });
  const summary = page.getByText(/^\d+ series?$/);
  await expect(next.or(summary)).toBeVisible();
  while (await next.isVisible()) await next.click();
  await expect(summary).toBeVisible();
}

const summaryRow = (page: Page, { name }: Exercise) =>
  page.getByRole("listitem").filter({
    has: page.getByRole("heading", { name, exact: true, level: 2 }),
  });

async function leaveSummary(page: Page, sets: number) {
  await skipToSummary(page);
  await expect(page.getByText(`${sets} series`, { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Listo", exact: true }).click();
  await expect(page).toHaveURL("/");
}

test("trains a routine from one screen and logs exactly what was done", async ({
  page,
}) => {
  test.slow();
  const [press, dips] = catalog;
  await openRoutine(page, "Filas", [
    {
      exercise: press,
      blocks: [
        {
          kind: "ramp",
          steps: [
            { reps: 5, pct: 40 },
            { reps: 3, pct: 70 },
          ],
        },
        weightReps(2),
      ],
    },
    {
      exercise: dips,
      blocks: [{ kind: "reps", sets: 2, reps: 12, repsMax: null }],
    },
  ]);
  const hint = page.getByText("Desliza a la derecha para marcar");
  await expect(hint).toBeVisible();

  await field(page, "Peso", press, "R1").fill("20");
  await field(page, "Peso", press, "R2").fill("40");
  await field(page, "Peso", press, "1").fill("60");
  await expect(field(page, "Peso", press, "2")).toHaveValue("60");
  await shot(page, "01-ready");

  await swipe(page, press, "R1", "right");
  await expectDone(page, press, "R1");
  await expect(hint).toBeHidden();
  await swipe(page, press, "R2", "right");
  await expectDone(page, press, "R2");
  await tag(page, press, "1").click();
  await expectDone(page, press, "1");
  await tag(page, press, "2").click();
  await expectDone(page, press, "2");

  await swipe(page, press, "2", "left");
  await expectDone(page, press, "2", false);
  await swipe(page, press, "2", "right");
  await expectDone(page, press, "2");

  await field(page, "Reps", press, "1").fill("10");
  await page
    .getByRole("button", { name: `Agregar serie, ${press.name}` })
    .click();
  await field(page, "Reps", press, "3").fill("7");
  await swipe(page, press, "3", "right");
  await expectDone(page, press, "3");

  await swipe(page, dips, "1", "left");
  await expect(page.getByText("saltada")).toBeVisible();
  await swipe(page, dips, "2", "left");
  await expect(page.getByText("Saltado hoy")).toBeVisible();
  await shot(page, "03-skipped");
  await page.getByRole("button", { name: "Recuperar", exact: true }).click();
  await tag(page, dips, "1").click();
  await expectDone(page, dips, "1");
  await swipe(page, dips, "2", "left");
  await expect(page.getByText("saltada")).toBeVisible();

  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(
    page.getByRole("heading", { name: "Filas", level: 1 }),
  ).toBeInViewport();
  await shot(page, "04-done");
  await finish(page);
  await expect(page.getByText(/^Entrenos?$/)).toBeVisible();
  await skipToSummary(page);
  await expect(summaryRow(page, press)).toContainText(/\d min$/);
  await expect(summaryRow(page, dips)).toContainText(/\d min$/);
  await shot(page, "15-summary");
  await page.reload();
  await expect(summaryRow(page, dips)).toBeVisible();
  await leaveSummary(page, 6);

  expect(await logged(page, press, dips)).toEqual([
    ["RAMP", 1, 20, 5],
    ["RAMP", 2, 40, 3],
    ["WORKING", null, 60, 10],
    ["WORKING", null, 60, 7],
    ["WORKING", null, 60, 8],
    ["WORKING", null, null, 12],
  ]);
});

for (const colorScheme of ["light", "dark"] as const)
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test("celebrates what went up since last time", async ({ page }) => {
      test.slow();
      const exercises = catalog.slice(30, 36);
      const [press, row, curl, dips, squat] = exercises;
      const items = exercises.map((exercise) => ({
        exercise,
        blocks: [weightReps(1)],
      }));
      const id = await createRoutine(page, `Mejoras ${colorScheme}`, items);
      const sessionId = crypto.randomUUID();
      for (const [i, { id: exerciseId }] of exercises.entries()) {
        const logged = await page.request.post("/api/workouts", {
          data: {
            exerciseId,
            routineId: id,
            sessionId,
            weight: 40,
            reps: 8,
            performedAt: new Date(
              Date.now() - 26 * 60 * 60 * 1000 + i * 60_000,
            ).toISOString(),
            timeZone: "America/Lima",
          },
        });
        expect(logged.ok()).toBeTruthy();
      }

      await page.goto(`/workout/${id}`);
      await field(page, "Peso", press, "1").fill("42.5");
      await field(page, "Peso", row, "1").fill("45");
      await field(page, "Reps", curl, "1").fill("10");
      await field(page, "Reps", dips, "1").fill("11");
      for (const exercise of exercises) {
        await tag(page, exercise, "1").click();
        await expectDone(page, exercise, "1");
      }
      await finish(page);

      await expect(page.getByText(/^Entrenos$/)).toBeVisible();
      await expect(page.getByRole("listitem")).toHaveText([
        `+5 kg${row.name}`,
        `+2.5 kg${press.name}`,
      ]);
      await expect(page.getByRole("listitem")).toHaveText([
        `+3 reps${dips.name}`,
        `+2 reps${curl.name}`,
      ]);
      await expect(summaryRow(page, press)).toContainText("+2.5 kg");
      await expect(summaryRow(page, curl)).toContainText("+2 reps");
      await expect(summaryRow(page, squat)).not.toContainText("+");

      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.reload();
      await expect(summaryRow(page, squat)).toBeVisible();
      await shot(page, `16-summary-${colorScheme}`);
      for (const [scene, shown] of [
        ["17-reps", dips],
        ["18-weight", press],
      ] as const) {
        await page.getByRole("button", { name: "Anterior" }).click();
        await expect(page.getByText(squat.name)).toBeHidden();
        await expect(page.getByText(shown.name)).toBeVisible();
        await expectAccessible(page);
        await shot(page, `${scene}-${colorScheme}`);
      }
      await leaveSummary(page, 6);
    });
  });

test("loses and repeats nothing when the signal goes away", async ({
  page,
  context,
}) => {
  const exercise = catalog[2];
  await openRoutine(page, "Sin señal", [{ exercise, blocks: [weightReps(3)] }]);
  await field(page, "Peso", exercise, "1").fill("50");
  await swipe(page, exercise, "1", "right");
  await expect
    .poll(() => logged(page, exercise))
    .toEqual([["WORKING", null, 50, 8]]);

  await context.setOffline(true);
  await swipe(page, exercise, "2", "right");
  await expectDone(page, exercise, "2");
  await swipe(page, exercise, "3", "right");
  await expectDone(page, exercise, "3");
  await swipe(page, exercise, "1", "left");
  await expectDone(page, exercise, "1", false);
  await field(page, "Reps", exercise, "2").fill("9");

  await finish(page);
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Terminar", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Salir y enviar después" }),
  ).toBeVisible();
  await expect(page.getByText("3 series sin guardar")).toBeVisible();
  await shot(page, "05-unsent");
  await page.getByRole("button", { name: "Seguir entrenando" }).click();

  await context.setOffline(false);
  await expect
    .poll(() => logged(page, exercise))
    .toEqual([
      ["WORKING", null, 50, 8],
      ["WORKING", null, 50, 9],
    ]);
  await expectDone(page, exercise, "1", false);
  await expectDone(page, exercise, "3");
});

test("shows the summary without signal, with sets left, and sends them later", async ({
  page,
  context,
}) => {
  const exercise = catalog[22];
  const id = await openRoutine(page, "Cierre sin señal", [
    { exercise, blocks: [weightReps(3)] },
  ]);
  await field(page, "Peso", exercise, "1").fill("50");
  await context.setOffline(true);
  for (const set of ["1", "2"]) {
    await tag(page, exercise, set).click();
    await expectDone(page, exercise, set);
  }
  await finish(page);
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Terminar", exact: true })
    .click();
  await page.getByRole("button", { name: "Salir y enviar después" }).click();
  await skipToSummary(page);
  await expect(summaryRow(page, exercise)).toContainText(/\d min$/);

  await context.setOffline(false);
  await expect
    .poll(() => logged(page, exercise))
    .toEqual([
      ["WORKING", null, 50, 8],
      ["WORKING", null, 50, 8],
    ]);
  await leaveSummary(page, 2);
  await expect(resume(page, "Cierre sin señal")).toBeHidden();
  await page.goto(`/workout/${id}`);
  await expectDone(page, exercise, "1", false);
});

test("one set the server cannot process does not hold back the rest", async ({
  page,
}) => {
  const exercise = catalog[20];
  await openRoutine(page, "Serie atascada", [
    { exercise, blocks: [weightReps(3)] },
  ]);
  const failing = "**/api/workouts/client/*";
  await page.route(failing, (route) =>
    route.request().method() === "PUT" &&
    route.request().postDataJSON().weight === 51
      ? route.fulfill({
          status: 500,
          json: { statusCode: 500, message: "Internal server error" },
        })
      : route.continue(),
  );

  for (const [set, weight] of [
    ["1", "51"],
    ["2", "52"],
    ["3", "53"],
  ]) {
    await field(page, "Peso", exercise, set).fill(weight);
    await tag(page, exercise, set).click();
    await expectDone(page, exercise, set);
  }
  await expect
    .poll(() => logged(page, exercise))
    .toEqual([
      ["WORKING", null, 52, 8],
      ["WORKING", null, 53, 8],
    ]);

  await finish(page);
  await expect(page.getByText("1 serie sin guardar")).toBeVisible();
  const retry = page.getByRole("button", { name: "Reintentar" });
  await expect(retry).toBeEnabled();

  await page.unroute(failing);
  await retry.click();
  await leaveSummary(page, 3);
  expect(await logged(page, exercise)).toEqual([
    ["WORKING", null, 51, 8],
    ["WORKING", null, 52, 8],
    ["WORKING", null, 53, 8],
  ]);
});

test("keeps the session after reloading the page", async ({ page }) => {
  const exercise = catalog[3];
  await openRoutine(page, "Recarga", [{ exercise, blocks: [weightReps(2)] }]);
  await field(page, "Peso", exercise, "1").fill("30");
  await swipe(page, exercise, "1", "right");
  await expectDone(page, exercise, "1");
  await field(page, "Reps", exercise, "2").fill("9");

  await page.reload();
  await expectDone(page, exercise, "1");
  await expectDone(page, exercise, "2", false);
  await expect(field(page, "Peso", exercise, "2")).toHaveValue("30");
  await expect(field(page, "Reps", exercise, "2")).toHaveValue("9");
  await expect
    .poll(() => logged(page, exercise))
    .toEqual([["WORKING", null, 30, 8]]);
});

test("keeps the workout when the session check fails", async ({ page }) => {
  const exercise = catalog[21];
  const id = await openRoutine(page, "Sesión sin comprobar", [
    { exercise, blocks: [weightReps(2)] },
  ]);
  await field(page, "Peso", exercise, "1").fill("30");
  await swipe(page, exercise, "1", "right");
  await expectDone(page, exercise, "1");

  const sessionCheck = "**/api/auth/me";
  await page.route(sessionCheck, (route) => route.abort());
  await page.reload();
  await expect(
    page.getByText(
      "No pudimos comprobar tu sesión. Revisa tu conexión y vuelve a intentarlo.",
    ),
  ).toBeVisible();
  await expect(page).toHaveURL(`/workout/${id}`);
  await shot(page, "14-session-unchecked");

  await page.unroute(sessionCheck);
  await page.getByRole("button", { name: "Reintentar" }).click();
  await expectTraining(page, id, "Sesión sin comprobar");
  await expectDone(page, exercise, "1");
  await expectDone(page, exercise, "2", false);
});

test("after 10, 9 and 8 the next session proposes 10, 9 and 8", async ({
  page,
}) => {
  const exercise = catalog[4];
  const routineId = await openRoutine(page, "La última vez", [
    { exercise, blocks: [weightReps(3)] },
  ]);
  await field(page, "Peso", exercise, "1").fill("60");
  for (const [set, reps] of [
    ["1", "10"],
    ["2", "9"],
    ["3", "8"],
  ]) {
    await field(page, "Reps", exercise, set).fill(reps);
    await tag(page, exercise, set).click();
    await expectDone(page, exercise, set);
  }
  await finish(page);
  await leaveSummary(page, 3);

  await page.goto(`/workout/${routineId}`);
  for (const [set, reps] of [
    ["1", "10"],
    ["2", "9"],
    ["3", "8"],
  ]) {
    await expectDone(page, exercise, set, false);
    await expect(field(page, "Peso", exercise, set)).toHaveValue("60");
    await expect(field(page, "Reps", exercise, set)).toHaveValue(reps);
  }
});

async function loggedToday(page: Page, routineId: string, exercise: Exercise) {
  const sets = await loggedSets(page);
  return sets
    .filter(
      (set) => set.exerciseId === exercise.id && set.routineId === routineId,
    )
    .map(({ equipmentId, weight, reps }) => [equipmentId, weight, reps])
    .sort((a, b) => Number(a[1]) - Number(b[1]));
}

async function logBefore(
  page: Page,
  { id }: Exercise,
  set: { equipmentId: string; weight: number; reps: number },
) {
  const response = await page.request.post("/api/workouts", {
    data: { exerciseId: id, ...set },
  });
  expect(response.ok()).toBeTruthy();
}

async function savedRoutine(page: Page, id: string) {
  const response = await page.request.get(`/api/routines/${id}`);
  expect(response.ok()).toBeTruthy();
  return response.json();
}

async function choose(page: Page, { name }: Exercise, option: string) {
  await page
    .getByRole("button", { name: `Opciones, ${name}`, exact: true })
    .click();
  await page.getByRole("menuitem", { name: option, exact: true }).click();
}

async function pick(page: Page, { name }: Exercise) {
  const picker = page.getByRole("dialog");
  await picker.getByRole("searchbox").fill(name);
  await picker.getByRole("button", { name, exact: true }).click();
  await expect(picker).toBeHidden();
  await expect(section(page, { name })).toBeInViewport();
}

const section = (page: Page, { name }: Pick<Exercise, "name">) =>
  page.getByRole("region", { name, exact: true });

const addExercise = (page: Page) =>
  page.getByRole("button", { name: "Agregar ejercicio" }).click();

test("changes the equipment just for today and logs each set with its own", async ({
  page,
}) => {
  const exercise = catalog[5];
  await logBefore(page, exercise, {
    equipmentId: "mancuerna",
    weight: 24,
    reps: 11,
  });
  const routineId = await openRoutine(page, "Otro equipo", [
    { exercise, blocks: [weightReps(3)], equipmentId: "barra" },
  ]);
  const before = await savedRoutine(page, routineId);
  await field(page, "Peso", exercise, "1").fill("60");
  await tag(page, exercise, "1").click();
  await expectDone(page, exercise, "1");

  await choose(page, exercise, "Cambiar equipo");
  const panel = page.getByRole("dialog", { name: "Cambiar equipo" });
  await expect(panel.getByRole("radio", { name: /^Barra/ })).toBeChecked();
  await expect(panel.getByText("se quedan con barra")).toBeVisible();
  await panel
    .getByRole("radio", { name: /^Mancuerna.*La última vez 24 × 11$/ })
    .check();
  await shot(page, "06-equipment");
  await panel.getByRole("button", { name: "Confirmar" }).click();
  await expect(panel).toBeHidden();

  await expect(page.getByText("Hoy mancuerna")).toBeVisible();
  await expect(page.getByText("con barra")).toBeVisible();
  await expect(field(page, "Peso", exercise, "1")).toHaveValue("60");
  await expect(field(page, "Peso", exercise, "2")).toHaveValue("24");
  await expect(field(page, "Reps", exercise, "3")).toHaveValue("11");
  await shot(page, "07-equipment-changed");

  await field(page, "Reps", exercise, "1").fill("7");
  await tag(page, exercise, "2").click();
  await expectDone(page, exercise, "2");
  await expect
    .poll(() => loggedToday(page, routineId, exercise))
    .toEqual([
      ["mancuerna", 24, 11],
      ["barra", 60, 7],
    ]);
  expect(await savedRoutine(page, routineId)).toEqual(before);
});

test("replaces an exercise, goes back and replaces it again", async ({
  page,
}) => {
  const [original, substitute] = [catalog[6], catalog[7]];
  await logBefore(page, substitute, {
    equipmentId: "polea",
    weight: 40,
    reps: 12,
  });
  const routineId = await openRoutine(page, "Reemplazo", [
    { exercise: original, blocks: [weightReps(2)] },
  ]);
  const before = await savedRoutine(page, routineId);

  await choose(page, original, "Reemplazar ejercicio");
  await expect(
    page.getByRole("dialog", { name: "Reemplazar por" }),
  ).toBeVisible();
  await shot(page, "08-picker");
  await pick(page, substitute);
  await expect(page.getByText(`En lugar de ${original.name}`)).toBeVisible();
  await expect(section(page, original)).toBeHidden();
  await expect(field(page, "Peso", substitute, "1")).toHaveValue("40");
  await shot(page, "09-replaced");

  await choose(page, substitute, `Volver a ${original.name}`);
  await expect(section(page, original)).toBeVisible();
  await expect(section(page, substitute)).toBeHidden();

  await choose(page, original, "Reemplazar ejercicio");
  await pick(page, substitute);
  await swipe(page, substitute, "1", "right");
  await expectDone(page, substitute, "1");
  await expect
    .poll(() => loggedToday(page, routineId, substitute))
    .toEqual([["polea", 40, 12]]);
  expect(await savedRoutine(page, routineId)).toEqual(before);
});

test("a replacement goes below the exercise that already has sets", async ({
  page,
}) => {
  const [original, next, substitute] = catalog.slice(8, 11);
  const routineId = await openRoutine(page, "Reemplazo a medias", [
    { exercise: original, blocks: [weightReps(3)] },
    { exercise: next, blocks: [weightReps(1)] },
  ]);
  const before = await savedRoutine(page, routineId);
  await field(page, "Peso", original, "1").fill("50");
  await tag(page, original, "1").click();
  await expectDone(page, original, "1");

  await choose(page, original, "Reemplazar ejercicio");
  await pick(page, substitute);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    original.name,
    substitute.name,
    next.name,
  ]);
  await expect(section(page, original).getByText("saltada")).toHaveCount(2);

  await field(page, "Peso", substitute, "1").fill("30");
  await field(page, "Reps", substitute, "1").fill("15");
  await tag(page, substitute, "1").click();
  await expectDone(page, substitute, "1");
  await expect
    .poll(() => loggedToday(page, routineId, substitute))
    .toEqual([[null, 30, 15]]);
  expect(await loggedToday(page, routineId, original)).toEqual([[null, 50, 8]]);
  expect(await savedRoutine(page, routineId)).toEqual(before);
});

test("adds and removes exercises, also without signal", async ({
  page,
  context,
}) => {
  const [planned, removed, added] = catalog.slice(11, 14);
  const routineId = await openRoutine(page, "Uno más", [
    { exercise: planned, blocks: [weightReps(1)] },
  ]);
  const before = await savedRoutine(page, routineId);

  await addExercise(page);
  await pick(page, removed);
  await expect(page.getByText("Agregado hoy")).toBeVisible();
  await choose(page, removed, "Quitar");
  await expect(section(page, removed)).toBeHidden();

  await context.setOffline(true);
  await addExercise(page);
  await pick(page, added);
  await field(page, "Peso", added, "1").fill("20");
  await field(page, "Reps", added, "1").fill("12");
  await tag(page, added, "1").click();
  await expectDone(page, added, "1");
  await shot(page, "10-added-offline");

  await context.setOffline(false);
  await expect
    .poll(() => loggedToday(page, routineId, added))
    .toEqual([[null, 20, 12]]);
  expect(await loggedToday(page, routineId, removed)).toEqual([]);
  expect(await savedRoutine(page, routineId)).toEqual(before);
});

const resume = (page: Page, name: string) =>
  page.getByRole("link", { name: new RegExp(`^En curso · ${escape(name)}`) });

const goHome = async (page: Page) => {
  await page.getByRole("link", { name: "Volver" }).click();
  await expect(page).toHaveURL("/");
};

async function startFromRoutines(page: Page, id: string) {
  await page.goto("/routines");
  await page
    .getByRole("link", { name: "Empezar rutina" })
    .and(page.locator(`[href="/workout/${id}"]`))
    .click();
}

async function searchExercise(page: Page, { name }: Exercise) {
  await page.getByPlaceholder("Busca o escribe para crear...").fill(name);
  await page.getByRole("button", { name, exact: true }).click();
}

async function logFreeSet(page: Page, exercise: Exercise) {
  await searchExercise(page, exercise);
  await page.locator('input[inputmode="decimal"]').fill("15");
  await page.locator('input[inputmode="numeric"]').fill("20");
  await page.getByRole("button", { name: "Registrar Set" }).click();
  await expect(page).toHaveURL("/success");
}

async function lastSessions(page: Page, count: number) {
  const response = await page.request.get("/api/sessions");
  const {
    sessions,
  }: { sessions: { routine: { name: string } | null; sets: number }[] } =
    await response.json();
  return sessions
    .slice(0, count)
    .map(({ routine, sets }) => [routine?.name ?? null, sets]);
}

test("starts in Rutinas, leaves, logs a free set and ends as one workout", async ({
  page,
}) => {
  test.slow();
  const [first, second, loose] = catalog.slice(14, 17);
  const id = await createRoutine(page, "Ida y vuelta", [
    { exercise: first, blocks: [weightReps(2)] },
    { exercise: second, blocks: [weightReps(1)] },
  ]);
  const otherId = await createRoutine(page, "La otra", [
    { exercise: first, blocks: [weightReps(1)] },
  ]);

  await startFromRoutines(page, id);
  await expectTraining(page, id, "Ida y vuelta");
  await field(page, "Peso", second, "1").fill("25");
  await tag(page, second, "1").click();
  await expectDone(page, second, "1");
  await field(page, "Peso", first, "1").fill("45");
  await tag(page, first, "1").click();
  await expectDone(page, first, "1");

  await goHome(page);
  await expect(resume(page, "Ida y vuelta")).toBeVisible();
  await shot(page, "11-resume");
  await page.getByRole("link", { name: /^Día libre/ }).click();
  await expect(page).toHaveURL("/log");
  await logFreeSet(page, loose);

  await page.goto("/log");
  await resume(page, "Ida y vuelta").click();
  await expectTraining(page, id, "Ida y vuelta");
  await expectDone(page, first, "1");
  await expectDone(page, first, "2", false);

  await startFromRoutines(page, otherId);
  await expect(page.getByRole("alertdialog")).toContainText(
    "Tienes otra rutina en curso",
  );
  await shot(page, "12-other-routine");
  await page.getByRole("button", { name: "Seguir con Ida y vuelta" }).click();
  await expectTraining(page, id, "Ida y vuelta");
  await expectDone(page, second, "1");

  await tag(page, first, "2").click();
  await expectDone(page, first, "2");
  await finish(page);
  await leaveSummary(page, 4);
  await expect(page.getByRole("link", { name: /Iniciar/ })).toBeVisible();
  await expect(resume(page, "Ida y vuelta")).toBeHidden();

  expect(await lastSessions(page, 1)).toEqual([["Ida y vuelta", 4]]);
  await page.getByRole("link", { name: "Historial" }).click();
  await expect(
    page.getByRole("heading", { name: /Ida y vuelta$/, level: 2 }),
  ).toBeVisible();
  const rows = page.getByRole("main").getByRole("listitem");
  await expect(rows).toContainText([
    first.name,
    loose.name,
    first.name,
    second.name,
  ]);
  await shot(page, "13-history");

  await swipeRow(page, rows.first(), "right");
  await page.getByRole("spinbutton", { name: "Repeticiones" }).fill("3");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(rows.first()).toContainText("× 3");
  await swipeRow(page, rows.nth(1), "left");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Eliminar set" })
    .click();
  await expect(rows).toHaveCount(3);
  await expect(rows.filter({ hasText: loose.name })).toHaveCount(0);
});

test("History shows one exercise across sessions, to edit and delete its sets", async ({
  page,
}) => {
  const [exercise, other] = catalog.slice(20, 22);
  const routineId = await createRoutine(page, "Con filtro", [
    { exercise, blocks: [weightReps(2)] },
  ]);
  const log = async (daysAgo: number, sets: [Exercise, number][]) => {
    const sessionId = crypto.randomUUID();
    const start = Date.now() - daysAgo * 24 * 60 * 60 * 1000;
    for (const [i, [{ id }, weight]] of sets.entries()) {
      const response = await page.request.post("/api/workouts", {
        data: {
          exerciseId: id,
          routineId,
          equipmentId: i === 0 ? "barra" : "mancuerna",
          weight,
          reps: 8,
          sessionId,
          performedAt: new Date(start + i * 60 * 1000).toISOString(),
          timeZone: "America/Lima",
        },
      });
      expect(response.ok()).toBeTruthy();
    }
  };
  await log(6, [[exercise, 50]]);
  await log(5, [[other, 20]]);
  await log(3, [
    [exercise, 60],
    [exercise, 62.5],
    [other, 22],
  ]);

  await page.goto("/history");
  const main = page.getByRole("main");
  const rows = main.getByRole("listitem");
  const sessions = main.getByRole("heading", { level: 2 });
  await page.getByRole("button", { name: "Ver un ejercicio" }).click();
  await page.getByRole("searchbox").fill(exercise.name);
  await shot(page, "14-history-filter");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: exercise.name, exact: true })
    .click();

  await expect(page).toHaveURL(`/history?exercise=${exercise.id}`);
  await expect(sessions).toHaveCount(2);
  await expect(rows).toContainText(["62.5 kg", "60 kg", "50 kg"]);
  await shot(page, "15-history-exercise");
  await page.reload();
  await expect(rows).toHaveCount(3);

  await swipeRow(page, rows.first(), "right");
  await page.getByRole("spinbutton", { name: "Repeticiones" }).fill("3");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(rows.first()).toContainText("× 3");
  await expect(page.getByRole("dialog")).toBeHidden();
  await swipeRow(page, rows.last(), "left");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Eliminar set" })
    .click();
  await expect(sessions).toHaveCount(1);
  await expect(rows).toHaveCount(2);

  await page
    .getByRole("button", { name: `Quitar filtro: ${exercise.name}` })
    .click();
  await expect(page).toHaveURL("/history");
  await log(0, [[exercise, 65]]);
  await page.reload();
  const row = rows.filter({ hasText: exercise.name }).first();
  await row.getByRole("button").click();
  await page.getByRole("menuitem", { name: "Ver solo este ejercicio" }).click();
  await expect(page).toHaveURL(`/history?exercise=${exercise.id}`);
  await expect(rows).toHaveCount(3);
  await page.goBack();
  await expect(page).toHaveURL("/history");
  await expect(
    page.getByRole("button", { name: /^Quitar filtro/ }),
  ).toBeHidden();
});

test("starts today's routine from Home and can drop it for another one", async ({
  page,
}) => {
  const [first, second] = catalog.slice(17, 19);
  const id = await createRoutine(page, "Hoy toca", [
    { exercise: first, blocks: [weightReps(2)] },
  ]);
  const otherId = await createRoutine(page, "Cambio de planes", [
    { exercise: second, blocks: [weightReps(1)] },
  ]);
  const created = await page.request.post("/api/programs", {
    data: { name: "Programa", routineIds: [id, otherId] },
  });
  const { id: programId }: { id: string } = await created.json();
  const activated = await page.request.put("/api/programs/active", {
    data: { programId },
  });
  expect(activated.ok()).toBeTruthy();

  await page.goto("/");
  const today = page.getByRole("link", { name: /^Hoy toca · Programa/ });
  await today.click();
  await expectTraining(page, id, "Hoy toca");
  await field(page, "Peso", first, "1").fill("35");
  await tag(page, first, "1").click();
  await expectDone(page, first, "1");
  await goHome(page);
  await expect(resume(page, "Hoy toca")).toBeVisible();
  await expect(today).toBeHidden();

  await startFromRoutines(page, otherId);
  await page.getByRole("button", { name: "Empezar esta" }).click();
  await expectTraining(page, otherId, "Cambio de planes");
  await field(page, "Peso", second, "1").fill("55");
  await tag(page, second, "1").click();
  await expectDone(page, second, "1");
  await finish(page);
  await leaveSummary(page, 1);

  expect(await lastSessions(page, 2)).toEqual([
    ["Cambio de planes", 1],
    ["Hoy toca", 1],
  ]);
  await page.request.put("/api/programs/active", { data: { programId: null } });
});

test("the free day and the routine editor propose the equipment of the last set", async ({
  page,
}) => {
  const exercise = catalog[19];
  await logBefore(page, exercise, {
    equipmentId: "polea",
    weight: 30,
    reps: 12,
  });

  await page.goto("/routines/new");
  await searchExercise(page, exercise);
  await expect(page.getByLabel("Equipo")).toHaveValue("polea");

  await page.goto("/log");
  await searchExercise(page, exercise);
  await expect(page.getByRole("button", { name: "Polea" })).toHaveClass(
    /border-primary /,
  );
  await page.getByRole("button", { name: "Mancuerna" }).click();
  await page.locator('input[inputmode="decimal"]').fill("15");
  await page.locator('input[inputmode="numeric"]').fill("20");
  await page.getByRole("button", { name: "Registrar Set" }).click();
  await expect(page).toHaveURL("/success");
  await page.getByRole("link", { name: "Repetir" }).click();
  await expect(page.getByRole("button", { name: "Mancuerna" })).toHaveClass(
    /border-primary /,
  );
  const sets = await loggedSets(page);
  expect(
    sets
      .filter((set) => set.exerciseId === exercise.id)
      .map((set) => set.equipmentId)
      .sort(),
  ).toEqual(["mancuerna", "polea"]);
});
