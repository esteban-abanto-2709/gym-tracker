import { expect, test, type Locator, type Page } from "@playwright/test";
import { expectAccessible } from "./axe";

async function signUp(page: Page) {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const register = await page.request.post("/api/auth/register", {
    data: {
      email: `e2e-${id}@example.test`,
      username: `e2e${id}`,
      password: `pw-${id}-${Math.random().toString(36).slice(2)}`,
      locale: "es",
    },
  });
  expect(register.ok()).toBeTruthy();
  const cookies = await page.context().cookies();
  await page
    .context()
    .addCookies(cookies.map((cookie) => ({ ...cookie, secure: false })));

  const catalog: { id: string }[] = await (
    await page.request.get("/api/exercises")
  ).json();
  const block = { kind: "weight_reps", sets: 2, reps: 8, repsMax: null };
  const routine: { id: string } = await (
    await page.request.post("/api/routines", {
      data: {
        name: `E2E ${id}`,
        items: catalog.slice(0, 3).map((e, position) => ({
          exerciseId: e.id,
          position,
          blocks: [block],
        })),
      },
    })
  ).json();
  for (let set = 0; set < 2; set++) {
    const logged = await page.request.post("/api/workouts", {
      data: {
        exerciseId: catalog[0].id,
        routineId: routine.id,
        weight: 40,
        reps: 8,
      },
    });
    expect(logged.ok()).toBeTruthy();
  }
  const program: { id: string } = await (
    await page.request.post("/api/programs", {
      data: { name: `E2E ${id}`, routineIds: [routine.id] },
    })
  ).json();
  const slug = `e2e-${id}`;
  const publish = await page.request.post(
    `/api/routines/${routine.id}/publish`,
    { data: { slug } },
  );
  expect(publish.ok()).toBeTruthy();
  return {
    routine,
    program,
    slug,
    exerciseId: catalog[0].id,
    cookies: await page.context().cookies(),
  };
}

let account: Awaited<ReturnType<typeof signUp>>;

test.beforeAll(async ({ browser }, testInfo) => {
  const context = await browser.newContext({
    baseURL: testInfo.project.use.baseURL,
  });
  account = await signUp(await context.newPage());
  await context.close();
});

const signIn = (page: Page) => page.context().addCookies(account.cookies);

async function visit(page: Page, path: string) {
  await page.goto(path);
  await expectAccessible(page);
}

