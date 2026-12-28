import assert from "node:assert/strict";
import test from "node:test";

import { castRecipe } from "../src/cast.ts";
import {
  omissionKey,
  omissionsFor,
  omissionsForBought,
  OmissionRefused,
  setOmitted,
  withoutOmitted,
} from "../src/recipe-omission.ts";
import { findReadableRecipe, type Recipe } from "../src/recipe-read.ts";
import { replaceRecipe, type LineToSave } from "../src/recipe-save.ts";
import { leftOutByDish, shoppingLinesFor, shoppingList } from "../src/shopping.ts";
import { migratedDatabase, type FakeD1 } from "./support/d1.ts";

/**
 * Ingredients a household always leaves out of a recipe (#382). The dish has
 * sugar in itself and in its part, and a "voi tai margariini" choice.
 */

const SUGAR = 1;
const BUTTER = 2;
const MARGARINE = 3;
const FLOUR = 4;

function kitchen(): FakeD1 {
  const fake = migratedDatabase();
  fake.sql.exec(`
    INSERT INTO household (id, name) VALUES (1, 'Koti'), (2, 'Naapuri');
    INSERT INTO member (id, household_id, google_sub, email, display_name) VALUES
      (1, 1, 'sub-1', 'eero@example.com', 'Eero'),
      (2, 2, 'sub-2', 'naapuri@example.com', 'Naapuri');
    INSERT INTO ingredient (id, name, created_by) VALUES
      (1, 'sokeri', 1), (2, 'voi', 1), (3, 'margariini', 1), (4, 'jauho', 1);
    INSERT INTO recipe (id, household_id, title, source_text, source_route,
                        created_by, updated_by, parent_id, part_position, published_at, published_by)
    VALUES
      (10, 1, 'Piirakka', '', 'pasted', 1, 1, NULL, NULL, '2026-12-01 00:00:00', 1),
      (11, 1, 'Täyte', '', 'pasted', 1, 1, 10, 1, NULL, NULL),
      (20, 1, 'Pulla', '', 'pasted', 1, 1, NULL, NULL, NULL, NULL);
    INSERT INTO ingredient_line
      (recipe_id, position, quantity, unit, ingredient_id, source_line, alternative_group)
    VALUES
      (10, 1, 1, 'dl', 1, '', NULL), (10, 2, 100, 'g', 2, '', 1),
      (10, 3, 100, 'g', 3, '', 1), (10, 4, 3, 'dl', 4, '', NULL),
      (11, 1, 2, 'dl', 1, '', NULL), (20, 1, 5, 'dl', 1, '', NULL);
    INSERT INTO recipe_step (recipe_id, position, text, ingredient_refs) VALUES
      (10, 1, 'Sekoita kuivat aineet.',
       '[{"ingredientId":1,"matchedText":"kuivat aineet","approxPosition":8},{"ingredientId":4,"matchedText":"kuivat aineet","approxPosition":8}]'),
      (11, 1, 'Vatkaa täyte.', NULL);
    INSERT INTO planned_batch (id, instance_key, household_id, recipe_id, multiplier, created_by) VALUES
      (1, 'a', 1, 10, 1, 1), (2, 'b', 1, 20, 1, 1), (3, 'c', 2, 10, 1, 2);
  `);
  return fake;
}

async function dish(fake: FakeD1, householdId = 1, id = 10): Promise<Recipe> {
  const recipe = await findReadableRecipe(fake.db, householdId, id);
  assert.ok(recipe);
  return recipe;
}

async function bought(fake: FakeD1, householdId: number, batches: number[]) {
  const lines = await shoppingLinesFor(fake.db, householdId, batches);
  return Object.fromEntries(shoppingList(lines).map((item) => [item.name, item.total]));
}

test("a marked part leaves the same ingredient in the dish and in other dishes", async () => {
  const fake = kitchen();
  const before = await bought(fake, 1, [1, 2]);
  assert.equal(before["sokeri"], "8 dl");

  await setOmitted(fake.db, 1, await dish(fake), [{ recipeId: 11, ingredientIds: [SUGAR] }], true);
  assert.equal((await bought(fake, 1, [1, 2]))["sokeri"], "6 dl");
  assert.deepEqual(leftOutByDish(await shoppingLinesFor(fake.db, 1, [1, 2])), [
    { recipeId: 10, title: "Piirakka", names: ["sokeri"] },
  ]);
});

