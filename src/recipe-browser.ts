import { CATEGORY_STYLE, categoryFilter, type Vocabulary } from "./categories.ts";
import {
  cookedRecord,
  everyoneRecord,
  type CookHistory,
  type EveryoneCookHistory,
} from "./cook-history.ts";
import { shortDate } from "./dates.ts";
import recipeBrowserClient from "./generated/recipe-browser.ts";
import { html, raw, type Raw } from "./html.ts";
import { recipeImage } from "./recipe-picture.ts";
import type { RecipeSummary } from "./recipe-read.ts";

/**
 * The one recipe browser (#307).
 *
 * Browsing recipes is one thing the household does, and it was two: `/recipes`
 * had the search and the category chips, while `/picker` — the screen somebody
 * is actually standing on when they want to find a dish — had a search box and
 * nothing else. This module is the single surface both go through, so a filter
 * or a sort added here appears on every screen that lists recipes rather than
 * on whichever one it was written for.
 *
 * What a screen keeps for itself is what a row *does*: `/recipes` opens the
 * recipe and offers the bulk tick, `/picker` plans it at a multiplier. That
 * arrives as `row(recipe, card)` — the card is built here so both screens show
 * a recipe the same way, and the screen decides only what surrounds it.
 *
 * `/picker` went with the meal calendar (#345); `/recipes` is the one screen
 * left; a dish goes onto the to-do list from its row there or its own page. The
 * `carried` fields and the row callback stay, because they cost nothing and a
 * second browsing screen would need them again.
 *
 * The three controls are links and a form, not script: the state is in the URL,
 * so it survives the back button, a bookmark and a reload. `recipe-browser.ts`
 * in `src/client/` adds instant text filtering on top of that, and takes
 * nothing away when it is absent.
 */

export const SORTS = ["uusin", "kokattu", "muut", "unohtuneet"] as const;
export type SortKey = (typeof SORTS)[number];

export const DEFAULT_SORT: SortKey = "uusin";

const SORT_LABELS: Record<SortKey, string> = {
  uusin: "Uusimmat",
  kokattu: "Viimeksi kokatut",
  muut: "Muut kokanneet viimeksi",
  unohtuneet: "Kauan kokkaamatta",
};

/** What the reader has asked this list to show, and in what order. */
export interface BrowseState {
  query: string;
  category: string | null;
  sort: SortKey;
  /**
   * Whether the reader has asked to see only this household's own recipes
   * (#335). Only `/recipes` mixes shared dishes in and offers the switch; the
   * picker keeps its own order and ignores this.
   */
  hideShared: boolean;
  /**
   * Whether the reader has asked to see only empty recipes (#340) — the
   * name-only saves still waiting for their ingredients and method. Like
   * `hideShared`, only `/recipes` offers it.
   */
  onlyEmpty: boolean;
}

/** The query value that hides shared recipes, and the one that shows them. */
export const HIDE_SHARED = "piilota";
export const SHOW_SHARED = "nayta";

/** The query value that narrows the list to empty recipes (`tyhjat=vain`). */
export const ONLY_EMPTY = "vain";

/**
 * The category a list was asked to show, or null for all of them.
 * An unknown slug is read as no filter rather than as an empty list.
 */
export function askedCategory(
  vocabulary: Vocabulary,
  value: string | null,
): string | null {
  return value !== null && vocabulary.has(value) ? value : null;
}

/** An unknown order is the default one, for the same reason. */
export function askedSort(value: string | null): SortKey {
  return SORTS.includes(value as SortKey) ? (value as SortKey) : DEFAULT_SORT;
}

/**
 * Read the browse state from wherever this request carries it — a query string
 * on a screen, form fields on the post that comes back to one.
 */
export function browseState(
  vocabulary: Vocabulary,
  read: (name: string) => string | null,
): BrowseState {
  return {
    query: read("q") ?? "",
    category: askedCategory(vocabulary, read("kategoria")),
    sort: askedSort(read("jarjestys")),
    hideShared: read("jaetut") === HIDE_SHARED,
    onlyEmpty: read("tyhjat") === ONLY_EMPTY,
  };
}

export function browseStateFrom(
  vocabulary: Vocabulary,
  params: URLSearchParams,
): BrowseState {
  return browseState(vocabulary, (name) => params.get(name));
}

