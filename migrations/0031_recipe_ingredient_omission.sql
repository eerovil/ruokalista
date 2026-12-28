-- The ingredients a household always leaves out of a recipe (#382).
--
-- A row is this kitchen's own habit, the same kind of fact as
-- recipe_preference: never the recipe's, so it is never shown to a household
-- the recipe is shared with, and it works for a recipe this one cannot edit.
--
-- recipe_id is the recipe row the line is written on, the dish or one part of
-- it, so leaving the sugar out of the cream keeps it in the base. Keyed by the
-- ingredient rather than the line because every save rewrites the lines.
CREATE TABLE recipe_ingredient_omission (
  id INTEGER PRIMARY KEY,
  household_id INTEGER NOT NULL REFERENCES household(id) ON DELETE CASCADE,
  recipe_id INTEGER NOT NULL REFERENCES recipe(id) ON DELETE CASCADE,
  ingredient_id INTEGER NOT NULL REFERENCES ingredient(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX recipe_ingredient_omission_unique
  ON recipe_ingredient_omission(household_id, recipe_id, ingredient_id);
