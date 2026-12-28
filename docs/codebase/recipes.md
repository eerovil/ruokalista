# Recipes, parts and scaling

The recipe row, multipart dishes, cooking-order phases, portion scaling and the
finish-state screens (delete, ingredient rename) — everything downstream of a
saved recipe. See `docs/codebase/intake.md` for how a draft becomes one and
`docs/codebase/recipe-images.md` for the picture that rides alongside it.

## Finish states

Deleting a recipe is a two-step: `GET /recipes/:id/delete` asks, naming the
parts that go with it, and only the POST from that screen deletes. The editor
links to it rather than submitting.

The ingredient list is read-first — each row is the name and how many recipes
use it, and the row *is* the disclosure that reveals the rename box. A list of
live text boxes read as a form nobody had finished filling in.

Intake's progress is counted, not dumped: the island reads the streaming JSON
and shows "Uunikaali · 5 ainesta · 2 vaihetta" rather than the raw bytes. Note
that `STREAMING_ISLAND` (`src/intake-screens.ts`) is a template literal, so **a
backslash in it is eaten before the browser sees it** — no regular expressions
in that script.

## Parts of a dish

A lasagne is a jauhelihakastike and a juustokastike. Each part is an ordinary
`recipe` row with `parent_id` set — not a second kind of record. Parts are
excluded from the recipe list and the picker, so only dishes can be planned.

The model marks parts by writing a name into each line's and step's `section`
field; `saveRecipe` turns distinct names into child recipes. Nothing carries a
section once saved, which is why the editor has no part field: a saved part is a
recipe you edit on its own screen.

