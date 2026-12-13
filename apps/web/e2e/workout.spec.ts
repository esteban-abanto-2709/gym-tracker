import { expect, test, type Page } from "@playwright/test";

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

async function openRoutine(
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
  await page.goto(`/workout/${id}`);
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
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
  if (set === "R1") await shot(page, "02-swiping");
  await page.mouse.up();
}

const expectDone = (page: Page, exercise: Exercise, set: string, done = true) =>
  expect(tag(page, exercise, set)).toHaveAttribute(
    "aria-pressed",
    String(done),
  );

const finish = (page: Page) =>
  page.getByRole("button", { name: "Terminar", exact: true }).click();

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
  await expect(page).toHaveURL("/");

  expect(await logged(page, press, dips)).toEqual([
    ["RAMP", 1, 20, 5],
    ["RAMP", 2, 40, 3],
    ["WORKING", null, 60, 10],
    ["WORKING", null, 60, 7],
    ["WORKING", null, 60, 8],
    ["WORKING", null, null, 12],
  ]);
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
  await expect(page).toHaveURL("/");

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