async function openSheet(page: Page, trigger: Locator) {
  await trigger.click();
  await expect(page.locator("[role=dialog],[role=alertdialog]")).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.press("Escape");
  await expect(page.locator("[role=dialog],[role=alertdialog]")).toBeHidden();
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test("public pages are accessible", async ({ page }) => {
      await visit(page, "/");
      const offer = page.getByRole("dialog", { name: "Instala la app" });
      await expect(offer).toBeVisible();
      await offer
        .getByRole("button", { name: "Seguir en el navegador" })
        .click();
      await expect(offer).toBeHidden();
      await expectAccessible(page);

      for (const path of [
        "/login",
        "/register",
        "/privacidad",
        "/does-not-exist",
      ]) {
        await visit(page, path);
      }
    });

    test("signed-in pages are accessible", async ({ page }) => {
      await signIn(page);
      const { routine, program, slug, exerciseId } = account;

      await visit(page, "/");
      await openSheet(
        page,
        page.getByRole("button", { name: /Novedades/ }).first(),
      );

      for (const path of [
        "/routines",
        `/routines/${routine.id}`,
        "/routines/new",
        `/routines/${routine.id}/publish`,
        "/programs",
        `/programs/${program.id}`,
        "/log",
        "/history",
        "/progress",
        `/progress/${exerciseId}`,
        "/explore",
        `/explore/routines/${slug}`,
        "/perfil",
        "/perfil/ajustes",
      ]) {
        await visit(page, path);
      }

      await openSheet(page, page.getByRole("button", { name: "Tema" }));
      await openSheet(page, page.getByRole("button", { name: "Idioma" }));
      await openSheet(
        page,
        page.getByRole("button", { name: "Borrar mi cuenta" }),
      );
    });

    test("training is accessible", async ({ page }) => {
      await signIn(page);
      await page.goto("/routines");
      await page.getByRole("link", { name: "Empezar rutina" }).click();
      await expect(page).toHaveURL(`/workout/${account.routine.id}`);
      await expect(
        page.getByRole("button", { name: /^Marcar / }).first(),
      ).toBeVisible();
      await expectAccessible(page);

      await openSheet(page, page.getByRole("button", { name: /^Racha 1/ }));

      const rows = page.getByRole("button", { name: /^Marcar / });
      await rows.nth(0).click();
      await expect(rows.nth(0)).toHaveAttribute("aria-pressed", "true");
      await page
        .getByRole("button", { name: /^Saltar, .*Serie 2$/ })
        .first()
        .press("Enter");
      await expect(page.getByText("saltada")).toBeVisible();

      const options = page.getByRole("button", { name: /^Opciones, / });
      await options.nth(0).click();
      await openSheet(
        page,
        page.getByRole("menuitem", { name: "Cambiar equipo" }),
      );
      const add = page.getByRole("button", { name: "Agregar ejercicio" });
      await openSheet(page, add);
      await add.click();
      await page.getByRole("listitem").getByRole("button").first().click();
      await expect(page.getByText("Agregado hoy")).toBeVisible();
      await expect(page.getByRole("dialog")).toBeHidden();
      await options.nth(3).click();
      await page.getByRole("menuitem", { name: "Quitar" }).focus();
      await expectAccessible(page, "[role=menu]");
      await page.getByRole("menuitem", { name: "Quitar" }).click();
      await expect(page.getByText("Agregado hoy")).toBeHidden();

      await options.nth(1).click();
      await expect(page.getByRole("menu")).toBeVisible();
      await page.screenshot({
        path: `e2e-screenshots/workout/menu-${colorScheme}.png`,
      });
      await expectAccessible(page, "[role=menu]");
      await page.getByRole("menuitem", { name: "Saltar hoy" }).click();
      await expect(page.getByText("Saltado hoy")).toBeVisible();
      await expectAccessible(page);

      await page.emulateMedia({ reducedMotion: "reduce" });
      await openSheet(
        page,
        page.getByRole("button", { name: "Terminar", exact: true }),
      );
      await page.getByRole("button", { name: "Terminar", exact: true }).click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Terminar", exact: true })
        .click();
      await expect(
        page.getByRole("link", { name: "Listo", exact: true }),
      ).toBeVisible();
      await expect(page.getByText(/^\d+ series?$/)).toBeVisible();
      await page.screenshot({
        path: `e2e-screenshots/workout/summary-${colorScheme}.png`,
      });
      await expectAccessible(page);
      const previous = page.getByRole("button", { name: "Anterior" });
      while (await previous.isVisible()) await previous.click();
      await expect(page.getByText(/^Entrenos?$/)).toBeVisible();
      await expectAccessible(page);
      await page.screenshot({
        path: `e2e-screenshots/workout/week-${colorScheme}.png`,
      });

      await visit(page, "/history");
      await openSheet(
        page,
        page.getByRole("button", { name: "Exportar para tu IA" }),
      );
      await openSheet(
        page,
        page.getByRole("button", { name: "Ver un ejercicio" }),
      );
      await page.getByRole("main").getByRole("listitem").first().click();
      await expect(page.getByRole("menu")).toBeVisible();
      await expectAccessible(page, "[role=menu]");
      await page
        .getByRole("menuitem", { name: "Ver solo este ejercicio" })
        .click();
      await expect(
        page.getByRole("button", { name: /^Quitar filtro/ }),
      ).toBeVisible();
      await expect(
        page.getByRole("main").getByRole("listitem").first(),
      ).toBeVisible();
      await page.screenshot({
        path: `e2e-screenshots/workout/history-exercise-${colorScheme}.png`,
        animations: "disabled",
      });
      await expectAccessible(page);
    });
  });
}