/** The fields a form has to carry so a post comes back to the same list. */
export function browseFields(state: BrowseState): Raw {
  return html`<input
      type="hidden"
      name="q"
      class="browse-carried"
      value="${state.query}"
    />
    ${state.category === null
      ? ""
      : html`<input type="hidden" name="kategoria" value="${state.category}" />`}
    ${state.sort === DEFAULT_SORT
      ? ""
      : html`<input type="hidden" name="jarjestys" value="${state.sort}" />`}
    ${state.hideShared
      ? html`<input type="hidden" name="jaetut" value="${HIDE_SHARED}" />`
      : ""}
    ${state.onlyEmpty
      ? html`<input type="hidden" name="tyhjat" value="${ONLY_EMPTY}" />`
      : ""}`;
}

function inCategory(
  summaries: readonly RecipeSummary[],
  category: string | null,
): RecipeSummary[] {
  if (category === null) return [...summaries];
  return summaries.filter((recipe) => recipe.categories.includes(category));
}

/**
 * Order the list the way the reader asked.
 *
 * A recipe nobody has cooked has no last-cooked day at all, and the two orders
 * put it where it means something rather than where a null sorts: last under
 * "viimeksi kokatut", because there is nothing recent about it, and first under
 * "kauan kokkaamatta", because nothing has been longer. The sort is stable, so
 * within either group the list keeps the order it arrived in — newest first for
 * a household's own dishes, and its own recipes still ahead of shared ones.
 *
 * "Muut kokanneet viimeksi" (#368) is "viimeksi kokatut" read off the other
 * households' cooking instead of this one's: what the neighbours made lately
 * comes first, and a dish no other household has cooked goes last.
 */
export function sortRecipes(
  recipes: readonly RecipeSummary[],
  sort: SortKey,
  history: CookHistory,
  everyone: EveryoneCookHistory = new Map(),
): RecipeSummary[] {
  const ordered = [...recipes];
  if (sort === DEFAULT_SORT) return ordered;

  const recentFirst = sort !== "unohtuneet";
  const cooked = (recipe: RecipeSummary) =>
    sort === "muut"
      ? everyoneRecord(everyone, recipe.id).othersLastCooked
      : cookedRecord(history, recipe.id).lastCooked;

  return ordered.sort((a, b) => {
    const left = cooked(a);
    const right = cooked(b);
    if (left === right) return 0;
    if (left === null) return recentFirst ? 1 : -1;
    if (right === null) return recentFirst ? -1 : 1;
    return recentFirst ? right.localeCompare(left) : left.localeCompare(right);
  });
}

/** Where this browser is, and what every link it draws has to carry. */
export interface BrowseScreen {
  /** The screen's own path, which the form and every chip points back at. */
  path: string;
  /** Query fields this screen cannot lose (the old picker's day and meal). */
  carried?: Record<string, string>;
}

export interface BrowseOptions {
  state: BrowseState;
  vocabulary: Vocabulary;
  /** Everything matching the text search, before the category narrows it. */
  matching: readonly RecipeSummary[];
  history: CookHistory;
  /** Every household's cooking (#368): the total, and the others' latest. */
  everyone: EveryoneCookHistory;
  /** Whose screen this is, so another household's recipe says whose it is. */
  viewerHouseholdId: number;
  /** The `<ul>`'s classes: the list's own look is the screen's to keep. */
  listClass: string;
  /**
   * What one row holds: the shared card, and whatever this screen lets it do.
   * The `<li>` around it is the browser's, so every list is filterable alike.
   */
  row: (recipe: RecipeSummary, card: Raw) => Raw;
  /** What surrounds the list here — the recipe list's bulk form, or nothing. */
  wrap?: (list: Raw) => Raw;
  /** Any further control this screen adds under the order chips. */
  filters?: Raw;
  /** Said between the filters and the list, after a bulk action. */
  notice?: Raw;
  /** What this list calls its contents in a refusal. */
  noun?: string;
  /** What to say when the household has nothing here at all. */
  emptyAll: string;
  /** The way out of an empty filtered list, and of an empty screen. */
  emptyAction?: Raw;
  resetLabel?: string;
}

/**
 * The whole browse surface: search, chips, the list, and what to say when
 * nothing matches.
 */
