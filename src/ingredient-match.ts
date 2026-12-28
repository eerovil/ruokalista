import type { IngredientSummary } from "./ingredients.ts";
import type { Draft, DraftLine } from "./intake.ts";

/**
 * Hold the model's ingredient id against the name it wrote beside it.
 *
 * The model picks an ingredient by copying a 16-digit id out of a long list,
 * and it can copy the id from the row above or below. That is how "180–200 g
 * ranskankermaa" came back named `ranskankerma` with the id of
 * `ranskanperunat`. A name that is exactly a known ingredient's is therefore
 * the stronger evidence. Any other name is only a description of the row
 * (`tuorejuusto` for `maustamaton tuorejuusto`), so there the id stands.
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
