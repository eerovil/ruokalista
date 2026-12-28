# Screens and HTML

The one HTML shell, and the standing rules for what a screen may assume about the browser reading it.

## HTML

`src/html.ts` holds the one shell and the `html` tagged template, which escapes
every interpolated value. `raw()` is the only way past that escaping, so it is
also the only thing to check when reviewing for injection.

`page()` takes a `Shell` — `cook-list`, `shopping`, `recipes`, `intake`,
`ingredients`, or `signed-out` — which is the destination the screen belongs
to, so an inner screen like a recipe still lights up `Reseptit`. `ingredients`
is not a bottom tab: Ainekset sits in the account menu next to Ylläpito (#357),
and its menu entry is the one marked current. Issue #106 proposes that
it also take a viewer so the shared account menu can offer the admin panel only
to an admin. `signed-out` renders no tabs or account button, because there is
nowhere to navigate yet.

Hierarchy comes from the colour tokens in `:root`, not from opacity: faded text
is the first thing to become unreadable on a phone in a bright kitchen. The
device's own light or dark setting picks the tokens (#355): light values in
`:root`, dark ones in a `prefers-color-scheme: dark` block. Not CSS
`light-dark()` — Safari reads it only from 17.5, and an older iPad drops every
colour written with it. `dev/check-color-scheme.ts` keeps it out. Controls
are at least `--tap` tall, `--tap-compact` where a row would otherwise blow up.

## The to-do list

Issue #345 replaced the two-week meal calendar with a plain to-do list of
dishes, **Kokattavat**, at `/` (`src/cook-list-screens.ts`, decision in
ADR-0017). There are no days and no meals. Each row is one dish at its size: the
row's own tap opens the recipe at that size, **Kokattu** ticks it off (off the
list, and counted in the recipe's cooking history on that day), and the quiet
**Muokkaa** opens `/batches/:id`, where the size can be changed or the dish
taken off without cooking. The order is the order dishes were added.

A dish gets on the list from its recipe page: **＋ Lisää kokattaviin** under
the title (`recipes.ts::quickAdd`) adds it in one tap at the size the page
shows. The page opens at the household's own default for the dish, else 1×
(`recipes.ts::renderRecipe`, #364), and the size button beside it
(`recipes.ts::sizeOpener`) opens the **Koko** modal (`recipes.ts::sizeChooser`):
five sizes, each a link to the page at that size, and a typed size sent by a
GET form on Enter — so the amounts change at once with no script. A part's
page has no add button — a part is cooked as part of its dish. Tests choose a
size with `tests/support/blocks.ts::chooseSize` and add with `addAtSize`.

The recipe list adds too: each row of `/recipes` ends in **＋**
(`recipes.ts::cookListButton`), which puts the dish on the list at the
household's default size and turns into **✓** without leaving the page
(`src/client/recipe-browser.ts::addInPlace`). **✓** links to the dish's
`/batches/:id`. Going back to the list asks `/api/batches` again, because the
browser shows the list as it was first drawn. The buttons use the `form` attribute to belong to a form
outside the bulk one, so they never post its ticks. Without script ＋ is the
recipe page's own post and lands on `/`.

The calendar's screens — the week, `/picker`, the day move — are gone, along
with their styles and their inline scroll-to-today script. `/` ignores a
leftover `?week=`.

## The shopping list

Issue #123 proposes `GET /ostoslista` (`src/shopping-screens.ts`), a fifth
bottom tab and a computed view over what is already planned — since #345 the
dishes on the to-do list — no
shopping-list table, no saved basket, no pantry or purchased state. The
proposal keeps the whole selection in the query string: `valittu=1` marks that
the member has actually chosen, and one `ateria=<batch id>` per ticked cooking.
Without `valittu` the screen preselects everything cooked today through the
next four days; with it, an empty selection means "I unticked everything",
which is a thing a member is allowed to mean.

That encoding is what keeps the screen a plain GET form with no JavaScript at
all, which the browser-compatibility rule below asks for. The picker is a
`<details>` that stays closed unless nothing is selected. A tap on an
ingredient row opens the product sheet — see #358 below; it replaced #321's
in-page row window.

Issue #313 adds a third parameter to that same query string: one `pois=<row
key>` per row the member has taken off *this* list. A row key is what
`shoppingList` hands out — `12`, or `12:r7` for a row pinned to a dish's
product — and `src/shopping.ts::isRowKey` is what stops anything else reaching
a link. The whole toggle is a link to the next URL, so it needs no script, no
write, and no table; `src/shopping.ts::splitByExcluded` does the split, after
the cupboard's, and `dev/check-shopping-exclusion.ts` tests both straight.

Since #358 the tick sits at the right end of the row and, with scripts, never
loads a page: `src/client/shopping-rows.ts` (loaded on every shopping list,
not only the S-ostoslista household's) flips the row, rewrites the address,
every selection-carrying form's hidden `pois` fields and every link back to the
list, recounts the send panel from the rows, and scrolls back by however far
the left-off sentence above the list moved the tapped row.

`shoppingState` then narrows that set to the rows the list it just computed
actually has (`rowsThatExist`), and everything the screen emits is built from
the narrowed set. So `pois=999` is never handed back out, and — this is the
part worth remembering — a key cannot lie dormant and take effect later:
leaving a row off, unticking the cooking it came from and ticking that cooking
again gives a row nobody said anything about on this list. Every form carries
the exclusions as hidden fields, **including the meal picker's own GET form**;
without them there, submitting **Päivitä lista** would put every left-off row
back.

The point of it is the distinction, and that is why the two controls are drawn
apart and worded apart. The cupboard says the household *has* something, is a
fact about the kitchen, and outlives the trip; leaving a row off says only that
this trip is not buying it, and is forgotten the moment the screen is reopened
without that parameter. A left-off row keeps its total and its breakdown, is
not sent to the S-ostoslista, and is offered no product picker — the same
treatment a cupboard row gets. A cupboard row, in turn, is offered no left-off
toggle: it is already off the list for a reason that outranks this one.

Issue #318 changes where that toggle is and what a ticked row does. It is a
tick box on the row line itself (`shopping-screens.ts::excludeTick`), beside
the row rather than inside it so it is one tap without opening anything, and
still a link rather than an `<input>` — the whole answer is which URL the next list
is at, and a real checkbox here would need a script to do anything. The ticked
row then stays exactly where it was in the list, drawn inactive, instead of
moving into a section of its own: unticking is the same tap in the same spot
rather than a hunt down the page. What the old section carried that a greyed
row cannot say for itself — that this is not the cupboard — is one line above
the list, drawn only while something is ticked. So `shoppingState` now hands
the screen two lists that used to be one: `listed` is every row the buy area
draws, ticked ones in place, and `buy` is what the send and the product picker
work from.

The same issue adds a fourth query-string parameter, `ryhma=resepti`, and two
pills above the list. Either pill draws the same rows: by ingredient name, which
is the order to read in a shop and stays the default, or one section per dish
(`shopping.ts::groupByRecipe`, tested in `dev/check-shopping-grouping.ts`). A
row more than one selected dish wants is not repeated under each of them — it is
one thing to buy once, so it goes in a **Useammassa reseptissä** section at the
end. The sections follow the order the week cooks them. Grouping is the buy area
only; the cupboard's **Löytyy** stays one flat list, because it is a footnote
rather than a thing to shop from.

Issue #321 takes the expand away. A row used to be a `<details>` that unfolded
in place, and everything it held — the breakdown, the product block, the
cupboard button — went between the row somebody had just tapped and every row
under it. On the one screen whose job is to be walked down while shopping,
that rearranged the list under a thumb. Since #321 the row line is a `<label>`
for a checkbox nobody submits, and the rest is a modal over the list: the same
`.line-modal` markup and stylesheet block the recipe editor's ingredient rows
got in #315, driven by `.row-open` instead of `.line-open`. It still needs no
script — the tick box beside the row, the dimmed backdrop and **Valmis** are
all labels for that one checkbox — and closing it leaves the list exactly where
it was. Two consequences worth knowing: the product sheet (`.s-sheet`) sits at
`z-index: 40`, above the row modal's 30, because it now opens out of one; and
`tests/support/shopping-rows.ts` is how a test opens a row, since an open row's
backdrop swallows a tap meant for another.

### A row tap opens the product sheet (issue #358)

The row window from #321 is gone. The owner redesigned the shopping list's
product picking around what a tap on a row is for, most common first: check or
change the product, say the household has it, and — rarely — see where the
amount comes from. So a row is a `.shopping-summary` (no checkbox, no label)
and everything the window used to show sits in a hidden `.row-data` the browser
reads from. `src/client/shopping-rows.ts` opens the S-ostoslista picker's sheet
straight from the tap and adds the row's own few things to it: the amount in
the heading opens the breakdown, a dish's own product shows at the top with
**Kaikille samaksi** to undo it, and **Löytyy jo kaapista** sits at the foot.
Each of those submits the row's *own* hidden form, so the scroll keeper still
sees a press inside the list.

What opens nothing, on purpose: a cupboard row (its one action is the **Osta**
button on the row), and every row of a household without the S-ostoslista,
which has nothing to choose — those households reach the cupboard from its own
screen. Rows that open nothing draw no chevron (`.is-static`).

The sheet itself (`src/client/product-picker.ts`, shared with the recipe
page's picker) is a compact list: search as you type, the current product first
with a ✓, a tap anywhere on a row chooses it (the row's **Valitse** button is
laid invisibly over it), prices with per-litre or per-kilo, and the scope
select shown as **Kaikkia reseptejä** / **Vain <dish>** buttons. It opens at
full height and holds still while a search runs: grey placeholder rows, or the
previous results dimmed, instead of a line of text that the answer pushes
away. Package sizes are no longer offered — the owner never used them — but
sizes already stored keep counting packets, and the plain product screen still
handles them.

Sending warns first when a trip row has no product (`.s-warn`): those go to the
S-ostoslista as text, so the dialog lists them with **Valitse tuotteet** (opens
the first) and **Lähetä silti**.

The arithmetic lives in `src/shopping.ts::shoppingList`, apart from the markup
and tested directly in `dev/check-shopping.ts`. Three rules the proposal treats
as fixed: a batch is one cooking however many meals it covers, so it is counted
once; nothing converts between units, so two units of one ingredient read
`5 dl + 2 rkl`; and a line whose source stated no amount keeps its place and
says `määrä reseptin mukaan` rather than getting a number invented for it. A
total is the sum of the *rounded* contributions, so the breakdown a member
opens adds up to the number above it.

The proposal also moves `sourceWorthShowing` out of `src/recipes.ts` and into
`src/scaling.ts`, unchanged, because the shopping list's breakdown has to ask
the same question the cooking view does — see
[recipes](docs/codebase/recipes.md).

Issue #147 proposes an opt-in S-ostoslista action on that same projection. It is
shown only to the household named by server configuration. Every send
recomputes the selected batches and `src/pantry.ts::splitByPantry` on the
server, then sends only `Ostettavat`: a mapped ingredient goes by EAN, while an
unmapped one becomes a note carrying the ingredient name and Ruokalista amount.
No recipe amount becomes a package count.

Issue #161 gave that last sentence up: an ingredient knows its packet sizes, so
a row's total becomes a number of packets. #240 proposes carrying that number to
the phone as the S-list row's own `quantity`, replacing the `× n` note #161 sent
beside the product — see
[ADR-0014](../adr/0014-a-packet-count-is-the-s-list-rows-quantity.md). The
proposal also totals the counts per product before sending, because a dish
pinned to its own product is a separate row from the generic pile and the
service's add is keyed by EAN. A note is still what an ingredient with no
product chosen goes as.

An opened buy row shows either the cached S-group product or that it will be a
note. Product choice is a server-rendered search at `/ostoslista/tuote`.
Selecting a result repeats the search before writing, so the browser cannot
invent a product name, EAN, or image URL. Search and send failures render a
Finnish refusal without changing the local mapping or computed list. The
private service calls live in `src/s-ostoslista.ts`; no API token reaches the
markup.

### Making that half feel immediate (issue #159)

The optional enhancement now lives in `src/client/shopping.ts`, is
DOM-typechecked by `tsconfig.client.json`, and is generated into the committed
`src/generated/shopping.ts` bundle embedded by `shopping-screens.ts`. It sits
on top of everything above — not instead of it. Every form on the screen is
still the form it was: without JavaScript the row's button still navigates to
`/ostoslista/tuote`, the send form still posts, and the only thing missing is
the panel a browser has to fill. Three JSON answers serve the shopping client,
and two of them are new routes:

- `GET /ostoslista/haku?haku=…` (`productSearchJson`) — the catalogue search,
  echoing the term it ran.
- `GET /ostoslista/s-lista` (`currentListJson`) — what the S-ostoslista already
  holds, read *after* the screen is drawn.
- `POST /ostoslista/tuote` and `POST /ostoslista/laheta` answer JSON instead of
  a screen when the form carries `muoto=json`. The product save still
  re-searches before writing on both paths, so the boundary #147 drew is
  unchanged.

What that buys, and the rules each part follows:

- **The chosen product's picture is on the row itself**, in a
  `.shopping-thumb` slot on the row line. It is smaller than the row's
  existing `--tap` minimum, so no row grows, and the slot collapses when there
  is no picture (`.shopping-thumb:empty`) rather than leaving an empty box.
- **A row closes itself once its product has saved** — this is what #204
  proposes. The open row is the tallest thing on the screen at exactly the
  moment there is nothing left to do in it, and what somebody reported was
  finishing one ingredient and having to hunt for where they were. The shopping
  client unchecks the row's own toggle in `persist`'s success branch
  (`product-picker.ts::closeRow`), so the picture is
  what is left saying the row is done and the next ingredient is on the next
  line. Only on success: a refusal's error and retry are inside the row, so a
  refused save leaves it open. Closing takes away only the modal over the list,
  so the row's own line and everything above it stay put — #200's promise
  survives it. The cost is one more tap to reach `Lisää toinen pakkauskoko` or
  `Löytyy jo kaapista`, which is the trade the card asked for.
- **Product choice is an enhancement, not a navigation.** The current fixed
  sheet described under #200 opens without replacing the server-rendered row,
  so choosing a product is not a page navigation and coming back is not a page
  load.
- **The next buy row's search is prefetched** while a panel is open. The cache
  is keyed by the search term and the server echoes the term it ran, and the
  shopping client drops any answer that does not match what the row is currently
  asking — a prefetched answer cannot be drawn into the wrong ingredient.
- **A selection is optimistic and never silent.** The row shows the product and
  the panel closes at once; a `.spinner` says the save is still going; a
  failure puts the row back exactly as the server still has it and shows the
  refusal with `Yritä uudelleen`. A row that is saving ignores a second choice.
- **One spinner for everything asynchronous** — the saving row, the send button
  (which is disabled for the duration, so the same send cannot be started
  twice), and the S-ostoslista read.
- **The current S-ostoslista is a panel that loads after the screen.** It never
  delays the household's own list, and a failed read is one line and a retry
  inside that panel. A successful send refreshes it.
- **A finished send pushes the phone's list.** `sendShoppingListForm` calls
  `SOstoslistaClient::sync` once, after the last item has been accepted — never
  per item and never after a partial send, because there is nothing to push
  half of. The service syncs on its own schedule anyway, so a failed push is
  not a failed send: the screen keeps its `N ainesta lähetettiin` notice and
  adds a line saying the phone will catch up at the next sweep, and the JSON
  answer carries the same fact as `synced: false` so the shopping client can
  say it too.

The typed source is bundled to the same ES5 browser floor through
`scripts/build-client.mjs` and remains feature-detected (it does nothing at all
without `XMLHttpRequest`, `JSON` or `addEventListener`). It still builds
every node with `createElement` and `createTextNode`, so a product name from
the shop can never become markup. Unlike the old server template string, the
source may use ordinary TypeScript syntax because escaping/transpilation belongs
to the client build rather than to `shopping-screens.ts`.

### What is left to buy, and taking a row off it (issue #248)

This pull request proposes narrowing that panel to what it is for, and giving
it one action.

- **Only the still-to-buy rows are drawn.** `currentListJson` filters on the
  service's own `collected` flag and hands back what is left. The filter is
  server-side deliberately: the browser has no business deciding from a name
  which rows were picked up, and the flag is the only thing that knows. A row
  ticked on the phone leaves the panel at its next refresh — a send, a retry,
  or a reload. The empty line therefore says *S-ostoslistalla ei ole
  keräämättömiä rivejä* rather than that the list is empty, because with
  everything collected it is not.
- **Each row carries its own delete.** `POST /ostoslista/s-lista/poista`
  (`removeCurrentItemForm`) names the row by the key the service deletes by —
  the EAN for a product, the text itself for a free-text row — because
  `DELETE /items?ean=|?note=` is the only removal the service offers and the id
  in a listing is not a key it accepts. So a product's removal takes every copy
  of that product off the list, which is what "we are not buying this" means.
  A 404 counts as already gone, for the same reason it does in `dropNote`, and
  the phone is pushed afterwards best-effort: the removal is already made on the
  service's copy, so a failed push is a phone that catches up at the next sweep.
- **The row goes at once and comes back if the service refuses.** One delete at
  a time, like every other asynchronous thing here; a refusal puts the row back
  at the same position and puts the message and a `Yritä uudelleen` in the
  panel's own state line. A delete whose answer arrives after the panel has
  been redrawn from the service is dropped rather than restored — that answer is
  newer than the row.
- **The button is the row's height, not more.** `.s-current-remove` is a
  `--tap-compact` square with no background, so the panel stays the compact
  thing it was on a phone.

### The same picker, on a recipe's ingredient row (issue #302)

Everything above is now a component rather than a part of this screen, and a
recipe uses it. `src/product-picker.ts` holds the markup, the save and the
household gate; `src/client/product-picker.ts` holds the sheet, the search
cache, the optimistic choice and the toast. `shopping-screens.ts` and
`recipes.ts` render the same `productBlock`, `src/client/shopping.ts` and
`src/client/recipe-products.ts` start the same client, and the shopping list's
own two additions — the send that waits for pending saves, and the counts line
— stay in its own module as hooks. There is deliberately nothing a recipe row
can behave differently about, which is what the card asked for.

- **A recipe row is the shopping row's shape, drawn small.** The block, its
  classes and its body are identical, because that is what `showProduct` writes
  into and a shape of its own is a shape the CSS was not sized for — the fault
  #200 spent a pull request removing. `is-compact` only takes things away: the
  summary's own 40 px picture (the row already has a 26 px one), the EAN, the
  note wording, the package sizes and `Lisää toinen pakkauskoko`. What is left
  on the row is the product's name and one button, which is what "tiiviisti"
  asks for.
- **The button says `Valitse` / `Vaihda` rather than `Valitse tuote`.** A phone
  row already carries an amount and an ingredient, and the sheet's own heading
  names the ingredient anyway. The mapped label rides on the form as
  `data-vaihda` so the client relabels to whatever the screen calls it.
- **A row says where its selection posts**, in `data-tallenna` on the open
  form. The client is one component serving two screens; the row is the thing
  that knows which one it is. `/ostoslista/haku` is shared as it stands — the
  catalogue is the shop's, and the gate is only that this household has the
  integration at all.
- **The row is named by the dish and the ingredient**, not by a shopping row.
  A shopping row is resolved by recomputing the week, and a recipe's ingredient
  is not in anybody's week — so `/recipes/:id/tuote` takes `rivi=<ingredientId>`
  and resolves it against that dish's lines and its parts'. A part's line is
  pinned to the *dish*, because `recipe-read.ts` reads an override back under
  `parent_id ?? id`.
- **Both scopes are offered and mean what they meant.** `Käytä aina tälle
  ainekselle` writes the global `ingredient_product` row; `Käytä tässä
  reseptissä` writes this household's override, which changes what the rest of
  the screen says, so that save reloads onto the row exactly as it does on the
  shopping list.
- **A row that already has a dish's own product is a pinned row**, said in the
  same word the shopping list says it in, and no scope choice is drawn on it.
  That is a fix to both screens rather than a recipe rule: `chosenScope` used to
  read the empty answer as "the ingredient", so pressing `Vaihda tuote` on a row
  reading `Vain reseptissä Lasagne` wrote the *global* mapping, the override
  went on winning when the row was read back, and the row sat there showing a
  product the list would not use — while every other dish quietly changed. A
  pinned row's save now goes where the row says it goes.
- **A choice about an ingredient is one save for every row of it.** A dish can
  name the same ingredient twice, itself and in a part, and both rows are the
  same `ingredient_product` row. So the client treats them as one unit: it
  draws the product into all of them at once, posts once, confirms or rolls
  back all of them together, and ignores a choice made on any of them while
  that save is open — the rule a single row has always followed. Letting each
  row hold its own flag let two saves for one mapping run at once, and the
  loser's rollback then restored a state older than the winner's confirmed
  save. A row pinned to a dish is not in the unit: it is not reading the
  mapping being written, so it is neither blocked by the save nor drawn into.
- **Dropping a package size or an override is not offered here.** That is the
  shopping list's screen, where the package arithmetic it changes is visible.
  So is turning a dish's own product back into the ingredient's.
- **None of it exists for another household.** `externalClient` gates the block,
  the row's data attributes, the stylesheet, the settings element, the script
  and both routes, which answer a bare 404.
- **The chosen product's *picture* is deliberately not gated**, and that is a
  decision rather than an oversight. It predates #302,
  `tests/public-recipes.spec.ts` pins it — a household reading a shared dish
  sees its own mapping's picture — and because `ingredient_product` is a global
  dictionary (#143/#147) a second household can see the integration household's
  picture on an ingredient they share. #302 raised that and the household that
  owns the integration answered: a product picture is fine to be public. So the
  gate is the picker, not the picture, and a later reviewer noticing the same
  thing can stop here rather than re-opening it.
- `tests/recipe-products.spec.ts` is the regression, on both sides of that gate.

### The tick that brings those buttons back (issue #305)

Reading a recipe is what the screen is for and choosing a shop product is the
rare errand, so #302's buttons are behind `Näytä tuotevalinnat`, off by default.
The checkbox is drawn by `recipes.ts::productPicksToggle`, only where the picker
is drawn at all.

- **Off takes the button, not the answer.** A mapped row keeps the product's
  name and the 26 px picture, so the screen still says what an ingredient is
  bought as — you just cannot change it from there. A row with no product hides
  its block entirely; `Ei tuotetta` on every line of a dish is the same clutter
  in quieter words. Nothing reserves the picker's fixed 10 rem column while the
  tick is off, which is what gives a long ingredient its width back on a phone.
- **What hides them is CSS, not the client.** `RECIPE_PRODUCT_STYLE` reads
  `.recipe-view:not(:has(.product-picks:checked))` — so the tick is a working
  control on a browser with no JavaScript too, rather than the buttons being
  hidden by a script that a no-JS reader never runs. Since #354 the checkbox
  lives in a row of the ⋯ modal, which is not a sibling of the ingredient
  lists, hence `:has` rather than `~`. A browser without `:has` drops those
  rules and always shows the buttons, which fails quietly (#65).
- **The switch is the checkbox itself** (`recipes.ts::productPicksRow`): the
  real input lies over the drawn switch, so it takes focus with Tab inside ⋯,
  answers Space, and shows its focus ring on the switch. The whole row is its
  label and at least a `--tap` tall. There is no other copy of the control and
  no invisible tab stop for it on the page — the 1 px trap "Two openers" below
  warns about. `tests/recipe-products.spec.ts` measures the row against the
  page's own `--tap` and walks the keyboard path.
- **Only the remembering needs a browser.** `src/client/recipe-products.ts`
  stores `ruokalista.tuotevalinnat` in `localStorage`, so somebody doing a round
  of product mapping ticks it once rather than once per dish. Per browser and
  not per household on purpose — it is one person's view of the screen, not a
  decision about the kitchen. Every read and write is wrapped, because a browser
  with storage denied throws on the property itself and a recipe screen is not
  worth breaking over a tick it cannot remember.
- **The shopping list is untouched.** That screen is for shopping, so its
  buttons belong on it.

### Stopping the screen moving under the member (issue #200)

The shape above worked and read badly on a phone. Every part of choosing a
product changed the height of something *inside* the list, so the list slid
under the thumb of the person using it: the search panel grew inside the row it
belonged to, the chosen product replaced a two-line placeholder with a card
carrying a 64 px picture, the saving spinner and the refusal were nodes inserted
and removed, and two of the save paths reloaded the page outright. Walking
twenty ingredients meant re-finding your place twenty times.

This pull request proposes moving everything that changes size out of the list.
Nothing here is a scroll-position patch; the positions never move to be
restored.

- **The picker is one fixed sheet** (`.s-sheet`), built once by the shopping
  client and appended to `<body>` rather than into a row. It is
  `position: fixed`, so
  opening it, searching in it and closing it reflow nothing. Because it is no
  longer sitting inside the row it belongs to, its head names the ingredient and
  its amount and says what is chosen for it now — on a phone that heading is the
  only thing that answers "which of these am I doing". A backdrop click, the
  `Sulje` button and `Escape` all close it. Above 48rem the same sheet becomes a
  centred dialog; the flow is not phone-only.
- **The scope choice visits the sheet, it does not live there.** The server
  still draws `.s-product-scope-choice` inside the row (`.s-scope-source`,
  hidden), the shopping client moves that element into the sheet on open and
  puts it back on close. A dish's title is escaped once, by the server, and the option values
  cannot drift from what the save accepts.
- **The row's product line is compact and the same height in both states.** 40 px
  rather than 64, the name and EAN held to one line each, and a reserved
  `min-height`, so swapping "Teksti" for a chosen product moves nothing. It
  takes the full width with its buttons underneath, because squeezed beside them
  the name ellipsised away the very thing somebody is shopping for. The shopping
  client's `showProduct` builds that shape **exactly** — same `.s-shopping-product-one`
  wrapper, same 40 px — because it runs the instant a member taps `Valitse`, and
  a shape of its own is a shape the row's CSS was not sized for.
- **The product pictures say their size in CSS, not only in attributes.** The
  shell's own `img` rule sets `height: auto`, which outranks an `img` element's
  `height` attribute — so a tall carton photograph drew itself several hundred
  pixels high and `object-fit: contain` never got a box to fit it inside. The
  `.shopping-thumb` picture always stated its size in CSS, which is why it was
  the only one on this screen behaving. `.s-shopping-product-one img` and
  `.s-product-results img` now state theirs too.
- **A product picture is asked for at the width it is drawn at, and cropped from
  the top** — this is what #204 proposes. There are three slots (26 px on the
  row, 40 px in the open row's modal, 80 px in the picker's results) and a
  single `PRODUCT_PICTURE` in `shopping-screens.ts` holds each one's size and the
  width to fetch, handed to the shopping client rather than written twice.
  `s-ostoslista.ts::sProductImageAtWidth` swaps the width into the CDN path at
  render time — not in `sProductImageUrl`, because that URL is already saved in
  `image_url` for every product any household has chosen. Two reasons for all
  this: S sends one 256 px picture whatever the slot, which on a portrait carton
  is 44 kB apiece; and a product photograph is shot however the package stands,
  so `object-fit: contain` drew a 256 × 705 carton as a 9 px sliver of white in
  its square. `cover` with `object-position: center top` fills the square with
  the part of the package that carries the brand and the product name.
- **`Lisää toinen pakkauskoko` is disabled on an unmapped row, not hidden.**
  There is still nothing to add a second size to until a product is chosen, but
  hidden it *appeared* the moment one was — a whole tap target arriving mid-row,
  shoving every row under it down the screen at the exact moment the member had
  tapped something. Disabled it holds its own space and says plainly why.
- **A row's busy line is reserved, not inserted.** The server ships an empty
  `.s-status` on every mapped-capable row and the shopping client only fills and
  empties it.
- **A refusal is a fixed strip** (`.s-toast`) above the tab bar, with the retry
  in it, rather than a paragraph pushed into the list at the moment the member
  is being told something went wrong.
- **The current-S-ostoslista panel moved below the list.** Its contents are an
  unknown number of lines that arrive after the screen does, and above the list
  every one of them pushed the list down while it was being read.
- **A round-trip keeps the position, and no longer carries an anchor** (#323).
  Four things here are real navigations — the row's tick, the cupboard buttons,
  dropping a package size, and the whole no-JavaScript product flow. They used
  to come back to `#aines-<ingredientId>`, which landed the row a fixed
  `scroll-margin-top` below the sticky header instead of where it was under the
  thumb, jumped to the wrong copy of a duplicated ingredient, and left the hash
  on the address bar for every later reload to jump to again. `listLocation`
  now returns the selection and nothing else, the rows carry no `id`, and
  `shopping-screens.ts::KEEP_PLACE` puts the rows back where they were on
  screen instead. What it keeps in `sessionStorage` is **a row this press does
  not change**, not a coordinate: the rows either side of the pressed one that
  belong to *other* ingredients, said as their row key, their ingredient and
  the list they were in, each with the viewport Y it had. On arrival the first
  of those that still exists anywhere on the page wins, and the screen scrolls
  so that row is back at its own Y.

  The change set is the whole ingredient, never the one row, and that is the
  rule rather than a special case: the cupboard buttons send an ingredient and
  `pantry.ts::splitByPantry` moves every row of it between the two lists, a
  chosen product or a package size is stored per ingredient and can split one
  row into two (#161), and the tick changes one row of an ingredient. A pinned
  row and the generic pile sit side by side under the same name, so "the next
  row along" is very often the sibling that just moved to the cupboard on this
  very press — findable afterwards, and useless as an anchor.

  Nothing coordinate-shaped survives what these round-trips do. A document
  offset moves every row down by the height of the sentence a tick adds. A
  list's top is the wrong list when the press was in the cupboard, still moves
  when the answer adds or removes a row inside that list, and is not there at
  all when the answer empties it — the last `Löytyy` row leaving takes the
  whole section with it, and the only row of a `resepti-<id>` group takes the
  group. A row is findable through every one of those, and "which row" has an
  answer that degrades: the next one along, and the pressed row itself as the
  last resort.

  The place is written at exactly one moment: when a press inside a
  `[data-lista]` list is about to take the page away — a link or a form submit,
  read in the bubble phase so `defaultPrevented` can say whether the browser is
  really leaving — plus the one explicit call the picker client makes before it
  reloads itself. Opening a row, the grouping pills and the tab bar write
  nothing, so the next visit to `/ostoslista` is an ordinary one. Without
  JavaScript those round-trips land at the top of the list, which is the trade
  #323 names.
- **One save path still reloads, and the reload keeps the position too.** A
  second package size or a recipe's own product changes what the row adds up
  to, and that arithmetic is the server's — so `product-picker.ts::reloadOnto`
  re-reads the screen rather than drawing a guess. It reloads the URL unchanged;
  writing a hash first is what used to move the list.

`tests/shopping.spec.ts` has the regression the issue asks for: it scrolls to a
row deep in the list and demands nothing move after opening the picker,
searching again, closing it, drawing the optimistic choice and having the save
land — plus four more, one per round-trip that does leave the page, each
asserting that the row that stays (the pressed one, or a surviving neighbour
where the pressed one changes section on purpose) is at the same viewport Y it
was at when the page left, and that the address bar carries no fragment. A
fifth takes the whole `Löytyy` section away with its last row and demands the
list not fall to the top; a sixth asserts the other half of the rule, that
reading a row and then leaving by the tab bar or the grouping pills leaves
nothing behind at all.

A sixth pins one dish's milk so the ingredient has two rows side by side,
moves the first of them to the cupboard, and demands a *different* ingredient's
row hold still — the sibling row moved on the same press, and anchoring on it
would follow it into `Löytyy`.

One limit is worth knowing: a round-trip that makes the document shorter can
put the old place past the end of the new page, and no scroll reaches it. That
is why the vanishing-section test asks for "as far as the page allows" rather
than the exact Y. The
`Poista kaapista` one stops short of the very bottom of the page on purpose:
holding the last list still while a row is added above it means scrolling
further down, and the end of the document has nowhere further to go. They measure that
from the page's own `pagehide`, because a tap Playwright has to scroll to moves
the list before the thing under test ever gets the chance to.

It watches two different things on purpose, because either alone passes while
the screen still misbehaves. `window.scrollY` catches the page being yanked
somewhere else, but holds perfectly still while a row grows and shoves every row
under it down; so the edited row's own height and the next row's top are checked
too, including while the optimistic draw is on screen and the save has not
answered. That second pair is what a redraw not matching the server's shape
shows up in, and it is the assertion that catches the 64 px picture, the missing
wrapper and the tap target appearing mid-row.

## The cupboard

This pull request proposes `GET /kaappi` (`src/pantry-screens.ts`) and a
two-section shopping list (#125). The screen shows only what the household
keeps in — not a catalogue of every ingredient with a switch beside it — and
the one action on a row is `Loppui`, which removes it.

Things get *into* the cupboard from the shopping list, because that is where
somebody notices oregano on the list and remembers the jar in the cupboard.
Each opened list row carries a small POST form to `/ostoslista/kaappi`; the
ticked cookings ride along as hidden `ateria` fields and are re-serialised from
integers into the redirect, so the member lands back on the same list rather
than a default one, and nothing the browser sent is echoed back as-is.

A cupboard ingredient does not vanish from the list. It moves under a `Löytyy`
heading at the bottom, keeping the total and the breakdown `shoppingList`
worked out, because "why does this week need oregano at all" is worth being
able to answer about a staple too. With an empty cupboard there are no section
headings at all — one list needs no heading saying it is the list.

There is no tab of its own: the cupboard hangs off the Ainekset screen, which
is the same ingredients seen another way, and off the `Löytyy` section itself.
The split rule is `src/pantry.ts::splitByPantry`, tested directly in
`dev/check-pantry.ts`.

## The recipe editor's ingredient rows

#128 reshaped the recipe editor's ingredient rows around the four things
somebody opens a saved recipe to do: pick the ingredient, change the amount's
number, remove the line, and add one. Those four were on the row itself and
everything else sat behind a `Lisää asetuksia` disclosure.

This pull request proposes going further (#315), because three controls and a
disclosure summary per row still made a ten-ingredient recipe several screens
long. The row becomes **one read-only line** — `0,5 dl · öljy` — with a
`Muokkaa` button beside it, and everything editable moves into a modal behind
that button: the ingredient, the amount, the unit, the rarer fields, and
`Poista aines`.

- **The modal needs no JavaScript.** It is a fixed overlay revealed by a
  checkbox with no `name`, so nothing about it is submitted and nothing about
  it depends on a script running. The fields inside are still in the one big
  form, so they post with the save exactly as they did on the row.
- **A row the member just asked for opens straight into its modal**, because
  that is the only reason to press `+ Lisää aines`.
- **A small island keeps the line honest.** `line-form.ts::LINE_SUMMARY_ISLAND`
  rewrites the row's name, amount and `Uusi`/`Poistetaan` flag as the modal's
  fields change; without it the summary would be a round trip behind and a
  rename would read as not having taken. It is enhancement only — every value
  reaches the server through the form either way.

**The ingredient picker is an autocomplete, not a select (#315).** Each modal's
`Aines` box is a text input backed by one shared `<datalist>` of the existing
ingredients, so the list suggests without constraining: a foodstuff the
dictionary has never seen can be typed straight in and is created on save. The
server resolves the typed name in `line-form.ts::resolveTypedIngredient` —
exact name ignoring case and space is that ingredient, anything else non-empty
is a new one, empty is still an unanswered row the approval gate refuses.
`ingredient` is a global dictionary since #143, so the same word means the same
foodstuff in every household.

`lineRow`/`lineRows` in `src/line-form.ts` are shared with the intake correction
screen, so both changes arrive as an option (`LineRowOptions.compact`) that only
`src/recipe-editor.ts` passes. Intake keeps the row it has: it is checking a
whole import line by line against the text it came from, the unit is part of
what is being checked, and its approve-a-new-one select is the gate itself.
Without the option the markup is unchanged.

Resolving a typed name needs the dictionary at save time, so `saveEditForm`
reads `ingredientsFor` once and hands the same list to `guardRemovals` and
`readLines`. `lineValuesFromForm` takes it too and is the one place that decides
what a row's ingredient is; `ingredientFromValues` then reads that decision
rather than the raw form fields beside it.

Two things follow from making removal a one-tap action:

- **The editor has no spare rows.** `+ Lisää aines` is always visible at the end
  of the list and is a plain submit button, not a script: it posts the form,
  `saveEditForm` sees `addLine`, and the screen comes back with one more row and
  everything typed so far still in it. The new row's picker gets `autofocus`, so
  the browser scrolls to it instead of dropping the member at the top. Because
  that button is now the first submit button on the form, the form also carries
  an off-screen copy of the save button ahead of it (`.default-submit`), so
  pressing Enter in a text field still saves.
- **A removal that would orphan a step's mention is refused.**
  `src/line-removal.ts::removalConflicts` asks the ingredient↔step anchors from
  #120 — not the raw text — whether any step still names the ingredient being
  removed, ignoring links whose wording the member has already edited away and
  ingredients another row still carries. The refusal quotes the steps at fault
  above the method, and `Poista silti` is a separate button inside that block
  that forces it through. The rule is pure and tested in
  `dev/check-line-removal.ts`.

## The rest of the editor, and a recipe's own settings (issue #317)

This pull request proposes finishing what #315 started. The ingredient rows had
become one readable line each while everything around them was still a column of
controls, so the editor read as a form with a list buried in it.

`html.ts::editBlock` is #315's row modal generalised: a checkbox with no `name`,
a read-only summary with `Muokkaa` beside it, and a fixed overlay holding
whatever was there before. Its CSS shares one set of declarations with
`.line-*`, so a row's modal and a block's cannot drift apart, and the promise is
the same — no JavaScript, and the fields stay inside whatever form the block was
rendered into, so every save posts exactly as it did.

Five blocks use it:

- **The picture is the tap target** (`recipe-editor.ts::pictureBlock`). The
  heading is gone, the picture is drawn at 7 rem, and tapping it opens the file
  input, `Vaihda kuva` and `Poista kuva`. Nothing else is printed beside it —
  the card asks for the picture itself to be tapped — so the words naming what
  the tap does are inside the label in an `.off-screen` span. `display: none`
  would take the accessible name away with the pixels, which on a control whose
  only other content is an `alt=""` picture leaves it nameless.
- **The name is the first thing under it.** That is why `partsBlock` moved from
  above the form to below it: on a three-part dish the parts list used to sit
  between the picture and the name. It is still outside the form, because it is
  still a way *out* of one.
- **`Annoksia lähteen mukaan` is off the editor** and stays in the form as a
  hidden field. Nothing has scaled by it since #165 — the recipe's own
  `Lähteessä N annosta` line is the only thing that reads it — but a form that
  submits no yield is a form that erases what the import read. The import
  review still asks for it, where it is being checked.
- **The categories read as a line** and the method reads as a numbered list.
- **A recipe's own settings are two rows** of the ⋯ modal since #354
  (`recipes.ts::settingsModals`): the default multiplier and who the dish is
  shared with, each its own modal.

### The top of the recipe page, and everything behind ⋯ (issues #351, #354)

Above the ingredients the page is the picture (a 2:1 band), the title, one grey
line (`recipes.ts::recipeMeta`: the size if scaled, the source's portions, the
category names, and the visibility for the owner), and two buttons
(`recipes.ts::recipeTopActions`) — the owner's pick of three prototypes, then
shaped on local dev against production data. **＋ Lisää kokattaviin** adds in
one tap; **⋯** opens one modal of #351's rows: the
product-picks switch, the Cast launcher, *Meidän taloudessa* (Oletuskerroin,
Jakaminen) and *Resepti* (Muokkaa reseptiä, Täydennä AI:lla, Alkuperäinen
resepti). Nothing of it is under the method any more.

Every one of these modals is `recipes.ts::topModal`, opened by its fragment
(`#kokattaviin`, `#lisavalinnat`, `#preference-open-auki`,
`#sharing-open-auki`) with the same `.edit-modal:target` rule. A fragment, not
a checkbox, because a row of the ⋯ modal opens another modal, and moving the
fragment is what closes one as the other opens. Valmis in a settings modal goes
back to ⋯. Tests open the two settings through ⋯ with `openEditBlock`, which
knows this shape.

The product-picks switch is a real checkbox in its ⋯ row, and the ingredient
rows read it through `.recipe-view:has(…)`; see the product picks section above.

A dish in parts lists every ingredient first — the dish's own, then each part's
`.part` under its name — and then the whole method in the same order, each
part's steps a `.part-method`, with the dish's own last steps under *Lopuksi*
(`recipes.ts::cooking`).

The recipe-wide `Näytä määrät` toggle moved from under the whole method to
beside the first `Valmistus` heading (`recipes.ts::methodHeading`). One per
page, even for a dish in parts. Its label is no longer a sibling of the
`.reveal-all` checkbox, so the CSS reaches it with `.reveal-all:checked ~ *`.

### Two openers, and why the sharing block is opened by a fragment

A `<label>` works a checkbox, and that is the whole of `editBlock`'s no-script
promise — but a `<label>` is **not a keyboard control**. It takes no focus and
answers no key. That is fine while the checkbox is sitting right beside the
opener, because the checkbox is itself a tab stop in the right place and the
CSS can paint its focus onto the button next to it. It stops being fine the
moment the same modal has to open from somewhere else on the page.

Both of those bit this pull request, and the fixes are worth not undoing:

- **The picture has no button to paint focus on.** `pictureBlock` passes
  `trigger: null`, so the summary *is* the tap target and there is no
  `.edit-trigger` for `.edit-open:focus-visible ~ …` to reach. A keyboard user
  landed on a focused 1 px control with nothing on screen saying so. `editBlock`
  now marks such a summary `is-self-tapped`, and `html.ts` draws the ring round
  the label inside it — the picture itself.
- **The sharing line under the title is a screen away from its checkbox.** CSS
  can only reach a checkbox from a sibling, so no amount of moving the label
  fixes this; a label there is simply skipped by the keyboard. So the sharing
  block takes `openedBy: "fragment"`: it renders no checkbox, its modal answers
  to `#sharing-open-auki`, and every opener is a real `<a href>` —
  focusable, worked with Enter, and drawing its own focus ring. `Valmis` and the
  dimmed backdrop are links back to `#sharing-open`, so closing lands the member
  on the line they just changed. `html.ts::editBlockOpenHref` is what an opener
  outside the block points at.

Both shapes share one `display: flex` declaration for the open modal
(`:checked ~ .edit-modal` and `.edit-modal:target` in the same rule), so the
two cannot drift apart any more than a row's modal and a block's can.

The rule this leaves behind: **if a block can be opened from more than one place
on the screen, it has to be `openedBy: "fragment"`.** A second `<label>` will
look right and work under a finger, and it will be invisible to the keyboard.

`recipe-editor.ts::EDITOR_SUMMARY_ISLAND` keeps the category line and the step
list honest while their modals are open — the same bargain
`LINE_SUMMARY_ISLAND` makes, and enhancement only. The empty-method line is
hidden by `.step-summary:not(:empty) ~ .step-summary-empty` rather than by the
island, so it is right in a state no server render saw. `:empty` counts a text
node, and `html.ts::html` keeps a template's whitespace — so the empty list is
built by `stepSummaryList` with nothing at all between its tags. Written across
several lines it carried its own indentation, the rule matched, and a recipe
with no steps said nothing where it should have said `Ei vaiheita`.

`tests/recipe-blocks-317.spec.ts` is the regression, and
`tests/support/blocks.ts` holds the `openEditBlock`/`closeEditBlock` a test uses
to reach a control the way a person does. Its `tabTo` presses the key rather
than calling `focus()`, on purpose twice over: an opener that falls out of the
tab order fails there, and focus that arrived by key is what makes
`:focus-visible` apply, so the ring itself can be asserted with `focusRing`.
Locate an opener by its role — `getByRole("link", …)` — rather than by its
words: `getByText` passed happily when `Muuta` stopped being a control at all.

One thing worth knowing before writing a test against a short recipe screen: the
sharing section is three lines now instead of a screenful, so a recipe with
nothing in it is barely taller than the phone, and its last line starts out
under the fixed tab strip until the page is scrolled. `tests/intake.spec.ts`
scrolls before tapping `Muokkaa reseptiä` for exactly that reason.

## Saving a recipe, in every screen that writes one (issue #217)

This pull request proposes one save action with one shape, because there were
three. #184 gave the editor a sticky bar; the import review put
`Tallenna resepti` *above* its `Muokkaa ennen tallennusta` disclosure, so
opening that disclosure and editing the draft pushed the save several screens
up — the one case where somebody certainly has changes to save; and changing who
can see a dish meant scrolling the whole recipe screen to its foot, which is why
people opened the editor looking for a control that was never in it.

- **`html.ts::saveBar` is the one save action**, and a form gets exactly one, at
  its end. `.save-bar` is #184's `.editor-actions` renamed and generalised —
  clear of the fixed tab strip, the placement still CSS only, and a browser
  that cannot pin it gets the button at the end of the form as before. The
  editor, the import review (`intake-screens.ts::renderCorrection`) and the
  sharing form (`recipes.ts::settingsModals`) all use it.
- **A bar that is its screen's one save is `position: fixed`; a bar inside a
  section stays `position: sticky`.** #298 reported the sticky bar rising to
  the middle of an iPhone's screen after a long import review was scrolled down
  and back up — Safari does not recompute a bottom-sticky offset while the
  address bar is collapsing and expanding, and the fixed tab strip an inch
  below it has never had the problem. So `saveBar({ pinned: true })` puts the
  bar in `.save-bar-slot.is-pinned` and it is pinned the way the tab strip is.
  The editor and the import review pass it; the sharing form does not, because
  it is one section of the recipe screen and a bar fixed there would sit over
  `Muokkaa reseptiä` all the way up the page. A pinned bar owes the screen it
  floats over two things: the slot keeps `--save-bar-height` of flow where the
  bar used to be, and `body:has(.save-bar-slot.is-pinned) main` adds the same
  height to the screen's bottom padding, so whatever follows the form — the
  editor's `Poista resepti` — can still be scrolled clear of it.
- **The bar's status line has a reserved height**, and the reserved height and
  the filled height are the same number — the rule the shopping list's busy line
  follows (#200). Untouched, unsaved and saving are the same size, so nothing
  moves under the member's thumb at the moment they are being told something.
- **What saving does here is said by the server where it differs.** The import
  review's bar starts out reading `Uusi resepti — ei vielä tallennettu`, which is
  true with no JavaScript at all; the editor of a stored recipe has nothing to
  say until something changes.
- **`html.ts::SAVE_BAR_ISLAND` adds the two things markup cannot say**: that
  there are changes not yet saved (`Tallentamattomia muutoksia`, plus
  `.is-dirty` on the bar) and that a save is running (`Tallennetaan…` with the
  shared `.spinner`, and the button disabled against a second tap). Same
  discipline as the other islands — ES5, no regular expressions, feature
  detected, every string written as a text node.
- **Unsaved is a comparison, not a latch.** The island remembers every *named*
  control's server-rendered default and asks whether the form still says that.
  Two faults follow from getting this wrong, and both were found in review of
  this change: typing in the sharing form's `#recipient-search`, which has no
  `name` and only filters the household list, announced changes that were never
  going to be posted; and editing a field back to what it was left the bar still
  claiming otherwise. The defaults rather than a reading of the live fields,
  because a browser puts form values back on a back navigation *before* any
  script runs, and a snapshot taken then would agree with the restored edit and
  call it clean.
- **`pageshow` re-asks the question rather than answering it.** A back
  navigation arrives either from the browser's page cache — whole document,
  script state and all — or as a rebuilt document with the field values put
  back. Either way the island clears the disabled button, then works the answer
  out again from the fields. An edit nobody saved still says so. A page returned
  to after its own save reads clean when it came from the cache; when the
  document was rebuilt, its markup predates the save and the newer values
  restored into it really do differ from it, so the bar says so — of a page
  whose save the revision check would refuse as stale anyway.
- **Only the bar's own button puts the bar into the saving state.** The editor's
  form has other submit buttons — `+ Lisää aines`, `Poista silti` — that
  re-render the screen rather than save it, and the island leaves those alone. A
  submit with no submitter is Enter in a text field, which *is* a save.
- **The button is disabled from a timeout, not inside the submit handler.** A
  disabled button is not a successful submitter, so disabling it synchronously
  would take `action=save` out of the sharing form's post.
- **The grey line under the title says who can see the dish**
  (`.visibility-word`, #354), and ⋯ → Jakaminen changes it. Only for the
  household that owns it, and never for a part. This is what stops a member
  opening the editor for a control the editor does not have.

`tests/save-action.spec.ts` walks the two cases the issue names plus the long
editor #184 covered, in both directions: with JavaScript and without.

## The cooking view on a wider screen

Issue #160 proposes using a tablet's width for the recipe itself, without
changing the phone-first shell. At 48rem and above, each cooking block places
its ingredients on the left and its preparation steps on the right. Multipart
dishes keep their existing parent-before-parts, named-parts, parent-after-parts
order; each block becomes two columns rather than flattening that cooking order.

The picture stays whole and above the cooking content, while its wide-screen
band becomes shorter so the useful cooking information gets more of the
viewport. The columns have no fixed height and do not hide overflow. Long steps
wrap normally and make the page taller when they need to. The `Näytä määrät`
toggle sits beside the first `Valmistus` heading (#351).

## Casting a recipe to a TV

The cooking view carries an optional Google Cast action (#176). When a
`CAST_APP_ID` is configured and Google's sender SDK reports support, its native
Cast launcher appears under the title. Starting or resuming a session sends a
versioned, display-only recipe message: title, formatted multiplier, scaled
ingredient strings and instructions. Navigating to another recipe or multiplier
while the origin-scoped Cast session remains active sends that newly rendered
state as soon as the page joins the session.

Whether that row is on the screen at all follows the SDK's cast state, and
nothing else: `NO_DEVICES_AVAILABLE` hides it, any other state shows it. This
change proposes taking that decision away from the launcher element. Google's
launcher hides itself with an inline `display: none` and does not reliably undo
it when a device turns up later, which left the row's `Lähetä televisioon`
label standing next to an invisible button — the shape a member first saw on a
live TV-less page. An author `!important` in the island's own `<style>` outranks
that inline style, so the button is visible whenever the row is.

How long the recipe stays on the TV is the receiver's business, not the phone's.
This change proposes starting it with `disableIdleTimeout: true` (#229). Started
any other way, the framework closes the receiver once it goes idle — and a
receiver that plays no media counts as idle the moment its last sender
disconnects, so putting the phone down, locking the screen or swiping Ruokalista
away took the recipe off the screen mid-cooking. With the timeout off, the
session ends only on an explicit stop from a sender, which is what the Cast
launcher already sends. Nothing keeps the phone artificially awake for this.
Reopening Ruokalista does not start a second session: the sender's
`ORIGIN_SCOPED` auto-join rejoins the running one, and the resumed-session
handler pushes the current recipe to it, so the cook can still change what is on
the TV or stop casting.

The device keeps a clock of its own on top of that. A Nest Hub, and by
Google's issue tracker a Chromecast with Google TV, goes back to its ambient
screen about ten minutes after the last media was loaded, however the receiver
was started (#372). So the receiver carries a hidden `<cast-media-player>` and
loads the app icon into it, titled with the recipe, whenever a recipe arrives
and again every nine minutes — the keep-alive Home Assistant's own Nest Hub
receiver uses. The player and the touch controls the framework adds on a touch
screen are hidden with an author `!important`.

`GET /cast/receiver` is deliberately public because a Chromecast has none of
the member's session cookie. It is also deliberately data-free: it reads no D1
row and accepts no recipe id. `src/cast.ts::castRecipe` removes household,
source, edit, image and product data before the sender passes the message over
`CAST_NAMESPACE`; the receiver validates that shape and builds text nodes rather
than markup from it.

The receiver is a separate 16:9 screen rather than the phone shell stretched
wide. Ingredients and preparation stay in adjacent columns under the title and
multiplier. `src/cast.ts::CAST_RECEIVER_ISLAND` reduces a shared type scale
until an ordinary recipe fits the available height, while the viewport itself
never becomes a scrolling TV page.

Shrinking is the last thing it does, because the whole recipe being on one
screen is the point. `fit()` first tries each of three column layouts and keeps
whichever ends at the biggest type, with a tie going to the plainest: the even
`columns`, then `split` — a long ingredient list flowed into two sub-columns
with width taken from the method (#180) — and, this change proposes, `lean`,
which is the opposite shape, a handful of ingredients narrowed so a page of
method gets the width. Flowing the method itself into sub-columns is
deliberately not a candidate: a paragraph needs the same area whatever shape it
is poured into.

This change also proposes treating a receiver no taller than 800 px as a small
dense panel rather than a small television. A Nest Hub is 1024×600 across seven
diagonal inches — about 170 pixels to the inch, against roughly fifty on a TV —
so the same `vw` size is a fraction of the physical height in the kitchen that
it is on the television, and a 1024×600 screenshot looked at on a laptop
flatters it by nearly two to one. Under that media query the type has a much
larger `rem` minimum and the page's margins, gaps and row spacing are cut back
to pay for it, while the title is allowed to get smaller so a long recipe name
stops taking an eighth of the screen. A television is untouched, because a
receiver that trims its margins loses them to overscan. `tests/cast.spec.ts`
measures the result in millimetres at the panel's own density rather than in
CSS pixels, and writes the two review pictures described in
`docs/screenshots/README.md` (#227).

### Server-rendered inline script islands

The remaining hand-written islands follow the same discipline because their
strings reach the browser without transpilation:

- `src/html.ts::SAVE_BAR_ISLAND` — proposed for issue #217, see the save bar
  above. It ships with the bar rather than from the shell, so a screen without
  one carries no script at all.

- `src/keep-awake.ts::KEEP_AWAKE_ISLAND`, called from `recipeBody()` in
  `src/recipes.ts` and inserted directly into the recipe detail markup (issue
  #65, PR #75) — not a global slot on `page()`. It tries
  `navigator.wakeLock.request('screen')` first; on absence or rejection it
  falls back to a gesture-started, looping, silent inline `<video>` (a ~2s
  base64 `data:video/mp4` clip, `SILENT_VIDEO`, generated locally with ffmpeg
  and embedded in the TS source — old iOS keeps the display awake while inline
  media plays). A `requestGeneration` counter discards a native wake-lock
  request that resolves after the tab was already backgrounded, and
  `pagehide`/`pageshow` handlers stop and reacquire the lock across Safari's
  back-forward cache.
- `src/shopping-screens.ts::SHOPPING_ISLAND` — proposed for issue #159, see
  the shopping list above.
- `src/shopping-screens.ts::KEEP_PLACE` — issue #323, and the reason the list
  no longer carries `#aines-…` anchors. On a bubble-phase `click` on a link, or
  `submit` of a form, inside a `[data-lista]` list and not cancelled by anybody,
  it writes the rows around the pressed one that belong to another ingredient
  — outwards, forwards first, the pressed row last — each as `{row key,
  ingredient, list, viewport Y}`. It counts the rows it accepts rather than the
  rows it passes, so a run of same-ingredient rows cannot exhaust the search
  before it has looked past them. On arrival it reads that back, removes it,
  finds the first of those rows that still exists (same key in the same list,
  else the same key, else the same ingredient) and scrolls it back to its own Y — once at parse time and once
  more on `load`, because the first attempt runs while the list is still shorter
  than it will be and a browser clamps a scroll to the height it has. It stands
  down on an explicit `#` anchor, on a position the browser restored itself, and
  on the first touch, wheel or key from the member.

  Nothing else writes, which is the point: two earlier rounds of #323 kept
  state from the *touch* (any click inside a list) and spent it at `pagehide`,
  so reading a row and then leaving by the tab bar left a place behind for a
  later visit to land on. It also exposes `window.ruokalistaKeepPlace(node)` —
  the one explicit hook — because `product-picker.ts::reloadOnto` leaves by
  itself long after the submit that started the save was cancelled, and there
  is no press left for the screen to read the row off. The recipe screen
  defines no such function, so the same client call is a no-op there.
- `src/cast.ts::CAST_SENDER_ISLAND` and `CAST_RECEIVER_ISLAND` — proposed for
  issue #176. The sender feature-detects Google's framework and keeps the action
  hidden when unavailable; the receiver validates custom messages and writes
  their strings with `textContent`.

These hand-written islands remain ES5 (`var`, no arrow functions, no regular
expressions inside template strings). The editor's image-upload island in
`src/recipe-editor.ts`, the PWA client in `src/pwa-content.ts`, and the small
intake-job polling script remain unchanged too.

### The recipe browser's instant search (issue #307)

`src/client/recipe-browser.ts` is the fourth fixed entry in
`scripts/build-client.mjs`, at **ES5** like the others, and is embedded by
`src/recipe-browser.ts` on every screen that lists recipes. It filters the rows
already on the page as they are typed against, hides the now-pointless **Hae**
button and stops the form submitting. Without it the screen keeps the
server-side `?q=` search it always had.

Its one subtlety is described in [recipes](recipes.md): a page reached with
`?q=` holds only what the server matched, so the client replaces it once with
the whole list and carries the text in `#haku=` — including onto the `action`
and `formaction` of the list's bulk form, which is how a typed search survives a
post. Run `npm run generate:client` after editing it.

### Typed intake client

`src/client/intake.ts` is the single implementation of page preparation and
queued-import submission (#263). `scripts/build-client.mjs` now builds two fixed
entries: intake at **ES5**, and the existing image splitter at **ES2019**. It
writes committed string modules under `src/generated/`; `intake-screens.ts`
embeds the intake string in the same place as before, without a new route or
framework. Run `npm run generate:client` after edits. `npm run check:client`
rejects either missing or stale output, and the DOM tsconfig checks both clients.
The splitter's generated bytes and API requirements are unchanged.

The intake form passes only three positive integer limits through escaped
`data-*` attributes, using the same constants as server validation. User text,
URLs, guidance, recipe identity and mode stay in ordinary form controls and are
read on submit; they are never interpolated into the script. No Worker-only
module or model SDK enters the browser bundle.

Keep the ES5-style control flow (`var` and functions) in this typed source:
esbuild's ES5 target prevents the minifier introducing modern syntax, but does
not generally lower arbitrary ES6 syntax to ES5. Type annotations do not change
that browser floor. See https://esbuild.github.io/content-types/#es5-is-not-supported-well.
Required APIs (`fetch`, `Promise`) and optional photo APIs are still detected at
runtime. Without the required APIs, the disabled button and JavaScript guidance
remain; without image decoding, pasted/linked input still works. The serial image
chain, early bitmap/canvas release, page order and limits, error wording, and
queued-import/edit request protocol stay the same. Existing intake and edit
browser tests exercise the generated program, not a retained legacy copy.

## Browser compatibility

Issue #65 establishes old-browser support as a standing frontend requirement,
with older iPads and Safari as important targets. Keep core reading, planning
and navigation server-rendered and usable without optional browser APIs. Ship
enhancements through feature detection and compatible syntax, add a modest
fallback when it preserves an important flow, and let unsupported extras fail
quietly without taking the page with them. Inline browser scripts are delivered
without transpilation, so write them for the oldest target they need to serve.

The owner narrowed the no-script part in #358: only the recipe reading page has
to work without JavaScript. The shopping list requires it: a row opens only
with scripts (#358), though the tick link, the send form and the plain product
screen still work as plain HTML.

## The recipe-image admin screen

PR #115 proposes replacing #97's paid three-screen flow with an admin-only list
and confirmation screen:

1. `GET /admin/recipe-images` (`recipeImageAdminScreen`) — every dish and the
   freshness of its picture.
2. `GET /admin/recipe-images/confirm` (`recipeImageConfirmScreen`) — the exact
   recipes in cell order, the shared prompt and the contact-sheet file input.

The proposed confirmation screen deliberately requires modern JavaScript. It
loads the committed browser bundle from an admin-gated route, cuts and validates
the whole sheet before uploading any crop, then PUTs 512 px PNGs through the
existing recipe-image API. The page says that JavaScript is required and leaves
the action disabled until the bundle is ready.

Selection UX worth reusing elsewhere: recipes missing or with a stale picture
are checkboxes, preselected up to `MAX_CELLS`; recipes with a current picture
sit behind a closed `<details class="image-current">` with their own separate
regenerate button and no checkbox in the main list, so a fresh row can never
share a checkbox with an actionable one. A manually-uploaded picture
(`ImageOrigin` "manual") gets no checkbox at all — only the editor replaces it.
(`src/recipe-image-admin.ts::currentSection`, `src/image-freshness.ts::imageStatus`.)

CSS gotcha documented inline in `recipe-image-admin.ts`'s `LIST_STYLE`: the
global `form.stacked label { display: block }` rule in `src/html.ts` beats a
less-specific `.image-list label`, stacking a row's checkbox, picture and title
vertically. The fix is a list-item-scoped selector (`.image-list li label`) —
worth knowing before any future admin or stacked-form screen wants an inline
row of controls.

## Related docs

- `docs/codebase/intake.md` — the background import, correction screen and
  `lineRow`.
- `docs/codebase/recipe-images.md` — the generator and freshness rules this
  admin screen is built on.
- `docs/codebase/testing.md` — the browser suite that walks these screens.

## Publishing, on the screens (issue #143)

Three screens gained something, and the shapes are worth knowing before adding a
fourth.

- **`/recipes` is one form.** The whole list posts to `/recipes/julkaisu` with a
  checkbox per row and two submit buttons that differ only by `value`. The
  checkbox is a sibling of the row's link rather than inside it, so tapping a
  row still opens the recipe; `.recipes.is-selectable` is the rule that lays
  those two out side by side. A published row carries a `.badge.is-published`.
- **Shared recipes sit in the `/recipes` list** since #335, with a
  `.badge.is-shared` and an invisible `.recipe-pick-gap` in place of the tick,
  so the rows still line up. **Piilota jaetut reseptit** filters them out and
  is remembered per browser; `/recipes/julkiset` redirects to the list.
- **The recipe screen ends in `.recipe-sharing`**, which holds both this
  household's default portions and — for the owner only — the publish control.
  Both are about this household's relationship to the recipe rather than about
  the cooking, which is what the rest of the screen is for. A non-owner gets a
  `.shared-from` line under the title instead of an edit link, said before the
  ingredients because whose recipe this is changes how it should be read.

`PUBLISH_STYLE` in `src/recipes.ts` holds the rules, beside the screens that use
them rather than in the shell — the same arrangement as `MENTION_STYLE`. None of
it needs a script.

## Changing a category on several recipes at once (issue #199)

This pull request proposes a second thing the list's existing selection can do:
`categories.ts::categoryBulkControls` renders a `<select>` of the seven
categories and two buttons whose `formaction` sends the same form to
`POST /recipes/kategoriat` (`src/category-bulk.ts::categoryBulkForm`). One form,
one set of checkboxes; a row ticked for publishing is the same row ticked for a
category, which is why this is not a second selection UI.

Three rules the proposal treats as fixed:

- **One category per press, added or removed.** The bulk edit never replaces a
  recipe's whole set, so a category the member cannot see on this screen cannot
  be lost to a button on it. The editor's checkbox picker is still the only
  place a recipe's categories are set wholesale.
- **Ownership is `recipe-publish.ts::ownedDishes`**, now exported and shared
  with publishing rather than restated. Another household's recipe, a part of a
  dish and an id that never existed are all absent from the result, so the empty
  selection refusal is the answer to all three.
- **The count is said twice.** Before the press,
  `categories.ts::SELECTION_COUNT_ISLAND` keeps `.selection-count` reading
  `3 reseptiä valittuna`; without JavaScript that line is the plain sentence the
  server rendered and every button still works. After it, the notice counts what
  actually moved and says separately how many were already in that state.

The list comes back in the same search and category filter it was posted from,
and a refusal keeps the chosen category in the box — `ownRecipeList` takes the
bulk control's state as its own parameter, deliberately separate from the
category the list is filtered to.

## Curating the categories, from the admin panel (issue #199)

This pull request also proposes `/admin/kategoriat`
(`src/category-admin.ts::categoryAdminScreen`), behind `requireAdminScreen`, and
a row on the admin panel pointing at it. It is the screen that makes the
vocabulary data rather than code — see
[ADR-0013](../adr/0013-the-category-vocabulary-is-curated-not-compiled.md) and
[recipes](recipes.md).

The shape, and why:

- **One row per category**, each with the label in a text box, the slug and the
  recipe count in the meta line under it, and the actions under that. The slug
  is printed rather than editable: it is what recipes store, so it is derived
  from the label once and never again.
- **Every action is its own form.** A row with one text field and four submit
  buttons is a row where pressing Enter does something surprising, so renaming,
  ↑, ↓ and Poista do not share a form.
- **↑ and ↓ swap two positions**, and the button that would do nothing is simply
  not drawn on the first and last rows.
- **Removal is a screen, not a dialog**
  (`categoryDeleteScreen`): it lists the recipes that would lose the category
  and says how many, because that list is the whole point and a browser confirm
  cannot show it. The POST then detaches and deletes in one batch. No recipe is
  ever deleted.
- **An empty vocabulary is a legal state.** `categoryChoices` and
  `categoryBulkControls` render nothing at all when the list is empty, and
  `categoryFilter` already did — which is the same markup a recipe with no
  category has always produced.

Nothing here needs a script, and no screen on the reading path changed shape:
the picker and the chip row are the same markup drawn from a query instead of a
constant.
