import { alternativeSets } from "./alternatives.ts";
import { boundedInChunks } from "./d1-query.ts";
import { phaseBucket } from "./recipe-phase.ts";
import type { Recipe, RecipeLine } from "./recipe-read.ts";

/**
 * The ingredients this household always leaves out of a recipe (#382).
 *
 * A habit of a kitchen, like `recipe-preference.ts`, so it is a row beside the
 * recipe and never a change to it: the editor, the JSON API and every other
 * household keep seeing the recipe as written.
 *
 * A mark names the recipe row a line is written on (the dish or one part) and
 * the ingredient. Not the line itself, because a save rewrites the lines and
 * the mark has to outlive that.
 */

export class OmissionRefused extends Error {}

/** What one recipe row leaves out: its id and the ingredients. */
export interface Omission {
  recipeId: number;
  ingredientIds: number[];
}

export function omissionKey(recipeId: number, ingredientId: number): string {
  return `${recipeId}:${ingredientId}`;
}

function ownRows(recipe: Recipe): Recipe[] {
  return [recipe, ...recipe.parts];
}

/** Every mark this household has on a dish and its parts. */
export async function omissionsFor(
  db: D1Database,
  householdId: number,
  recipe: Recipe,
): Promise<Set<string>> {
  const found = new Set<string>();
  for (const chunk of boundedInChunks(ownRows(recipe).map((one) => one.id), 1)) {
    const { results } = await db
      .prepare(
        `SELECT recipe_id, ingredient_id
           FROM recipe_ingredient_omission
          WHERE household_id = ?
            AND recipe_id IN (${chunk.map(() => "?").join(", ")})`,
      )
      .bind(householdId, ...chunk)
      .all<{ recipe_id: number; ingredient_id: number }>();
    for (const row of results) found.add(omissionKey(row.recipe_id, row.ingredient_id));
  }
  return found;
}

/** The dish as this household cooks it: the left-out lines are gone. */
export function withoutOmitted(recipe: Recipe, omitted: ReadonlySet<string>): Recipe {
  if (omitted.size === 0) return recipe;
  return {
    ...recipe,
    lines: recipe.lines.filter(
      (line) => !omitted.has(omissionKey(recipe.id, line.ingredientId)),
    ),
    parts: recipe.parts.map((part) => withoutOmitted(part, omitted)),
  };
}

/**
 * The marks that take one shopping row out of a dish for good.
 *
 * The list adds a dish and its parts together, so this answers for all of
 * them. Where the ingredient was bought as one option of a choice, the whole
 * choice goes: marking only that option would have the list buy the next one.
 */
export function omissionsForBought(
  recipe: Recipe,
  omitted: ReadonlySet<string>,
  ingredientId: number,
): Omission[] {
  return ownRows(recipe).flatMap((row) => {
    const kept = withoutOmitted({ ...row, parts: [] }, omitted);
    const sections = new Map<string, RecipeLine[]>();
    for (const line of kept.lines) {
      const section = String(phaseBucket(line.phase));
      sections.set(section, [...(sections.get(section) ?? []), line]);
    }
    const ingredientIds = [...sections.values()]
      .flatMap((lines) => alternativeSets(lines))
      .filter((set) => set.options[0]?.ingredientId === ingredientId)
      .flatMap((set) => set.options.map((line) => line.ingredientId));
    return ingredientIds.length === 0
      ? []
      : [{ recipeId: row.id, ingredientIds: [...new Set(ingredientIds)] }];
  });
}

/**
 * Leave ingredients out, or put them back. The state is said, never toggled,
 * so a double tap or two phones end where both of them asked.
 *
 * `recipe` is the dish the caller has already checked this household may read.
 */
export async function setOmitted(
  db: D1Database,
  householdId: number,
  recipe: Recipe,
  omissions: readonly Omission[],
  leaveOut: boolean,
): Promise<void> {
  const statements: D1PreparedStatement[] = [];
  for (const { recipeId, ingredientIds } of omissions) {
    const row = ownRows(recipe).find((one) => one.id === recipeId);
    for (const ingredientId of ingredientIds) {
      if (!row?.lines.some((line) => line.ingredientId === ingredientId)) {
        throw new OmissionRefused("Ainesosaa ei ole enää tässä reseptissä.");
      }
      statements.push(
        leaveOut
          // Selected from the recipe so one deleted meanwhile writes nothing.
          ? db
              .prepare(
                `INSERT INTO recipe_ingredient_omission (household_id, recipe_id, ingredient_id)
                 SELECT ?, recipe.id, ? FROM recipe WHERE recipe.id = ?
                 ON CONFLICT (household_id, recipe_id, ingredient_id) DO NOTHING`,
              )
              .bind(householdId, ingredientId, recipeId)
          : db
              .prepare(
                `DELETE FROM recipe_ingredient_omission
                  WHERE household_id = ? AND ingredient_id = ? AND recipe_id = ?`,
              )
              .bind(householdId, ingredientId, recipeId),
      );
    }
  }
  if (statements.length === 0) {
    throw new OmissionRefused("Ainesosaa ei ole enää tässä reseptissä.");
  }
  await db.batch(statements);
}
