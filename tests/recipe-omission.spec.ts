import { expect, test, type Page } from "@playwright/test";

import { listDish } from "./support/cook-list";
import { executeLocalSql, reseed } from "./support/seed";
import { sessionCookie } from "./support/session";
import { openShoppingRow, productSheet } from "./support/shopping-rows";

/** Leaving an ingredient out of a recipe for good (#382). */

test.beforeEach(async ({ context }) => {
  await reseed();
  await context.addCookies([sessionCookie(1)]);
});

const row = (page: Page, name: string) =>
  page.locator(".recipe-ingredient", { hasText: name });
const leave = (page: Page, name: string) =>
  page.getByRole("button", { name: `Jätä ${name} aina pois tästä reseptistä` });
const putBack = (page: Page, name: string) =>
  page.getByRole("button", { name: `Ota ${name} takaisin tähän reseptiin` });

test("a tick is remembered on the page, in the steps and on the list", async ({ page }) => {
  await listDish(page, 1, 1);
  await page.goto("/recipes/1?multiplier=2");
  await leave(page, "vesi").click();
  await expect(putBack(page, "vesi")).toBeVisible();
  await expect(page).toHaveURL(/\/recipes\/1\?multiplier=2$/);

  await page.goto("/recipes/1");
  await expect(row(page, "vesi")).toHaveClass(/is-left-out/);
  await expect(page.locator(".recipe-method s.is-omitted")).toHaveText(["vesi"]);

  // The dish was already on Kokattavat, and its list follows at once.
  await page.goto("/ostoslista");
  await expect(page.locator(".shopping-name", { hasText: "vesi" })).toHaveCount(0);
  await expect(page.locator(".shopping-name", { hasText: "valkokaali" })).toBeVisible();
  await expect(page.locator(".shopping-left-out li")).toHaveText(/Kaalilaatikko\s*: vesi/);

  await page.locator(".shopping-left-out a").click();
  await putBack(page, "vesi").click();
  await expect(leave(page, "vesi")).toBeVisible();
  await page.goto("/ostoslista");
  await expect(page.locator(".shopping-name", { hasText: "vesi" })).toBeVisible();
  await expect(page.locator(".shopping-left-out")).toHaveCount(0);
});

test("ticking leaves the page where it was scrolled", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto("/recipes/1");
  await leave(page, "sitruunaruoho").scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(0);
  await leave(page, "sitruunaruoho").click();
  await expect(putBack(page, "sitruunaruoho")).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(before);
});

test("a part's own ingredient is left out of that part", async ({ page }) => {
  await page.goto("/recipes/3");
  await leave(page, "jauheliha").click();
  await expect(putBack(page, "jauheliha")).toBeVisible();
  await expect(page.locator(".part-method s.is-omitted")).toHaveText(["jauhelihan"]);
  await expect(page.locator(".recipe-ingredient.is-left-out")).toHaveCount(1);
});

test("a shared recipe is marked for this household only", async ({ page, context }) => {
  executeLocalSql("UPDATE recipe SET published_at = datetime('now'), published_by = 1 WHERE id = 1");
  await context.clearCookies();
  await context.addCookies([sessionCookie(2)]);
  await page.goto("/recipes/1");
  await leave(page, "vesi").click();
  await expect(putBack(page, "vesi")).toBeVisible();

  await context.clearCookies();
  await context.addCookies([sessionCookie(1)]);
  await page.goto("/recipes/1");
  await expect(leave(page, "vesi")).toBeVisible();
});

test("an ingredient edited away is refused on the page, and a private recipe is not found", async ({ page, context }) => {
  await page.goto("/recipes/1");
  executeLocalSql("DELETE FROM ingredient_line WHERE recipe_id = 1 AND ingredient_id = 2");
  await leave(page, "vesi").click();
  await expect(page.locator(".refused")).toHaveText("Ainesosaa ei ole enää tässä reseptissä.");
  // The page a refusal drew can still be ticked.
  await leave(page, "valkokaali").click();
  await expect(putBack(page, "valkokaali")).toBeVisible();

  await context.clearCookies();
  await context.addCookies([sessionCookie(2)]);
  const answer = await page.request.post("/recipes/1/pois", {
    form: { resepti: "1", aines: "3", toiminto: "jata" },
  });
  expect(answer.status()).toBe(404);
});

test("the shopping row's button leaves it out of that dish for good", async ({ page }) => {
  await listDish(page, 1, 1);
  await page.goto("/ostoslista");
  await openShoppingRow(page.locator(".shopping-item", { hasText: "valkokaali" }));
  await productSheet(page).getByRole("button", { name: "Jätä aina pois: Kaalilaatikko" }).click();
  await expect(page.locator(".shopping-left-out li")).toHaveText(/Kaalilaatikko\s*: valkokaali/);
  await page.goto("/recipes/1");
  await expect(putBack(page, "valkokaali")).toBeVisible();
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the tick still saves and comes back to the row", async ({ page }) => {
    await page.goto("/recipes/1?multiplier=2");
    await leave(page, "vesi").click();
    await expect(page).toHaveURL(/\/recipes\/1\?multiplier=2#pois-1-2$/);
    await expect(putBack(page, "vesi")).toBeVisible();
  });
});