That screen had no way in. Parts are off the recipe list and out of the picker,
and the dish's own editor never mentioned that it had any, so reaching a part's
editor meant knowing its id (issue #231). This change proposes the missing link
and nothing more: `editorForm` (`src/recipe-editor.ts`) grows an **Osat** block —
each part named, with how many ingredients and steps it holds, and a *Muokkaa*
link to its own editor. It sits above the form, because a part opens on a screen
of its own and that is a way out of this one; putting it before anything
editable means it is read before there is anything typed here to lose. It is
left out of a prompt edit's review, where the parts are being changed inside
this very form. A part's editor gains the line back the other way — *← Osa
ruokalajia Lasagne*, linking to the dish's editor — which is also what says
which of three parts is open, and saving a part now lands on the dish's page
rather than the part's own, because a part is only ever opened from the dish and
the change is a piece of it. `Recipe.parentTitle` (`src/recipes.ts`) is read in
the same query as the rest of the row so that line costs no second load.

Issue #208 proposes the one exception, and it is narrow: a prompt edit is shown
the whole dish, parts and all, so its review does carry the field and
`replaceRecipe` does write the parts a submitted recipe names. The editor still
renders no part field and still submits no section, so nothing about editing by
hand changes. See [Changing a recipe with a sentence](#changing-a-recipe-with-a-sentence-issue-208).

See `docs/adr/0002-a-part-is-a-recipe.md`, including what it deliberately does
not decide — scaling parts with the parent is still open (parts are shown
exactly as written, unscaled, alongside a scaled parent).

### A dish can own nothing but its parts (issue #184)

Proposed here. Once the parts are recipe rows of their own, a dish written
entirely in named parts keeps no ingredient line at all — only a title, its
method and its parts. `validateRecipe` (`src/recipe-save.ts`) refuses a recipe
with no lines, which left that dish openable in the editor and impossible to
save: *Reseptissä pitää olla ainakin yksi aines.* This change gives the
function a `hasParts` option and the editor passes `recipe.parts.length > 0`,
so the rule asks the question it meant to ask — is this recipe empty? — rather
than counting only one of the two places a recipe's content can be. The
refusal's wording moves with it: *Reseptissä pitää olla ainakin yksi aines tai
osa.*

The option is off by default, which is what keeps the import path honest. A
draft's `lines` carries every part's lines along with the dish's, because the
parts do not exist yet and a `section` name is all that marks them — so an
empty array there really is an empty recipe. `saveRecipe` and
`src/batch-intake.ts` therefore refuse exactly what they refused before, and
only the editor waives the rule, only for a recipe whose parts it has already
loaded. Passing the answer in rather than counting the parts inside
`replaceRecipe` avoids a second query for something the editor knows.

The editor's **Tallenna muutokset** moves into a sticky bar in the same change
(`.save-bar` in `src/html.ts`, named `.editor-actions` until #217 made it
shared), because the editor is long enough that on a phone the button sat
several screens below whatever was being changed. The placement is CSS only —
`position: sticky` clear of the fixed tab strip — so a browser without it gets
today's behaviour. See [screens](screens.md) for the bar as it now stands.

### A recipe may be nothing but its name (issue #211)

Proposed here, and it widens the rule above. Somebody remembers the name of a
dish and has the recipe nowhere near them; they want it in the store now and
written down later. This pull request adds an `allowEmpty` option to
`validateRecipe` (`src/recipe-save.ts`) and an optional `options` argument to
`saveRecipe`, so a recipe with no lines, no parts and no method is a legitimate
thing to write.

Two callers pass it and no others. The quick save on `/intake`
(`src/intake-screens.ts::quickSaveScreen`) passes it because saving nothing but
a name is the whole point of it. The editor
(`src/recipe-editor.ts::saveEditForm`) passes it because otherwise that recipe
would be a dead end: its first edit may well add only a portion count or a
method step, and the old rule would have refused that save. The cost is that the
editor no longer refuses emptying a recipe out — that refusal, and the test that
held it, go with this change.

The import paths still pass nothing, so they refuse exactly what they refused
before. That is deliberate and it is the reason the option is opt-in rather than
a removed rule: on an import an empty `lines` means the model gave back nothing
usable, and writing that quietly would turn a failed import into a recipe
nobody asked for.

### An empty recipe stays at home (issue #340)

A dish is **empty** when it has no ingredient line, or no step, on itself or
on any of its parts. `src/recipe-publish.ts::emptyDishSql` is the one
definition, and `RecipeSummary.empty` carries it to the screens.

- It cannot be published or shared. The bulk **Julkaise valitut** publishes
  the rest and refuses naming the empty ones; the sharing form refuses outright.
- Another household never sees one. `readableRecipeScope` drops it even when
  it was published or shared before it was emptied, so it reappears once it
  has both ingredients and a method again. A household that already has it
  planned keeps it, so emptying a dish never strands somebody's meal.
- The list marks it with a **Tyhjä** badge, and **Näytä vain tyhjät**
  (`tyhjat=vain`, `BrowseState.onlyEmpty`) narrows the list to them. Unlike the
  shared switch it is not remembered: it is an errand, not a view.

### Cooking order has a phase (issue #58, decision #50, ADR-0003)

Parent-level content on a multipart dish — a line or step that belongs to the
dish itself, not to a named part — can carry a cooking-order meaning:
`RecipePhase = "before_parts" | "after_parts" | null` (`src/recipe-phase.ts`,
narrowed by `recipePhase()`). The cooking view (`src/recipes.ts::recipeBody`,
via `body()`) renders parent content marked `before_parts` (or `null`), then
each named part in its existing order, then parent content marked
`after_parts`. It is only a rendering order, not a general sequence or
dependency graph, and named parts never carry a phase of their own — only
parent-level lines and steps do.

`NULL` means "unclassified", not "the model chose before_parts".
`migrations/0004_semantic_phases.sql` leaves every existing line and step
`NULL`, and the cooking view keeps unclassified parent content in its old
parent-first position (bucketed with `before_parts`), so the migration does not
visibly reorder an existing recipe. The editor lets a member reclassify legacy
rows deliberately.

`phaseSelect` (`src/line-form.ts`) renders the "Milloin tämä tehdään?" select,
but only where it can mean something: `lineRows`/`lineRow` take a `phases`
option, passed as `phases: multipart` for an intake draft
(`src/intake-screens.ts`) and `phases: recipe.parts.length > 0` in the editor
(`src/recipe-editor.ts`), and gated further so a line already inside a named
part (`values.section.trim() !== ""`) gets no phase select. A single-dish draft
or recipe must never offer one — getting this narrow enough mattered in
practice, since a phase select and the ingredient select share a `select`
element and a locator that means "the ingredient select" breaks if a second
`select` appears on the same row.

## An ingredient named in a step (issue #120)

This pull request proposes letting a preparation step point at the ingredients
it names, so a cook can reveal an amount without looking back up the screen.
`src/ingredient-refs.ts` owns the whole idea and is the file to read first.

A reference is deliberately thin, and both omissions are the point:

- **No amount.** The `ingredient_line` row stays the only place a quantity
  lives, so a different portion count and a later edit to a line both come
  through on their own. Nothing has to be kept in step.
- **All amounts for an ingredient.** Nothing stops a recipe listing one
  ingredient twice — salt at two stages, oil to fry in and oil for the dressing
  — and the model's line choice is not independently verified. A mention
  therefore names the ingredient, and the screen reveals every distinct stated
  amount from that recipe's rows (`2 rkl / 1 dl`). Blank amounts are dropped and
  identical amounts collapse. Showing both cannot confidently give the cook the
  wrong single instruction.
- **No character range.** A stored `start`/`end` would be wrong the moment
  somebody fixed a typo earlier in the sentence. What is stored is the wording
  that was matched and roughly where it was; `resolveMentions` finds it again in
  whatever the text says now, taking the occurrence nearest the recorded
  position. Anything that cannot be placed — wording edited away, two references
  that partly overlap — is left as plain text, because linking the wrong word is
  worse than linking no word. References on exactly the same words are not a
  clash: since #376 they form one group (see below).

An occurrence has to be a **word of its own**, not a substring: a reference for
`suola` must not go on matching after the step becomes "Lisää suolakurkut", or
the salt amount lands in the middle of a word about gherkins. The boundary test
is Unicode-aware (`\p{L}\p{N}\p{M}`), because an ASCII rule would treat `ö` as a
boundary and match `suola` inside `suolaöljy`. Finnish inflection is unaffected:
the wording stored is the wording the step used, so `tomaatit` is matched as
`tomaatit` rather than derived from `tomaatti` — and a step later re-inflected
to `tomaatteja` loses the link, which is the harmless half of the trade.

The reference exists in two shapes and `saveRecipe` is where one becomes the
other. A **draft** reference (`DraftIngredientRef`) points at an ingredient line
by its *index*, because on an import half the ingredients do not have ids yet;
a **saved** one (`StepIngredientRef`) carries the `ingredient` id. The editor
converts back to indexes when it renders, since a form row is the thing a member
can move or retype and an index survives both.

An index alone is not enough, though: it says *where* an ingredient sits on the
form, not *which* one it is. So the editor also sends `expectedIngredientId`,
the ingredient the reference was made against, and `resolveStepRefs`
(`src/recipe-save.ts`) asks the question the mention actually asks — does this
step's own recipe row still have a line with that ingredient? The row is only a
handle: with a duplicated ingredient the editor has to hang the mention on one
of the rows and picks the first, so repointing *that* row while another still
carries the ingredient leaves the mention true and it survives. Change the only
tomato line to paprika and a step saying "tomaatit" has nothing left to name, so
it goes back to being plain text rather than quietly revealing paprika's amount.
Renaming an ingredient keeps its id, so a rename keeps its mentions — the same
rule, the other way up. The field is null on an import, where no id existed to
expect.

Asking about "this step's own recipe row" is also what refuses a cross-part
move, with no separate check: a line that ended up in a different part is not in
that list, so a reference to it resolves to nothing. A part is a recipe row of
its own, and an amount the reader cannot see on that screen is not worth linking
to.

An import reference has no ingredient to expect and is resolved through the row
it points at — matched on `LineToSave.formIndex`, the row's own number, rather
than on where it sits in the array. `readLines` drops removed rows and re-sorts
the rest by their position boxes, so somebody who removes one line on the review
screen would otherwise slide every later mention onto the next ingredient along,
which is a wrong amount rather than a missing one.

The reveal proposed on the recipe screen is **a checkbox and its label, not a
script**: every mention toggles on its own, it survives Safari's
back-forward cache, and it works with JavaScript off, which is the standing
rule for anything on the reading path. `MENTION_STYLE` in `src/recipes.ts` is
the whole of it. A mention whose ingredient states no amount ("hieman
sitruunaruohoa") renders as plain text — a control that does nothing is worse
than no control.

One consequence worth knowing before writing a test: the amount is in the markup
with `display: none` on it until it is tapped. Nobody reads it, nothing copies
it and no screen reader announces it, but it *is* in `textContent`. See
[testing](docs/codebase/testing.md).

### A step that names a group (issue #376)

"Yhdistä kuivat aineet" names no ingredient, but it means three or four of
them, and the cook has to know which. The import now marks such a phrase as
**one reference per line it covers, all on the same words** — no new field and
no new shape, so the column, the import schema, the editor's hidden field and
`ingredientForRef` all handle it already. Diagram:
[step-ingredient-mentions](../diagrams/step-ingredient-mentions.md).

`resolveMentions` is the one place that learned something: references landing on
*exactly* the same span join into a `group` segment instead of the second being
dropped as stale. A partial overlap is still a clash, and a span left with one
ingredient is an ordinary mention.

A group renders as the phrase followed by its list in parentheses —
*kuivat aineet (3 dl vehnäjauho, 2 tl leivinjauhe, suola)* — **always visible**,
because the phrase alone tells the cook nothing; a single mention already names
its ingredient and only hides the amount. The list is in ingredient-list order,
each item the scaled amount (every distinct one, as above) and the
ingredient's own name. `src/ingredient-refs.ts::groupListText` builds it for both
the recipe screen and the cast (`src/cast.ts`), which has nothing to tap and
otherwise sends steps as plain text.

What the prompt marks as a group is narrow on purpose: a phrase naming a
property or a purpose ("kuivat aineet", "märät aineet", "kastikkeen ainekset").
"Lisää loput ainekset" stays unlinked, because "the rest" depends on what
earlier steps used and a wrong list is worse than none. `MAX_REFS_PER_STEP` went
from 12 to 24 for the same reason groups exist: one phrase can now be several
references. Recipes imported before this have no groups; nothing re-reads them.

## A line that offers a choice (issue #183)

Proposed here: an ingredient line may be one of several options — *1
lihaliemikuutio **tai** 1 annos fondia*, voita tai margariinia. `src/alternatives.ts`
owns the whole idea and is the file to read first;
[ADR-0010](../adr/0010-an-alternative-is-a-line-not-a-substitution-rule.md) has
the survey of real recipes that decided its shape and the two alternatives it
rejected.

**Every option is an ordinary line.** Nothing about it is special, and that is
the design: it keeps its own quantity and unit — which is what #183 asks for —
plus its own range, second measurement, source wording and phase, and it names a
real `ingredient` rather than a phrase. What joins two lines is one nullable
number they share, scoped to their own recipe row.

- **A group renders where its first option sits.** The number is a member's own
  text box, so nothing stops it appearing on rows 1 and 5 with unrelated lines
  between; `alternativeSets` gathers them at the first rather than refusing
  input that says something perfectly clear. The recipe screen prints them
  joined by `tai`, and the Cast receiver joins them into one string for the same
  reason — two items on a TV list read as two things to fetch.
- **A group belongs to one recipe row *and* one cooking-order section, and a
  save refuses one that spans two.** `recipe-phase.ts::phaseBucket` is that
  boundary, and it is a bucket rather than a raw phase because the cooking view
  draws unclassified content with `before_parts`. Every end asks it: the save
  renumbers by it, the shopping list keys on it, and both screens already
  filter by it before they group. Getting this wrong was a real fault, not a
  hypothetical — a group split before/after rendered as two lone lines with no
  `tai` while the list still bought only the first, so a cook lost an
  ingredient. Grouping is per section but the *numbers* run across the whole
  row, so that a recipe with a group in each section can be opened and saved
  again without tripping the refusal.
- **A shared source sentence is stated once for the set.** Import gives every
  option of a group the same `source_line` — the page wrote one sentence and
  each option is a reading of it — and `sourceWorthShowing` turns true for
  every option with a stated amount as soon as a cooking is not 1×. Printing it
  per option repeated the whole choice under each of them, and on Cast embedded
  it inside each string before those were joined by another ` tai `, so
  `1 lihaliemikuutio tai 1 annos fondia` at 2× read as a choice inside a
  choice. `alternatives.ts::sharedSource` answers "is there one sentence here",
  and where the options genuinely carry different wording each keeps its own.
- **The thumbnail follows the default option.** A row showing two products would
  say "buy both", which is what a `tai` line does not mean.
  Issue #302 adds the picker beside it, and it follows the same option for the
  same reason: the row chooses a product for the ingredient the row is about.
- **The shopping list buys the first option and no other**, per cooking and per
  recipe row. The same dish planned twice needs its choice bought twice, and a
  dish's group 1 has nothing to do with its part's — which is why
  `ShoppingLine` carries `sourceRecipeId` beside `recipeId`. `recipeId` is the
  dish, because a product override is set per dish (#161); the group is stored
  on the row.
- **The editor's control is a number box** in the row's disclosure, beside the
  part and phase fields. No script, the standing rule on the editing path. It
  costs one number typed twice, and a grouping gesture is worth revisiting once
  somebody has used it.
- **A save dissolves a group of one and renumbers the rest from 1.** Neither
  rule can be a database `CHECK`, which sees one row at a time. A group number
  that is not a positive whole number is *refused* on the form rather than
  quietly dropped, even though the same value read off a column or off the
  model's JSON degrades to "no group" — a form is the one edge where somebody
  typed it on purpose.

`alternativeGroup` is on the `/api/recipes/:id` wire, and deliberately so. It
is not the same kind of field as `phase`, which only decides where a line is
drawn: without the group the JSON says a recipe needs kermaa *and*
kookosmaitoa, when it needs one of them. `tests/alternatives.spec.ts` pins the
exact key set of the recipe and line objects so nothing else drifts onto or off
that shape unnoticed.

Which option a household buys is **not** a member's choice yet. #183 hedges its
default with "ellei käyttäjä valitse muuta"; this change ships the default only,
and an override table is a slice of its own.

Intake can propose a group: `DRAFT_SCHEMA` carries an optional
`alternative_group` and the prompt asks for one line per option with the same
number and each option's own ingredient. It is optional on the wire so an
AgentDeck bundle written before this still imports. See
[intake](intake.md).

## Browsing recipes, once (issue #307)

`/recipes` and `/picker` were one browse surface, and that
surface is `src/recipe-browser.ts::recipeBrowser`. `/picker` went with the meal
calendar in #345, so `/recipes` is the one screen left; a dish goes on the to-do
list from its own recipe page. Before #307 the recipe list
had the search and the category chips while the week picker — the screen a
member is standing on when they actually want to find a dish — had a search box
and nothing else, and the two were drifting apart one feature at a time.

- **A screen supplies what a row *does*, not how it looks.** `row(recipe, card)`
  gets the shared card (thumbnail, name, one meta line) and wraps it: a link and
  a bulk tick on the recipe list, a multiplier and **Lisää** in the picker. The
  `<li>` itself is the browser's, so every list can be filtered alike.
- **The browse state is a place.** `q`, `kategoria` and `jarjestys` are query
  parameters, and `browseHref` is the one function that builds an address out of
  them — which is why `categoryFilter` now takes a link builder instead of a
  path. A screen with something it cannot lose passes it as `carried`; the
  picker's day and meal ride through every chip that way.
- **One meta line, not three.** Cooking first, then the household on a shared
  recipe, then categories. The created date and the member who imported it came
  off the row: the picker row already carries a thumbnail, a multiplier and a
  button, and this list is read on a phone.

### What the household has cooked

`src/cook-history.ts` answers "how many times, and when last" without a new
table. **A planned batch is one cooking** — that is already the model — so a
batch counts once. Since #345 that is on the day it was ticked **Kokattu** on the
to-do list (`planned_batch.cooked_on`); a dish still on the list is a plan, not a
cooking. A batch from the old calendar counts on the day of its first
occurrence, once that day has come. It is the reader's
own household that is counted, never the publisher's, so a shared recipe says
what *this* kitchen has done with it.

Two consequences worth knowing before trusting the number: taking a dish off the
list without cooking it is a real delete, so it leaves nothing behind; and a
recipe with no history at all is an ordinary state, not missing data.

That is also why there are several orders rather than one. **Uusimmat** is the
order the query already returns. **Viimeksi kokatut** puts the most recent
cooking first and a never-cooked dish last, because there is nothing recent about
it. **Kauan kokkaamatta** is the one somebody planning a week actually wants, and
it puts never-cooked first, because nothing has been longer than never. The sort
is stable, so inside either group the list keeps the order it arrived in.

**Muut kokanneet viimeksi** (#368) is the one exception to "only this kitchen
counts": it orders by the latest day any *other* household cooked the dish,
from `cook-history.ts::everyoneCookHistory`. The same query gives the total
the list row and the recipe page show as **kaikkiaan N×** — every household's
cookings, ours included. A batch whose count a household started over (#366)
counts nowhere, the total included. The row leaves the total off when nobody
else has cooked the dish, because it would only repeat this kitchen's count.

### The search is the browser's, and the server's

The list is not paginated: every recipe the household may see is rendered. So
`src/client/recipe-browser.ts` filters the rendered rows on each keystroke — no
debounce, no request — and `?q=` stays as what a browser without script submits.

The trap that shape invites is filtering a subset: a page that arrived with `?q=`
does not *hold* the rows the server dropped. So the client replaces such a page
once, with the same page minus `q`, moving the text into `#haku=`. After that the
whole list is in the DOM and nothing is fetched again. The fragment is also how
the typed text survives a chip, and how it rides back through a bulk-action post
— the form's `action` and each button's `formaction` carry the hash, because the
hidden `q` those forms carry is the server's state and is empty whenever script
is running.

**The two searches are one search.** `recipe-browser.ts::searchKey` matches the
recipe's name and nothing else, because that is what `recipe-read.ts::filterByTitle`
matches and what the box says (*Hae nimellä*). An enhancement that matched more
than its fallback would be a second feature wearing the same box: during review
it also matched the sharing household's name, so `Naapuri` found a shared dish
with script and nothing without. `tests/recipe-browser.spec.ts` drives the
picker both ways over the same queries and asserts the same rows.

A row the search hides is unticked as it goes, or a bulk publish would act on a
recipe nobody can see.

## What kind of food a recipe is (issue #196)

Proposed here: a recipe carries any number of categories — *Pasta*, *Keitto*,
*Uuniruoka* — and the list filters by one. `src/categories.ts` owns the whole
idea and is the file to read first;
[ADR-0012](../adr/0012-a-category-belongs-to-the-recipe-not-the-household.md)
holds the two decisions behind its shape and what they cost.

**No category is the ordinary state**, not missing data. Every recipe stored
before this has none, and every screen is written to read it that way: no tags
under the title, no extra segment on a list row, and no filter row at all until
something in the list is categorised.

- **A category belongs to the dish, not to the household.** The table carries no
  `household_id`, so a recipe shared under #143 or #185 says the same thing in
  every kitchen that can read it. The vocabulary is closed and lives in code for
  exactly that reason — a household-coined name would mean nothing to whoever
  the recipe was shared with. A household's own habit still belongs on
  `recipe_preference`, which is the other kind of fact and is scoped the other
  way.
- **Only a dish is categorised.** A part is a recipe row (ADR-0002) but nobody
  browses for a *juustokastike*, so the editor renders the picker only where
  `parentId` is null and `loadRecipe` does not ask for a part's categories.
- **The picker is checkboxes and no script**, the standing rule on the editing
  path. It is on the editor, and on the import review screen *outside* its
  `Muokkaa ennen tallennusta` disclosure — the 99% of imports that need no
  correction (#53) would otherwise save with no category at all, and the moment
  somebody is looking at a freshly imported dish is the moment they know what it
  is. Nothing asks the model for one.
- **The filter is a place, not a control.** `/recipes?kategoria=<slug>` is a
  link, so it survives the back button, a bookmark and a reload with no script.
  A name search made inside a category keeps it, a bulk publish comes back to
  it, and an unknown slug reads as no filter so a stale bookmark shows the
  recipes rather than an empty screen.
- **Only categories the list actually has get a chip.** A chip that leads
  nowhere makes the reader do the work of finding out it was empty. The chip
  being stood on is the exception and stays, or unticking the last recipe in a
  category would take away the only way back.
- **The chip row scrolls sideways rather than wrapping**, because the point of a
  filter above a list on a phone is that the list is still visible under it.

Issue #199 proposes two more things on top of that, neither of them replacing
the picker.

**One category across a selection.** The recipe list's existing selection can
add or remove **one** category across every ticked dish at once
(`src/category-bulk.ts`). It never replaces a recipe's whole set, so nothing a
member cannot see on that screen can be lost to a button on it, and the
per-recipe picker stays the only place a recipe's categories are set wholesale.
See [screens](screens.md) for the control and the count beside it.

**The vocabulary becomes a table an admin curates.** This is the one bullet
above that #199 reverses: the list is no longer a constant in
`src/categories.ts` but the `category` table, edited from `/admin/kategoriat`
(`src/category-admin.ts`). [ADR-0013](../adr/0013-the-category-vocabulary-is-curated-not-compiled.md)
records the swap and what it costs; ADR-0012's other half — a category belongs
to the dish, not the household — is untouched, and it is what makes one shared
list safe to curate. The migration seeds the seven #196 shipped plus `Kastike`
and `Pizza/piirakka`.

Three things follow that are worth knowing before touching this code:

- **Nothing reads a module global any more.** `loadVocabulary(db)` returns a
  `Vocabulary`, read once per request and passed to whatever renders or reads a
  category. There is no cache: an admin's rename has to be true on the next
  screen.
- **Loading a recipe still does not need one.** `categoriesForRecipes` orders by
  the vocabulary's own `position` in SQL, so `loadRecipe` and the summaries carry
  no `Vocabulary` down with them. A slug the vocabulary no longer has sorts last
  and still renders as itself.
- **The category gate on a save is a query now.** It moved out of the
  synchronous `validateRecipe` into `assertKnownCategories`, called by
  `saveRecipe` and `replaceRecipe`, and it costs nothing for a recipe with no
  categories.

`categories` is deliberately **not** on the `/api/recipes` wire. Unlike
`alternativeGroup`, which changes what a recipe means, a category only changes
how somebody finds it, so a caller reads the same dish with or without it — and
`tests/alternatives.spec.ts` pins that key set. `dev/check-categories.ts` covers
the vocabulary and the filter's links; `tests/categories.spec.ts` covers the
screens.

## Changing a recipe through intake (issue #215)

This pull request proposes replacing #208's separate *Muokkaa promptilla*
screen with edit mode on **Lisää resepti**. Recipe and editor links point to
`/intake?recipe=:id`; `src/intake-screens.ts::intakeScreen` renders the same
paste, photograph and link controls as a new import, plus the explicit
**Täydennä nykyistä / Korvaa resepti** choice.

The durable `intake_job` stores the whole server-loaded recipe snapshot, the
target id and revisions, and the chosen mode. The queue combines that snapshot
with whichever intake source the member supplied and uses #208's structured
edit rules. The ready draft opens in intake's normal review form. Saving uses
`replaceRecipe` with the snapshot's dish and part revisions, preserves the
existing recipe's source and categories, and redirects to the same recipe id.
No edit job can create a second recipe row, and `findRecipe` keeps the entry,
job creation, review and save owner-scoped.

The detailed mode, multipart and locking rules below remain the rules this
shared path uses. References there to the former separate screen describe the
#208 implementation being replaced by this proposal.

## Earlier separate prompt editor (issue #208)

Issue #208 proposed *Muokkaa promptilla*: the member wrote a short Finnish
change request against a recipe they already had and got a proposed version to
check before anything was written. `src/recipe-prompt-edit.ts` still owns what
the model is asked and how its answer is combined with the existing recipe;
issue #215 proposes removing the two dedicated screens.

The separate implementation reviewed the proposal in the recipe editor and
saved through `POST /recipes/:id`. Issue #215 keeps the important part — a
proposal remains editable and reaches `replaceRecipe` — while proposing that
intake's existing review form and durable job own that path instead.

### Two ways to mean it

The member picks one **before** the request is written, and it is passed to the
model as its own instruction:

- **Täydennä nykyistä** (`extend`) — the recipe is the base and it stays. The
  rules forbid renaming, re-yielding, rewriting the method and removing
  anything unasked, because a model told to add a missing side dish will
  otherwise do all four and the member cannot tell at a glance which of them
  they asked for.
- **Korvaa resepti** (`replace`) — the member has said the recipe is not good
  enough. The model may restructure everything, and the rules say only that the
  answer is still this dish, still based on the current recipe and the prompt,
  and still **one complete saveable draft**. It updates the same recipe row:
  same optimistic revision check, no second record.

What a photograph or a linked page means depends on that choice, and this
proposal makes `editSourceRules` take the mode for exactly that reason.
Extending, the new material is *lisäaineisto*: it may not take the recipe over,
and content it happens not to show is not thereby deleted. Replacing, it is the
draft's primary source — a photographed or linked replace often carries no
written change request at all, so a rule protecting whatever the picture left
out would make *Korvaa resepti* an extend under another name. The current
recipe is still in the request either way, but replacing it keeps it only for
what the new material cannot say: which dish this is, and what its parts are
called. The `älä pudota ainesta` rule survives for the one case that needs it —
a replace whose new input is a sentence rather than a recipe.

`readMode` refuses anything that is not one of the two, with no default. The
mode is never read out of the change request's wording — told apart by guessing,
*tee tästä parempi kokonainen resepti* and *lisää puuttuva lisuke* would
sometimes refuse a rewrite somebody asked for and sometimes rewrite a recipe
somebody wanted kept.

### The whole dish, parts included

`recipeWire` serialises the dish **and every part**, flattened the way the draft
format has always flattened a multipart dish: each line and step carries its
part's title in `section`, and `null` means the dish itself. That is what makes
*lisää kastikkeeseen puuttuvat ainekset* answerable at all — the model can see
what the juustokastike is made of, not just that it exists.

- **A section reaches the part's own recipe row.** `replaceRecipe` writes the
  parts the submitted recipe names: an existing one has its contents replaced, a
  name that matches nothing becomes a new part. Everything hangs off the dish's
  write token, so a concurrently edited dish leaves its parts untouched rather
  than half-rewritten, and `parent_id` in the `WHERE` is what stops a part of
  another dish being reachable at all.
- **Each part is locked too, and matching is against what the form saw.** This
  pull request adds that half. A part is a recipe row with its own editor screen
  (ADR-0002), so the dish's revision does not move when the juustokastike is
  edited — and matching a submitted section against the parts loaded at save
  time would pour a ten-minute-old proposal straight over that edit, or fork a
  second `Juustokastike` when the first had been deleted. So `proposalForm`
  carries every part's id, title and revision as hidden fields
  (`line-form.ts::setExpectedParts`), a section is matched against **those**,
  and the check that every one of them still holds rides in the dish's own
  `UPDATE` — the statement that mints the write token everything else is guarded
  by. One part having moved therefore writes nothing at all, dish included, and
  the member is told it was a part rather than the recipe. See
  [data-model](data-model.md) for the lock itself.
- **The ordinary editor is unaffected, and that is structural rather than
  lucky.** It renders no part field, so it submits no section, so no part is
  named and none is written — which is exactly what it did before. Only the
  prompt review turns `withSections` on.
- **A part the proposal stops naming is kept, not deleted.** It is a recipe row
  of its own that another household may have on a menu, and silently taking it
  away is not something a proposal gets to do. `untouchedParts` finds them and
  the review says so in as many words, so the member can go and delete one on
  its own screen if that is what they meant. This is the one place a *Korvaa
  resepti* rewrite does not fully land, and it is deliberate.

### The rest of it

- **It is an intake draft, not a second recipe format.** `DRAFT_SCHEMA`,
  `draftStream`'s retry loop and `assertDraftWire` are the intake ones. The
  standing rules about quantities, units, alternative groups and a step's
  mentions are literally the same string: `DRAFT_RULES` in `src/intake.ts` was
  split out of `systemPrompt` so both prompts read from one copy.
- **What changed is worked out here, not asked of the model.**
  `proposalChanges` compares the proposal against the stored dish *and its
  parts* and names what moved, per part. The question it answers — did something
  I did not ask about move? — is the one a model's own summary is worst at, and
  it matters more in replace mode, not less. This proposal keeps that list and
  moves it onto the shared review: `intake-screens.ts::renderCorrection` renders
  it under the mode line whenever the draft has a target, and only then. An
  ordinary import has no before to compare against, and a screen re-rendered
  after a refused save is showing the member's own edit rather than the model's
  proposal, so both get no list rather than a misleading one.
- **A phase the model invented where none can be shown is dropped before the
  review.** A named part's content carries no cooking-order phase (ADR-0003) and
  a plain dish has no phase select, so `proposalForRecipe` drops one rather than
  letting it be discarded on save without ever having been on screen.
- **Nothing widens who may write.** Both routes load through `findRecipe`, which
  is own-household only. Somebody else's published dish is a 404 here for the
  same reason it is a 404 in the editor, and the recipe screen offers the link
  only to the household that owns it.
- **The wait is a queued job rather than a streamed screen.** #208 streamed the
  proposal into an open connection, because a model call with thinking on
  outlasts Cloudflare's ~125 s silence limit. This proposal drops that screen
  and `html.ts::streamingPage` with it: an assisted edit waits the way an import
  waits, on the durable job, so navigating away no longer loses it.

The job row is the seam `/intake/correct` already was: the model call on one
side, the review and the save on the other. It carries the target snapshot and
the mode, which is what lets `tests/intake-edit.spec.ts` and the assisted-edit
blocks of `tests/screenshots.spec.ts` drive both modes, adding a side dish,
adding missing ingredients to a named part, a full in-place replacement, a part
that moved underneath an open proposal and the whole ownership boundary without
spending anything. `dev/check-recipe-prompt-edit.ts` covers the two prompts, the
source rules for a photograph or a page in each mode, the parts round-trip and
the draft-to-form conversion for free.

## Publishing a recipe (issue #143)

Proposed here: a household may publish a dish, and a published dish is readable
and plannable by every other household while staying editable only by its owner.
`src/recipe-publish.ts` owns the rules and `src/publish-screens.ts` the two forms
that reach them; `src/recipes.ts` holds the two scopes everything reads through.

### Household-targeted sharing (#185, proposed)

This pull request proposes three owner-selected states: private, shared with
selected households, and public. `recipe.published_at` continues to mean public;
`recipe_share` records selected recipient households. `src/recipe-publish.ts`
owns transitions and refuses only when a household losing access has a future
plan. All readable/plannable query paths use its shared SQL condition, while
`findRecipe` and every write stay owner-only. See
[ADR-0009](../adr/0009-recipe-sharing-targets-households.md).

- **`findRecipe`** is own-only, and every write path uses it — editing,
  deleting, uploading a picture. **`findReadableRecipe`** adds "or published".
  Keeping them as two named functions rather than one flag is the point: a new
  write route has to opt *in* to the wider scope, and there is no reason it ever
  would.
- **A part is read through its dish.** Parts carry no `published_at`, so a
  non-owner asking for one directly gets a 404 — everything they need from it is
  already on the dish's screen. The dish's own load reaches its parts through
  the *owner's* household, which is why `partsOf` takes `row.household_id`
  rather than the reader's.
- **Unpublishing is refused while another household has a future occurrence**,
  and **a published recipe cannot be deleted at all** — delete asks for the
  unpublish first, so it inherits that check instead of carrying a second copy
  of it. A past occurrence blocks nothing. `countOnMenu` in
  `src/recipe-editor.ts` counts every household's batches for the same reason:
  once a past plan no longer blocks unpublishing, somebody else's row can still
  be pointing at the recipe when the owner tries to delete it.
- **The bulk form is the list itself.** A household shares a batch of recipes in
  one sitting, so the whole `.recipes` list on `/recipes` is one form with a
  checkbox per row and `Julkaise valitut` / `Poista julkaisu valituista` under
  it. The checkbox sits outside the row's link, so tapping a row still opens the
  recipe.
- **A partial result is a refusal.** Publishing eleven and having two blocked
  re-renders the list with the reason; only a clean run redirects.

Since #335 `/recipes` mixes in what other households share, newest first by
when each recipe was added, and `/recipes/julkiset` only redirects there. A
shared row says whose it is and carries no tick, because the bulk actions only
act on this household's own recipes. **Piilota jaetut reseptit** hides them:
it is a link drawn as a checkbox, so the choice is `jaetut=piilota` in the URL
and lives in `BrowseState.hideShared`, and the `ruokalista_jaetut` cookie
remembers it per browser. Turning it off says `jaetut=nayta` explicitly, or
the cookie would hide them again. The picker ignores the flag.

### A default that belongs to the kitchen

`recipe_preference` (`src/recipe-preference.ts`) holds one number per household
per recipe: the portion count the picker starts from. Issue #165 proposes
changing that number to `default_multiplier`. `recipe.yield_portions` is what the
source page said and travels with the recipe when it is published; this is the
household's own habit, and it is set and read by whoever is looking. The
publisher has no more say over another household's number than the other way
round. Under the proposal, a blank box and Tallenna clears it — the absence of
a row is "no particular default", the same shape the cupboard uses.

### What the kitchen leaves out (issue #382)

`recipe_ingredient_omission` (`src/recipe-omission.ts`) is the same kind of row:
one household's habit of leaving an ingredient out of one recipe. The tick on
the recipe page's ingredient row writes it, and so does **Jätä aina pois** on
the shopping row's sheet. The recipe is never changed, so the editor, the
prompt edit and `/api/recipes/:id` still read it as written.

- `recipe_id` is the row the line is on, the dish **or** one part, so sugar can
  go from the cream and stay in the base. `recipe_ingredient_product` is keyed
  by the dish instead; do not copy that key here.
- Keyed by ingredient, because a save rewrites the lines. A mark for an
  ingredient no longer in the recipe does nothing until it returns.
- A choice ("voi tai margariini") goes as a whole. Marking only the first
  option would make the shopping list buy the second.
- `shoppingList` drops omitted lines itself, and the screen names them under
  **Jätetään aina pois**. Cast gets `withoutOmitted(recipe, …)`. A step's
  sentence is never rewritten: a linked mention is struck through.

## Scaling

Issue #165 proposes replacing the portion count with a **multiplier**, and this
section describes what that change introduces. A recipe's stored amounts are 1×
the recipe. A planned batch stores how much of it gets cooked — 0,5×, 1,5×, 2×,
or any other positive number — and that is the only thing scaling
starts from. `recipe.yield_portions` stays as source metadata, printed under the
title as `Lähteessä 4 annosta` and computed with nowhere. See
[ADR-0007](../adr/0007-a-batch-is-scaled-by-a-multiplier.md).

One consequence is worth stating on its own: **a recipe whose source never said
what it makes scales exactly like one that did.** Roughly a fifth of imports are
like that, and before #165 the screen could only apologise.

A recipe opened from a cooking carries that cooking's multiplier. The week
itself is for reading, so the link is one step further in: a planned meal opens
`/batches/:id`, and *that* screen links to `/recipes/:id?multiplier=N` — it is
also where the multiplier gets changed and a meal gets taken off the list. The
week holds no inputs and no delete buttons on purpose (decision #36).

(That screen used to be `/meal-entries/:id`. #57/#86 replaced the whole
meal-entry model with planned batches and occurrences, and the routes moved with
it — see [data-model](docs/codebase/data-model.md).)

The multiplier control is `html.ts::multiplierField`: four one-tap chips
(`0,5× 1× 1,5× 2×`) posting `preset`, beside a box posting `multiplier` for
anything else. A browser sends only the pressed submit button's value, so a
handler reading `preset` first knows a chip was tapped — no script, which is the
standing rule on the planning path. The picker uses one compact field with the
four common values as datalist suggestions, because four buttons on every row
of a recipe list would bury the list while a closed select would forbid a new
custom value.

`src/scaling.ts` applies that multiplier, and a dish's multiplier reaches into
its parts — a part is a piece of the dish. 1× returns a line exactly as stored,
because pushing the recipe as written through the kitchen rounding would quietly
edit a line nobody asked to change.

Amounts round to what a cook can measure rather than to what the arithmetic
says: 5 dl times 1⅓ reads 6½ dl, not 6,666. Small amounts keep quarters, larger
ones go to halves and then whole numbers, weights go to the nearest 5 or 10 g.

The recipe screen is cook-first (decision #37), so a source line is not repeated
under every ingredient. `sourceWorthShowing` surfaces it in
exactly two cases: a line with **no stated amount**, because "hieman" and "maun
mukaan" have no field to live in, and a line whose amount **the multiplier
changed**,
because the number on screen is no longer the number on the page. Ranges and
second measurements round-trip through the fields intact, so they carry no copy.
The full source text sits behind `Alkuperäinen resepti`, still stored, still one
tap away.

That rule used to live in `src/recipes.ts`. Issue #123 proposes moving it to
`src/scaling.ts`, unchanged: it is a question about what scaling changed, and
the shopping list's breakdown has to ask it too. See
[screens](docs/codebase/screens.md).
