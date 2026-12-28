import assert from "node:assert/strict";
import test from "node:test";

import { matchIngredients } from "../src/ingredient-match.ts";
import { draftFromJson } from "../src/intake.ts";

const FRIES = 931619776995170;
const CREAM = 2210000000000001;
const CHEESE = 1671097486759927;

const INGREDIENTS = [
  { id: CHEESE, name: "maustamaton tuorejuusto", recipeCount: 1 },
  { id: CREAM, name: "ranskankerma", recipeCount: 1 },
  { id: FRIES, name: "ranskanperunat (esim. tikkuperunat)", recipeCount: 1 },
];

/** What the review selects for one line of a model answer. */
function matched(
  ingredient_id: number | null,
  ingredient_name: string,
  ingredients = INGREDIENTS,
): number | null {
  const draft = draftFromJson(
    JSON.stringify({
      title: "Lehtitaikinakranssi",
      yield_portions: null,
      source_text: "180–200 g ranskankermaa",
      steps: [],
      lines: [{
        quantity: 180,
        quantity_max: 200,
        unit: "g",
        alt_quantity: null,
        alt_unit: null,
        alternative_group: null,
        ingredient_id,
        ingredient_name,
        source_line: "180–200 g ranskankermaa",
        section: null,
        phase: null,
        note: null,
      }],
    }),
    { route: "pasted", text: "180–200 g ranskankermaa" },
    "test",
  );
  return matchIngredients(draft, ingredients).lines[0]!.ingredientId;
}

test("a known name wins over a neighbouring row's id", () => {
  assert.equal(matched(FRIES, "ranskankerma"), CREAM);
  assert.equal(matched(FRIES, " Ranskankerma "), CREAM);
});

test("a name that is not in the list leaves the model's match alone", () => {
  assert.equal(matched(CHEESE, "tuorejuusto"), CHEESE);
  assert.equal(matched(CHEESE, ""), CHEESE);
});

test("a known name without an id is matched", () => {
  assert.equal(matched(null, "ranskankerma"), CREAM);
});

test("an id that belongs to nothing is not a match", () => {
  assert.equal(matched(42, "kylmäsavulohi"), null);
  assert.equal(matched(42, "ranskankerma"), CREAM);
});

test("of two names differing by capitals, the one chosen is kept", () => {
  const twins = [
    { id: 1, name: "Nakki", recipeCount: 1 },
    { id: 2, name: "nakki", recipeCount: 1 },
  ];
  assert.equal(matched(1, "nakki", twins), 1);
  assert.equal(matched(2, "nakki", twins), 2);
});
