import { expect, test } from "@playwright/test";
import { expectAccessible } from "./axe";

const shot = (name: string) => ({
  path: `e2e-screenshots/routine-draft/${name}.png`,
  animations: "disabled" as const,
});

test("leaving the editor keeps the new routine as it was", async ({ page }) => {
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
  await page.context().addCookies(
    (await page.context().cookies()).map((cookie) => ({
      ...cookie,
      secure: false,
    })),
  );
  const exercises: { name: string }[] = await (
    await page.request.get("/api/exercises")
  ).json();
  const picked = exercises.slice(0, 3).map(({ name }) => name);
  const remove = page.getByRole("button", { name: "Quitar ejercicio" });

  await page.goto("/routines");
  await page.getByRole("link", { name: "Nueva rutina" }).first().click();
  await page.getByLabel("Nombre de la rutina").fill("Push");
  for (const [index, name] of picked.entries()) {
    await page.getByPlaceholder("Busca o escribe para crear...").fill(name);
    await page
      .getByRole("button", { name, exact: true })
      .or(page.getByRole("option", { name, exact: true }))
      .first()
      .click();
    await expect(remove).toHaveCount(index + 1);
  }

  await page.getByRole("link", { name: "Volver" }).click();
  await expect(page).toHaveURL("/routines");
  const draft = page.getByRole("link", { name: /^Sin guardar\s*Push/ });
  await expect(draft).toContainText("3 ejercicios");
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await expectAccessible(page);
    await page.screenshot(shot(`list-${colorScheme}`));
  }
  await page.reload();
  await draft.click();

  await expect(page.getByLabel("Nombre de la rutina")).toHaveValue("Push");
  await expect(remove).toHaveCount(3);
  await expect(page.getByText("Cambios sin guardar")).toBeVisible();
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await expectAccessible(page);
    await page.screenshot(shot(`editor-${colorScheme}`));
  }

  await remove.first().click();
  await expect(remove).toHaveCount(2);
  await page.screenshot(shot("removed"));
  await page.getByRole("button", { name: "Deshacer" }).click();
  await expect(remove).toHaveCount(3);

  await page.getByRole("button", { name: "Crear rutina" }).click();
  await expect(page).toHaveURL("/routines");
  await expect(page.getByRole("heading", { name: "Push" })).toBeVisible();
  await expect(draft).toHaveCount(0);

  await page.getByRole("link", { name: "Editar rutina" }).first().click();
  await expect(remove).toHaveCount(3);
  await page.getByLabel("Nombre de la rutina").fill("Push 2");
  await page.getByRole("link", { name: "Volver" }).click();
  await expect(page.getByText("Cambios sin guardar")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Push" })).toBeVisible();
  await page.screenshot(shot("list-edited"));

  await page.getByRole("link", { name: "Editar rutina" }).first().click();
  await expect(page.getByLabel("Nombre de la rutina")).toHaveValue("Push 2");
  await page.getByRole("button", { name: "Descartar" }).click();
  await expect(page.getByLabel("Nombre de la rutina")).toHaveValue("Push");
  await page.getByRole("link", { name: "Volver" }).click();
  await expect(page).toHaveURL("/routines");
  await expect(page.getByText("Cambios sin guardar")).toHaveCount(0);
});