test("a mark is one household's own, on a recipe it only reads", async () => {
  const fake = kitchen();
  await setOmitted(fake.db, 2, await dish(fake, 2), [{ recipeId: 10, ingredientIds: [FLOUR] }], true);

  assert.equal((await bought(fake, 2, [3]))["jauho"], undefined);
  assert.equal((await bought(fake, 1, [1]))["jauho"], "3 dl");
  assert.equal((await omissionsFor(fake.db, 1, await dish(fake))).size, 0);
});

test("saying it twice is one mark, and putting back is safe twice too", async () => {
  const fake = kitchen();
  const recipe = await dish(fake);
  const mark = [{ recipeId: 10, ingredientIds: [FLOUR] }];
  await setOmitted(fake.db, 1, recipe, mark, true);
  await setOmitted(fake.db, 1, recipe, mark, true);
  assert.deepEqual(
    [...await omissionsFor(fake.db, 1, recipe)],
    [omissionKey(10, FLOUR)],
  );
  await setOmitted(fake.db, 1, recipe, mark, false);
  await setOmitted(fake.db, 1, recipe, mark, false);
  assert.equal((await omissionsFor(fake.db, 1, recipe)).size, 0);
});

test("the shopping row's button takes the whole choice, and every part", async () => {
  const fake = kitchen();
  const recipe = await dish(fake);
  assert.deepEqual(omissionsForBought(recipe, new Set(), SUGAR), [
    { recipeId: 10, ingredientIds: [SUGAR] },
    { recipeId: 11, ingredientIds: [SUGAR] },
  ]);
  const choice = omissionsForBought(recipe, new Set(), BUTTER);
  assert.deepEqual(choice, [{ recipeId: 10, ingredientIds: [BUTTER, MARGARINE] }]);

  await setOmitted(fake.db, 1, recipe, choice, true);
  const list = await bought(fake, 1, [1]);
  assert.equal(list["voi"], undefined);
  assert.equal(list["margariini"], undefined);
});

test("an ingredient the recipe does not have is refused and nothing is stored", async () => {
  const fake = kitchen();
  const recipe = await dish(fake);
  for (const mark of [
    [{ recipeId: 11, ingredientIds: [SUGAR, FLOUR] }],
    [{ recipeId: 20, ingredientIds: [SUGAR] }],
    [{ recipeId: 10, ingredientIds: [Number.NaN] }],
    [],
  ]) {
    await assert.rejects(() => setOmitted(fake.db, 1, recipe, mark, true), OmissionRefused);
  }
  assert.equal(
    fake.sql.prepare("SELECT count(*) AS n FROM recipe_ingredient_omission").get()!["n"],
    0,
  );
});

test("a mark outlives an edit, and goes with the recipe", async () => {
  const fake = kitchen();
  await setOmitted(fake.db, 1, await dish(fake, 1, 20), [{ recipeId: 20, ingredientIds: [SUGAR] }], true);

  const line: LineToSave = {
    quantity: 7, quantityMax: null, unit: "dl", altQuantity: null, altUnit: null,
    ingredient: { kind: "existing", id: SUGAR }, sourceLine: "7 dl sokeria",
    section: null, phase: null, alternativeGroup: null, formIndex: 0,
  };
  const { revision } = await dish(fake, 1, 20);
  await replaceRecipe(
    fake.db,
    { id: 1, householdId: 1, displayName: "Eero", email: "eero@example.com", isAdmin: false },
    20,
    revision,
    {
      title: "Pulla", yieldPortions: null, sourceText: "", sourceRoute: "pasted",
      structuredBy: null, lines: [line],
      steps: [{ text: "Leivo.", section: null, phase: null, refs: [] }], categories: [],
    } as unknown as Parameters<typeof replaceRecipe>[4],
  );
  assert.equal((await dish(fake, 1, 20)).lines[0]!.quantity, 7);
  assert.equal((await bought(fake, 1, [2]))["sokeri"], undefined);

  fake.sql.exec("DELETE FROM planned_batch WHERE recipe_id = 20; DELETE FROM recipe WHERE id = 20");
  assert.equal(
    fake.sql.prepare("SELECT count(*) AS n FROM recipe_ingredient_omission").get()!["n"],
    0,
  );
});

test("Cast is sent the dish without what is left out", async () => {
  const fake = kitchen();
  const recipe = await dish(fake);
  const sent = castRecipe(withoutOmitted(recipe, new Set([omissionKey(10, SUGAR)])), 1);
  assert.deepEqual(sent.ingredients.map((group) => group.items), [
    ["100 g voi tai 100 g margariini", "3 dl jauho"],
    ["2 dl sokeri"],
  ]);
  assert.equal(sent.instructions[0]!.items[0], "Sekoita kuivat aineet (3 dl jauho).");
});
