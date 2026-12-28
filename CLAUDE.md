# ruokalista

A recipe store: a Cloudflare Worker in TypeScript over D1. The wayfinder map
(issue #1) holds the decisions that were expensive to reverse, and `docs/spec.md`
is the v1 build spec — the schema, the screens and the intake flow, end to end.

v1 is being built in thin vertical slices, one PR per working thing. An earlier
attempt built it all in one 36-commit PR (#13, closed unmerged); it drifted from
the spec and grew three stacked fetch handlers, and none of it was reviewable.
Hence the slices, and hence the rule below.

This file is the index. It holds what is true across the whole app; each
subsystem's depth lives in `docs/codebase/`, read on demand.

## One fetch handler

`src/index.ts` is the only `fetch` handler and `src/router.ts` is the only place
a request is matched. There is one `Env` (`src/env.ts`), bound once and passed
down; nothing copies or rewrites it, and nothing smuggles identity through it.
This is the shape the closed attempt got wrong, so it is written down.

Every route that touches household data is wrapped in `requireMember`
(`src/auth.ts`), and every query below it takes the member's `household_id` as a
parameter. There is no other way in. Another household's record is a 404, not a
403 — whether it exists is not this household's business.

Issue #143 proposes the one exception, and it is deliberately narrow: a
household may **publish** a dish, and a published dish is readable and plannable
by everyone. Every write stays owner-scoped, a private recipe of another
household is still a 404, and there is no role or grant model behind it. The
same change makes `ingredient` a global dictionary, because a shared recipe's
lines have to mean the same foodstuff in every household's shopping list. See
[ADR-0006](docs/adr/0006-a-published-recipe-is-shared-not-copied.md).

## The map

| Area | Where it lives |
| --- | --- |
| Routing and the one handler | `src/index.ts`, `src/router.ts`, `src/env.ts` |
| Sign-in, sessions, admin | `src/auth.ts`, `src/signin.ts`, `src/members.ts`, `src/admin-screens.ts` |
| Households and their members, admin-side | `src/households.ts`, `src/household-admin.ts` |
| Browsing recipes: the filters, the order, the cooking history | `src/recipe-browser.ts`, `src/client/recipe-browser.ts`, `src/cook-history.ts`, `src/recipe-picture.ts` |
| Recipes, parts, scaling | `src/recipes.ts`, `src/recipe-save.ts`, `src/recipe-editor.ts`, `src/scaling.ts`, `src/recipe-phase.ts`, `src/ingredient-refs.ts`, `src/alternatives.ts`, `src/categories.ts`, `src/category-bulk.ts`, `src/category-admin.ts` |
| Changing a recipe with a prompt | `src/recipe-prompt-edit.ts`, `src/recipe-prompt-screens.ts` |
| Publishing a recipe, and a household's own default for one | `src/recipe-publish.ts`, `src/recipe-preference.ts`, `src/publish-screens.ts` |
| The ingredients a household leaves out of a recipe | `src/recipe-omission.ts` |
| Importing a recipe | `src/intake.ts`, `src/intake-screens.ts`, `src/intake-box.ts`, `src/intake-jobs.ts`, `src/recipe-fetch.ts`, `src/batch-intake.ts`, `src/line-form.ts`, `src/draft-amounts.ts` |
| Pictures | `src/recipe-images.ts`, `src/recipe-image-lifecycle.ts`, `src/image-generation.ts`, `src/contact-sheet.ts`, `src/png.ts` |
| The to-do list of dishes (it replaced the week, #345) | `src/cook-list.ts`, `src/cook-list-screens.ts`, `src/batch-state.ts` |
| The shopping list | `src/shopping.ts`, `src/shopping-screens.ts`, `src/client/shopping-rows.ts`, `src/client/shopping.ts` |
| Which shop product an ingredient is, and in what packet | `src/product-picker.ts`, `src/client/product-picker.ts`, `src/recipe-products.ts`, `src/ingredient-products.ts`, `src/packaging.ts`, `src/s-ostoslista.ts`, `src/s-ostoslista-notes.ts`, `src/s-ostoslista-sent-items.ts` |
| The cupboard | `src/pantry.ts`, `src/pantry-screens.ts` |
| Markup and the shell | `src/html.ts` |
| Schema and backups | `migrations/`, `src/backup.ts`, `src/restore.ts` |

## Read before you work on it

- [dev-environment](docs/codebase/dev-environment.md) — read before running anything locally: the container, the dev server, `.dev.vars`, and signing in without Google.
- [auth](docs/codebase/auth.md) — read before working on sign-in, sessions, household isolation, or the admin boundary.
- [recipes](docs/codebase/recipes.md) — read before working on a recipe's shape, multipart dishes, cooking-order phases, or portion scaling.
- [intake](docs/codebase/intake.md) — read before working on recipe import, the AgentDeck batch-upload path, or the model-cost dial.
- [recipe-images](docs/codebase/recipe-images.md) — read before working on recipe pictures: uploads, freshness, or the batch generator.
- [data-model](docs/codebase/data-model.md) — read before working on the D1 schema, a migration, or the backup and restore manifest.
- [screens](docs/codebase/screens.md) — read before working on a screen's markup, an inline browser script, or old-browser support.
- [testing](docs/codebase/testing.md) — read before working on any test, check, or CI change.
- [deploy-cloudflare](docs/codebase/deploy-cloudflare.md) — read before working on Cloudflare setup, secrets, R2, or a backup.
- [agent-workflow](docs/codebase/agent-workflow.md) — read before working on this repo as an agent: issues, triage, verification tiers, review and merge.

## What will catch you out

Each of these has cost somebody real time. The detail is in the linked doc.

- **Merging to `main` is a production release.** CI applies any new migration
  against the live D1 database and then deploys, unattended, with no staging —
  and `main` has no branch protection, so nothing blocks a merge whose CI never
  ran. See [deploy-cloudflare](docs/codebase/deploy-cloudflare.md).
- **A fresh worktree cannot run anything yet.** `.dev.vars` and `node_modules`
  are untracked, so `git worktree add` carries neither. The first symptom is an
  unrelated-looking `ENOENT` deep in test support code, or `tsc: not found` —
  not a message telling you to set up. See
  [dev-environment](docs/codebase/dev-environment.md).
- **Two agent worktrees at once break each other's tests.** Both default to port
  8787, and `reuseExistingServer` means the second suite silently tests the
  first worktree's code against its database — which reads as
  connection-refused and scattered nonsense failures rather than as contention.
  Set `PLAYWRIGHT_PORT` in one of them. (`scripts/playwright.sh` did not
  forward that variable into the container until the change proposed in #120,
  so on older checkouts setting it changes nothing.) See
  [testing](docs/codebase/testing.md).
- **Run the browser tests as `./scripts/playwright.sh npx playwright test
  <file>`.** The form with only a file path fails.
- **A new API key needs two places, not one.** A key in `.dev.vars` never
  reaches the Worker unless it is also listed in `wrangler.jsonc`'s
  vars-exposure block. See [deploy-cloudflare](docs/codebase/deploy-cloudflare.md).
- **Browser code has two paths.** Intake, shopping, the recipe screen's
  product picker, the recipe browser's instant search, and the recipe-image
  splitter live under `src/client/` and
  are DOM-typechecked and generated into committed `src/generated/` modules;
  run `generate:client` after changes there, and `check:client` rejects stale output. Remaining hand-written
  template-string islands are shipped untranspiled: write ES5 there and remember
  that a backslash is eaten before the browser sees it. See
  [screens](docs/codebase/screens.md).
- **A durable table starts in one backup/restore manifest.** After writing the
  migration, add one complete `BACKUP_TABLES` entry in `src/backup.ts`: capture
  ordering, restore dependencies, and whether a freshly migrated target must be
  empty or has seeded rows the snapshot replaces. There is no separate restore
  table list. `scripts/check-backup-schema.ts` rejects missing, incomplete or
  cyclic definitions. Then add explicit relationship validation and realistic
  fixture/round-trip rows where that table's semantics need them; those remain
  application checks rather than generic schema reflection. See
  [data-model](docs/codebase/data-model.md).
- **`npm run check` runs the dev checks under Node's strip-only TypeScript.**
  So a construct that needs real compilation — a constructor parameter property
  is the one that has already bitten — typechecks fine, passes under `tsx`, and
  fails the check with `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX` in any `src/` module a
  `dev/check-*.ts` imports. See [testing](docs/codebase/testing.md).
- **An unsupported keyword in `DRAFT_SCHEMA` breaks every import at once.**
  Structured outputs accept a subset of JSON Schema; anything outside it is a
  400 on every model call, and the member sees a refusal on a screen three hops
  from the cause. `dev/check-draft-schema.ts` catches it for free. See
  [intake](docs/codebase/intake.md).
- **Model calls cost real money and the budget is small.** Almost everything
  about intake is testable without spending anything; only call the model when
  the model call itself changed. See [intake](docs/codebase/intake.md).
- **Never have a model copy long ids from a list.** Let it write names, and find
  the ids in code.
- **`docs/spec.md` has drifted.** It still describes `meal_entry` as current and
  the planned-batch model as a proposal; the swap merged in #57/#86. It also
  still describes scaling as a portion count divided by a recipe's yield, which
  #165 proposes replacing with a multiplier on the batch
  ([ADR-0007](docs/adr/0007-a-batch-is-scaled-by-a-multiplier.md)). Trust the
  code and [data-model](docs/codebase/data-model.md) over the spec on schema.
- **Not every schema change needs a table rebuild.** `ALTER TABLE ADD COLUMN`
  takes a `CHECK` constraint, and `DROP COLUMN` carries a column's own `CHECK`
  away with it — so a column swap on a table other rows cascade from needs none
  of the sequence below. `migrations/0013_recipe_multiplier.sql` is the worked
  example. Reach for the rebuild only when the shape genuinely changes.
- **Rebuilding a table in a D1 migration is not the SQLite recipe.** D1 enforces
  foreign keys and a migration's statements are not in a transaction you
  control, so `PRAGMA defer_foreign_keys` does nothing and dropping a referenced
  table fails — and where the child has `ON DELETE CASCADE`, a `DROP TABLE`
  would take its rows with it. Renaming does not save you either: with foreign
  keys on, SQLite rewrites children's `REFERENCES` clauses to follow the rename
  whatever `legacy_alter_table` says. `migrations/0011_public_recipes.sql` shows
  the sequence that does work. See
  [data-model](docs/codebase/data-model.md).
- **Verify focused locally, and let CI be complete.** Before a pull request:
  the typecheck, `npm run check`, and the one browser spec that tests what you
  changed. Touching a file every screen goes through — `src/html.ts`,
  `src/auth.ts`, `src/router.ts`, `src/index.ts`, `src/env.ts`, a migration —
  is not on its own a reason to run the whole suite here; CI runs it on every
  pull request. This change removes that rule, which was making sessions pay
  for the same answer twice. See
  [verification](docs/agents/verification.md).

## Conventions

- **Finnish in the product, English in the repo.** Every screen, label and
  message a household reads is Finnish; code, comments, commits, issues and
  these docs are English.
- **Issue #252 proposes linking implementation PRs without closing their
  issues.** In PRs that include this workflow, use exactly one `Issue: #N` line
  in the body; never use GitHub's `Closes`, `Fixes` or `Resolves` keywords. A
  merge means the code is on `main`; the issue closes only after production
  deploy and live verification succeed.
- **Refuse in the right shape.** A screen's refusal re-renders the screen with
  `<p class="refused">` and the member's input intact. `problem()` is the JSON
  API's refusal helper — using it on a screen dumps the member into raw JSON and
  loses what they typed.
- **A change that folds, hides or restructures a screen breaks specs far from
  it.** Grep every spec for the affected text and counts, and run those whole
  spec files, plus `tests/shell.spec.ts` and `tests/screenshots.spec.ts`, before
  marking ready.
- **Cite `file.ts::symbol`, never a line number.** Line numbers rot at the next
  refactor. Issue and PR numbers and commit shas are fine.
- **A decision that outlives its PR goes in `docs/adr/`**, and a term the
  household uses goes in `CONTEXT.md`.
- Defer to `README.md` for the exhaustive command list; these docs complement it
  rather than repeat it.
