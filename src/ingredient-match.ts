import type { IngredientSummary } from "./ingredients.ts";
import type { Draft, DraftLine } from "./intake.ts";

/**
 * Find the ingredient each line names. The model is shown names and answers
 * with a name; only this turns it into an id.
 *
 * A draft stored before that still carries an id the model copied from a list,
 * sometimes from the row next to the right one: `ranskankerma` with the id of
 * `ranskanperunat`. There an exact name wins, and beside any other name, which
 * only described the row, the old id stands.
 *
 * Applied when a draft is opened for review rather than when it is stored, so
 * an import that was already waiting is corrected as well.
 */
export function matchIngredients(
  draft: Draft,
  ingredients: IngredientSummary[],
): Draft {
  const byId = new Map(ingredients.map((entry) => [entry.id, fold(entry.name)]));
  const byName = new Map(ingredients.map((entry) => [fold(entry.name), entry.id]));

  return {
    ...draft,
    lines: draft.lines.map((line) => ({
      ...line,
      ingredientId: ingredientIdFor(line, byId, byName),
    })),
  };
}

function ingredientIdFor(
  line: DraftLine,
  byId: Map<number, string>,
  byName: Map<string, number>,
): number | null {
  const known = line.ingredientId === null ? undefined : byId.get(line.ingredientId);
  const name = fold(line.ingredientName);
  // Two rows can differ only by capitals; the one the model chose is kept.
  if (known !== undefined && known === name) return line.ingredientId;

  // An id that belongs to nothing would be refused at save, so it is no match.
  return byName.get(name) ?? (known === undefined ? null : line.ingredientId);
}

function fold(name: string): string {
  return name.trim().toLocaleLowerCase("fi");
}
