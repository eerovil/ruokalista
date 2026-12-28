import { expect, test, type Page } from "@playwright/test";

import { listDish } from "./support/cook-list";
import { executeLocalSql, reseed } from "./support/seed";
import { sessionCookie } from "./support/session";

/** Adding a dish to Kokattavat from its row in /recipes (eeron-omat-taskit#555). */

test.beforeEach(async ({ context }) => {
  await reseed();
  await context.addCookies([sessionCookie(1)]);
});

const row = (page: Page, title: string) =>
  page.locator(".recipes li", { hasText: title });
const add = (page: Page, title: string) =>
  row(page, title).getByRole("button", { name: `Lisää kokattaviin: ${title}` });
const tick = (page: Page, title: string) =>
  row(page, title).getByRole("link", { name: `Kokattavissa: ${title}` });

async function listed(page: Page): Promise<Array<{ recipeId: number; multiplier: number }>> {
  const response = await page.request.get("/api/batches");
  return ((await response.json()) as {
    batches: Array<{ recipeId: number; multiplier: number }>;
  }).batches.map(({ recipeId, multiplier }) => ({ recipeId, multiplier }));
}

test("＋ adds the dish at the household's size and the member stays put", async ({ page }) => {
  executeLocalSql(
    "INSERT INTO recipe_preference (household_id, recipe_id, default_multiplier, updated_by) VALUES (1, 1, 1.5, 1)",
  );
  await page.goto("/recipes");
  await page.getByRole("searchbox", { name: "Hae nimellä" }).fill("kaali");
  await row(page, "Kaalilaatikko").getByRole("checkbox").check();
  await expect(add(page, "Kaalilaatikko")).toContainText("1,5×");
  await add(page, "Kaalilaatikko").click();

  await expect(tick(page, "Kaalilaatikko")).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Kaalilaatikko lisättiin kokattaviin.");
  await expect(page).toHaveURL(/\/recipes#haku=kaali$/);
  await expect(row(page, "Kaalilaatikko").getByRole("checkbox")).toBeChecked();
  expect(await listed(page)).toEqual([{ recipeId: 1, multiplier: 1.5 }]);

  // The tick it drew leads to the dish, as the server's own does.
  await tick(page, "Kaalilaatikko").click();
  await expect(page).toHaveURL(/\/batches\/\d+$/);
  await expect(page.getByRole("button", { name: "Poista listalta kokkaamatta" })).toBeVisible();
});

test("a dish already on the list opens as ticked", async ({ page }) => {
  const { id } = await listDish(page, 3, 2);
  await page.goto("/recipes");
  await expect(tick(page, "Lasagne")).toHaveAttribute("href", `/batches/${id}`);
  await expect(add(page, "Lasagne")).toHaveCount(0);
  await expect(add(page, "Kaalilaatikko")).toBeVisible();
});

test("going back to the list ticks what was added since it was drawn", async ({ page }) => {
  await page.goto("/recipes");
  await row(page, "Lasagne").locator('a[href="/recipes/3"]').click();
  await page.getByRole("button", { name: /Lisää kokattaviin/ }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goBack();
  await page.goBack();
  await expect(page).toHaveURL(/\/recipes$/);
  await expect(tick(page, "Lasagne")).toBeVisible();

  // And a dish ＋ itself added, once the page has been left.
  await add(page, "Kaalilaatikko").click();
  await expect(tick(page, "Kaalilaatikko")).toBeVisible();
  await page.goto("/ostoslista");
  await page.goBack();
  await expect(tick(page, "Kaalilaatikko")).toBeVisible();
  await expect(tick(page, "Lasagne")).toBeVisible();
  expect(await listed(page)).toHaveLength(2);
});

test("a shared dish goes on this household's list only", async ({ page, context }) => {
  await page.goto("/recipes");
  await add(page, "Naapurin uunikala").click();
  await expect(tick(page, "Naapurin uunikala")).toBeVisible();
  expect(await listed(page)).toEqual([{ recipeId: 6, multiplier: 1 }]);

  await context.clearCookies();
  await context.addCookies([sessionCookie(2)]);
  expect(await listed(page)).toEqual([]);
});

test("a double tap adds one dish", async ({ page }) => {
  await page.goto("/recipes");
  await add(page, "Lasagne").evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await expect(tick(page, "Lasagne")).toBeVisible();
  expect(await listed(page)).toHaveLength(1);
});

test("a refusal and a lost answer each say so and leave ＋", async ({ page }) => {
  await page.goto("/recipes");
  await page.route("**/api/batches", (route) => route.fulfill({ status: 400, json: {} }));
  await add(page, "Lasagne").click();
  await expect(page.getByRole("status")).toContainText("lisäys ei onnistunut");
  await expect(add(page, "Lasagne")).toBeEnabled();

  await page.unroute("**/api/batches");
  await page.route("**/api/batches", (route) => route.abort());
  await add(page, "Lasagne").click();
  await expect(page.getByRole("status")).toContainText("Tarkista Kokattavat");
  await expect(add(page, "Lasagne")).toBeEnabled();
});

test("Enter on a tick does not add a dish", async ({ page }) => {
  await page.goto("/recipes");
  await row(page, "Lasagne").getByRole("checkbox").focus();
  await page.keyboard.press("Enter");
  await page.waitForLoadState();
  expect(await listed(page)).toEqual([]);
});

test.describe("without script", () => {
  test.use({ javaScriptEnabled: false });

  test("＋ posts and lands on the list", async ({ page }) => {
    await page.goto("/recipes");
    await add(page, "Lasagne").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator(".cook-item .cook-title")).toHaveText(["Lasagne"]);
  });
});