export function recipeBrowser(
  screen: BrowseScreen,
  options: BrowseOptions,
): Raw {
  const { state, vocabulary, history } = options;
  const noun = options.noun ?? "reseptiä";
  const recipes = sortRecipes(
    inCategory(options.matching, state.category),
    state.sort,
    history,
    options.everyone,
  );
  const link = (changed: Partial<BrowseState>) =>
    browseHref(screen, { ...state, ...changed });

  const list = html`<ul class="${options.listClass}">
    ${recipes.map(
      (recipe) => html`<li data-haku="${searchKey(recipe)}">
        ${options.row(recipe, recipeCard(options, recipe))}
      </li>`,
    )}
  </ul>`;

  return html`<div
    class="browse"
    data-recipe-browser
    data-none="${`Haku "%s" ei löytänyt yhtään ${noun}.`}"
  >
    <form method="get" action="${screen.path}" class="browse-search">
      ${carriedFields(screen)}
      ${state.category === null
        ? ""
        : html`<input type="hidden" name="kategoria" value="${state.category}" />`}
      ${state.sort === DEFAULT_SORT
        ? ""
        : html`<input type="hidden" name="jarjestys" value="${state.sort}" />`}
      ${state.hideShared
        ? html`<input type="hidden" name="jaetut" value="${HIDE_SHARED}" />`
        : ""}
      ${state.onlyEmpty
        ? html`<input type="hidden" name="tyhjat" value="${ONLY_EMPTY}" />`
        : ""}
      <input
        type="search"
        name="q"
        value="${state.query}"
        placeholder="Hae nimellä"
        aria-label="Hae nimellä"
      />
      <button type="submit" class="browse-go">Hae</button>
    </form>
    ${categoryFilter(
      vocabulary,
      (slug) => link({ category: slug }),
      state.category,
      availableCategories(options.matching),
    )}
    ${sortFilter(link, state.sort)}
    ${options.filters ?? ""}
    ${options.notice ?? ""}
    ${recipes.length === 0
      ? html`<div class="nothing">
          <p class="empty">
            ${state.category !== null
              ? `Kategoriassa ${vocabulary.label(state.category)} ei ole yhtään ${noun}.`
              : state.query.trim() === ""
                ? options.emptyAll
                : `Haku "${state.query.trim()}" ei löytänyt yhtään ${noun}.`}
          </p>
          ${state.category === null && state.query.trim() === ""
            ? (options.emptyAction ?? "")
            : html`<p>
                <a href="${browseHref(screen, { ...state, query: "", category: null })}"
                  >${options.resetLabel ?? "Näytä kaikki reseptit"}</a
                >
              </p>`}
        </div>`
      : (options.wrap ?? ((inner: Raw) => inner))(list)}
    <p class="empty browse-none" hidden></p>
    <script>${raw(recipeBrowserClient)}</script>
    ${BROWSE_STYLE} ${CATEGORY_STYLE}
  </div>`;
}

/** One recipe, drawn the same way wherever it is browsed. */
function recipeCard(options: BrowseOptions, recipe: RecipeSummary): Raw {
  return html`${recipeImage(recipe, "thumb")}
    <span class="recipes-text">
      <span class="recipes-title">${recipe.title}</span>
      <span class="meta"
        >${cookLine(options.history, recipe, options.everyone, options.state.sort)}</span
      >
      <span class="meta">${metaLine(options, recipe)}</span>
    </span>`;
}

/**
 * Where a recipe came from: when it was imported and by whom, or — on one
 * somebody else shared — whose kitchen it is. Categories last.
 *
 * Its own line under the cooking one, rather than joined onto it. Two short
 * muted lines fit a phone where one long one wraps anyway, and this line has to
 * stay: a member removed from the household keeps their name on the recipes
 * they wrote (#187), and the recipe list is where that is visible.
 */
function metaLine(options: BrowseOptions, recipe: RecipeSummary): string {
  const parts =
    recipe.householdId === options.viewerHouseholdId
      ? [finnishDate(recipe.createdAt), recipe.createdBy]
      : [recipe.householdName];
  if (recipe.categories.length > 0) {
    parts.push(
      recipe.categories.map((slug) => options.vocabulary.label(slug)).join(", "),
    );
  }
  return parts.join(" · ");
}

/** `2026-08-25 06:12:00` as `25.8.2026`. */
function finnishDate(timestamp: string): string {
  const [date] = timestamp.split(" ");
  const parts = (date ?? "").split("-");
  if (parts.length !== 3) return timestamp;

  const [year, month, day] = parts as [string, string, string];
  return `${Number(day)}.${Number(month)}.${year}`;
}

/**
 * How a recipe's cooking reads on a row: this kitchen's own first, then how
 * many times it has been cooked everywhere (#368).
 *
 * The total is left off when it says nothing new — when nobody else has
 * cooked the dish, it is this kitchen's own count again. Under "muut
 * kokanneet viimeksi" the row also says the day the order is sorted by, or
 * the list would look shuffled.
 */
export function cookLine(
  history: CookHistory,
  recipe: RecipeSummary,
  everyone: EveryoneCookHistory = new Map(),
  sort: SortKey = DEFAULT_SORT,
): string {
  const record = cookedRecord(history, recipe.id);
  const all = everyoneRecord(everyone, recipe.id);
  const parts =
    record.times === 0 || record.lastCooked === null
      ? ["Ei vielä kokattu"]
      : [`Kokattu ${record.times}×`, `viimeksi ${shortDate(record.lastCooked)}`];
  if (all.times > record.times) parts.push(`kaikkiaan ${all.times}×`);
  if (sort === "muut" && all.othersLastCooked !== null) {
    parts.push(`muut viimeksi ${shortDate(all.othersLastCooked)}`);
  }
  return parts.join(" · ");
}

/**
 * The lowercased text the browser's instant search matches a row against.
 *
 * The recipe's name and nothing else, because that is exactly what the server
 * matches in `recipe-read.ts::filterByTitle` and the box says **Hae nimellä**.
 * The instant search is an enhancement of `?q=`, not a second search with its
 * own idea of a match: a name that finds a dish with script has to find it
 * without, or the fallback is a different feature wearing the same box. It
 * briefly also matched the sharing household's name, which made `Naapuri` a
 * query that worked one way and not the other.
 *
 * Finnish folding in memory, for the same reason the server does it there:
 * SQLite's case-insensitivity is ASCII-only, and Ä is not ASCII. The browser's
 * own `toLowerCase` agrees with this for the Finnish alphabet.
 */
export function searchKey(recipe: RecipeSummary): string {
  return recipe.title.toLocaleLowerCase("fi");
}

function availableCategories(recipes: readonly RecipeSummary[]): string[] {
  return [...new Set(recipes.flatMap((recipe) => recipe.categories))];
}

/**
 * The order chips, drawn as the category chips are and for the same reason: a
 * chosen order is a place, so it survives a reload and needs no script. Three
 * of them, and a fourth since #368 asked for it: what other households
 * cooked lately.
 */
function sortFilter(
  link: (changed: Partial<BrowseState>) => string,
  current: SortKey,
): Raw {
  return html`<nav class="browse-sort" aria-label="Järjestys">
    ${SORTS.map(
      (sort) => html`<a
        class="${sort === current ? "chip is-on" : "chip"}"
        href="${link({ sort })}"
        ${sort === current ? raw('aria-current="page"') : ""}
        >${SORT_LABELS[sort]}</a
      >`,
    )}
  </nav>`;
}

function carriedFields(screen: BrowseScreen): Raw {
  return html`${Object.entries(screen.carried ?? {}).map(
    ([name, value]) => html`<input type="hidden" name="${name}" value="${value}" />`,
  )}`;
}

/** One address for one browse state, so every control builds links alike. */
export function browseHref(screen: BrowseScreen, state: BrowseState): string {
  const params = new URLSearchParams(screen.carried ?? {});
  if (state.query.trim() !== "") params.set("q", state.query);
  if (state.category !== null) params.set("kategoria", state.category);
  if (state.sort !== DEFAULT_SORT) params.set("jarjestys", state.sort);
  if (state.hideShared) params.set("jaetut", HIDE_SHARED);
  if (state.onlyEmpty) params.set("tyhjat", ONLY_EMPTY);
  const search = params.toString();
  return search === "" ? screen.path : `${screen.path}?${search}`;
}

/**
 * The browser's own rules. The chip row's are `CATEGORY_STYLE`'s, which this
 * screen already loads — the order chips deliberately reuse them rather than
 * inventing a second chip.
 */
export const BROWSE_STYLE = html`<style>
  .browse-search {
    display: flex;
    gap: 0.4rem;
  }
  .browse-sort {
    margin-top: -0.6rem;
  }
  /* A row the instant search has filtered out. Said here because .recipes a
     sets a display of its own. */
  .browse li[hidden] {
    display: none;
  }
  .browse-none {
    margin: 1.5rem 0;
    text-align: center;
  }
  .recipes-title {
    overflow-wrap: break-word;
  }
</style>`;
