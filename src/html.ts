/**
 * The one HTML shell. Server-rendered, mobile-first — dishes get chosen at the
 * kitchen table and a recipe gets read at the hob.
 *
 * `html` is a tagged template that escapes every interpolated value. To put
 * already-built markup in, wrap it in `raw()`; that is the only way past the
 * escaping, so it is also the only thing to look at when reviewing for XSS.
 */

import { PWA_CLIENT_SCRIPT, THEME_COLOR, THEME_COLOR_DARK } from "./pwa-content.ts";
import { formatMultiplier, MULTIPLIER_CHOICES } from "./scaling.ts";

/**
 * Written out longhand rather than as a `constructor(readonly value: string)`
 * parameter property, because node's `--experimental-strip-types` only removes
 * types and cannot desugar one. That single line made every module that reaches
 * this one — which is most of them, through `auth.ts` — impossible to load in a
 * `dev/` check, and the storage failure cases in
 * `dev/check-recipe-image-commit.ts` are exactly the kind that cannot be
 * provoked through a browser. Same class, same behaviour, one more line.
 */
export class Raw {
  readonly value: string;

  constructor(value: string) {
    this.value = value;
  }
}

export function raw(value: string): Raw {
  return new Raw(value);
}

export function html(
  strings: TemplateStringsArray,
  ...values: unknown[]
): Raw {
  let out = strings[0] ?? "";

  for (let i = 0; i < values.length; i++) {
    out += render(values[i]) + (strings[i + 1] ?? "");
  }

  return new Raw(out);
}

function render(value: unknown): string {
  if (value instanceof Raw) return value.value;
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map(render).join("");
  return escape(String(value));
}

export function escape(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * The shared visual foundation. Hierarchy is carried by colour tokens rather
 * than by opacity — faded text on a phone in a bright kitchen is the first
 * thing to become unreadable — and every control is at least a thumb tall.
 */
const STYLES = `
  /* The device decides light or dark (#355). The light colours stand alone in
     :root and the dark ones override them under prefers-color-scheme, rather
     than one light-dark() per token: Safari only understands light-dark() from
     17.5, and an older iPad that cannot read it drops every token at once, so
     its buttons lose their fill and its borders vanish. The media query works
     back to Safari 12.1. */
  :root {
    color-scheme: light dark;
    --bg: #ffffff;
    --fg: #16181d;
    --muted: #5c6270;
    --edge: #e1e4ea;
    --surface: #f5f6f8;
    --accent: #1f5d3c;
    --accent-fg: #ffffff;
    --warn: #8a3312;
    /* Shadows under a floating menu, a toast and a bottom sheet: darker in the
       dark, or they disappear against the page. */
    --shadow-soft: rgba(0,0,0,.12);
    --shadow: rgba(0,0,0,.18);
    --shadow-strong: rgba(0,0,0,.22);

    --tap: 2.75rem;
    --tap-compact: 2.25rem;
    --radius: .5rem;
    --tabs-height: 3.75rem;
    /* The height the save-bar slot reserves for the fixed save bar: its own
       padding, the status line whose height is reserved either way, the gap,
       and a full-height button. Written out so the space kept in the flow and
       the space taken over it are the same number. */
    --save-bar-height: calc(1.2rem + 1.4rem + .5rem + var(--tap));
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --bg: #15171c;
      --fg: #ecedf1;
      --muted: #a3a9b6;
      --edge: #2d313a;
      --surface: #1d2027;
      --accent: #7fd6a4;
      --accent-fg: #10251a;
      --warn: #f0a98a;
      --shadow-soft: rgba(0,0,0,.5);
      --shadow: rgba(0,0,0,.5);
      --shadow-strong: rgba(0,0,0,.6);
    }
  }
  * { box-sizing: border-box; }
  /* The hidden attribute is how the islands hide things, and the browser
     implements it as a default display:none that any rule of its own beats.
     Several elements below do have such a rule, so this says the attribute
     wins. (No backticks in here: this stylesheet is a template literal.) */
  [hidden] { display: none !important; }
  /* No picture may be wider than the screen it is on. Recipe images arrive from
     outside and are whatever size the tool that made them chose. */
  img { max-width: 100%; height: auto; }
  body {
    margin: 0; padding: 0; background: var(--bg); color: var(--fg);
    font: 1rem/1.55 system-ui, sans-serif;
    -webkit-text-size-adjust: 100%;
  }
  main {
    margin: 0 auto; padding: 1rem;
    max-width: 40rem;
  }
  body.has-tabs main {
    padding-bottom: calc(var(--tabs-height) + env(safe-area-inset-bottom) + 1.5rem);
  }
  /* A pinned save bar (#298) covers a band above the tab strip for the whole
     of the screen, so the screen needs that band's worth of room at its end —
     otherwise whatever comes after the form, like the editor's Poista resepti,
     can never be scrolled clear of it. Later than the rule above and of the
     same weight, so it is the one that wins where it applies. */
  body.has-tabs:has(.save-bar-slot.is-pinned) main {
    padding-bottom: calc(
      var(--tabs-height) + env(safe-area-inset-bottom) +
      var(--save-bar-height) + 1.5rem
    );
  }

  h1 { font-size: 1.5rem; line-height: 1.25; margin: 0 0 1rem; letter-spacing: -.01em; }
  h2 { font-size: 1.15rem; margin: 1.75rem 0 .5rem; }
  h3 { font-size: .8rem; font-weight: 600; letter-spacing: .04em;
    text-transform: uppercase; color: var(--muted); margin: 1.25rem 0 .35rem; }
  a { color: inherit; }
  ul { list-style: none; margin: 0; padding: 0; }

  :focus-visible {
    outline: 2px solid var(--accent); outline-offset: 2px; border-radius: .2rem;
  }

  /* ---------------------------------------------------------- the shell */

  .topbar {
    position: sticky; top: 0; z-index: 2;
    display: flex; align-items: center; justify-content: space-between; gap: .5rem;
    margin: 0 auto; padding: calc(.5rem + env(safe-area-inset-top)) 1rem .5rem;
    max-width: 40rem;
    background: var(--bg);
  }
  .wordmark {
    font-size: .95rem; font-weight: 600; letter-spacing: .01em;
    color: var(--muted); text-decoration: none;
  }
  .account { position: relative; }
  .account > summary {
    display: flex; align-items: center; justify-content: center;
    width: var(--tap); height: var(--tap); margin-right: -.6rem;
    list-style: none; cursor: pointer; color: var(--muted); border-radius: 50%;
  }
  .account > summary::-webkit-details-marker { display: none; }
  .account[open] > summary { color: var(--fg); background: var(--surface); }
  .account-menu {
    position: absolute; right: 0; top: calc(100% + .25rem); z-index: 3;
    min-width: 12rem; padding: .5rem;
    background: var(--bg); border: 1px solid var(--edge);
    border-radius: var(--radius);
    box-shadow: 0 .5rem 1.5rem var(--shadow-soft);
  }
  .account-menu form { margin: 0; }
  .account-menu button { width: 100%; }
  .account-menu a {
    display: flex; align-items: center;
    min-height: var(--tap); padding: 0 .6rem; margin-bottom: .35rem;
    font-weight: 600; text-decoration: none;
    border-bottom: 1px solid var(--edge);
  }

  .tabs {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 2;
    display: flex;
    padding-bottom: env(safe-area-inset-bottom);
    background: var(--bg); border-top: 1px solid var(--edge);
  }
  .tabs a {
    flex: 1;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: .15rem; min-height: var(--tabs-height); padding: .4rem .2rem;
    font-size: .7rem; text-decoration: none; color: var(--muted);
    border-top: 2px solid transparent;
  }
  .tabs a[aria-current] { color: var(--accent); border-top-color: var(--accent); font-weight: 600; }
  .tabs svg { width: 1.4rem; height: 1.4rem; }

  /* ---------------------------------------------------------- controls */

  button, .button {
    display: inline-flex; align-items: center; justify-content: center; gap: .4rem;
    min-height: var(--tap); padding: .5rem 1rem;
    font: inherit; color: inherit; text-decoration: none;
    background: var(--surface); border: 1px solid var(--edge);
    border-radius: var(--radius); cursor: pointer;
  }
  .button, button.primary {
    color: var(--accent-fg); background: var(--accent);
    border-color: var(--accent); font-weight: 600;
  }
  button.quiet { background: transparent; color: var(--muted); }
  input[type=search], textarea, select, input[type=text], input[type=number],
  input:not([type]) {
    width: 100%; min-height: var(--tap); padding: .55rem .7rem; font: inherit;
    background: var(--bg); color: inherit;
    border: 1px solid var(--edge); border-radius: var(--radius);
  }
  input[type=search] { flex: 1; }
  textarea { resize: vertical; line-height: 1.5; }
  input[type=file] { font: inherit; }

  form { display: flex; gap: .5rem; margin-bottom: 1rem; }
  form.stacked { display: block; }
  form.stacked label { display: block; margin: 1rem 0 .3rem; font-size: .9rem;
    font-weight: 600; }
  form.inline { display: flex; gap: .3rem; align-items: center; margin: 0; }
  form.inline input { width: 3.6rem; min-height: var(--tap-compact);
    padding: .25rem; text-align: center; }
  form.inline button { min-height: var(--tap-compact); padding: .25rem .6rem;
    font-size: .85rem; }

  /* ------------------------------------------------------------ screens */

  .recipes li { border-bottom: 1px solid var(--edge); }
  .recipes a { display: flex; align-items: center; gap: .7rem;
    min-height: var(--tap); padding: .75rem 0; text-decoration: none; }
  .recipes-text { display: flex; flex-direction: column; justify-content: center;
    min-width: 0; }
  .recipes .meta, .yield, .empty { color: var(--muted); font-size: .85rem; }
  .lines li { padding: .55rem 0; font-size: 1.05rem; border-bottom: 1px solid var(--edge); }
  .amount { font-weight: 600; font-variant-numeric: tabular-nums; }
  .source { display: block; margin-top: .1rem; color: var(--muted); font-size: .8rem; }
  .source-text { white-space: pre-wrap; color: var(--muted); font-size: .85rem;
    margin: .5rem 0 0; }
  .source-link { margin: .5rem 0 0; font-size: .85rem; word-break: break-all; }
  .yield { margin: 0 0 1rem; }
  .yield.is-scaled {
    display: inline-block; padding: .3rem .6rem;
    color: var(--accent); font-size: .85rem; font-weight: 600;
    background: var(--surface); border-radius: var(--radius);
  }
  .recipe-edit { margin-top: 2rem; font-size: .9rem; }
  .recipe-edit a { color: var(--muted); }
  .keep-awake {
    display: flex; align-items: center; gap: .6rem; margin: 1rem 0;
    color: var(--muted); font-size: .85rem;
  }
  .keep-awake[hidden] { display: none; }
  .keep-awake button { flex: none; min-height: var(--tap-compact); padding: .3rem .6rem; }
  .keep-awake button[hidden] { display: none; }
  .keep-awake-video {
    position: fixed; left: 0; bottom: 0; width: 1px; height: 1px;
    opacity: .001; pointer-events: none;
  }
  ol { padding-left: 1.2rem; }
  ol li { margin-bottom: .5rem; }

  .edit-lines, .edit-steps { padding-left: 1.2rem; }
  .line { padding: .75rem 0; border-bottom: 1px solid var(--edge); }
  .line.is-new { border-left: 3px solid var(--accent); padding-left: .6rem; }
  .amounts { display: flex; gap: .4rem; margin-bottom: .4rem; }
  /* "Tämä on uusi aines" (issue #298). When the model matched a line to an
     ingredient the household already has and it was wrong, saying so was five
     steps: open the picker, scroll it back to the top past every ingredient
     there is, approve a new one, open Lisätiedot, type the name again. It is
     one tick here, and the name it creates is the one the model already
     proposed on this row.

     The reveal is a sibling selector rather than :has(), so the name stays
     editable on an older Safari too; the tick itself needs no CSS to work at
     all, because the answer is a checkbox the server reads. */
  .as-new {
    display: flex; flex-wrap: wrap; align-items: center; gap: .35rem;
    margin-top: .4rem;
  }
  .as-new input[type=checkbox] { width: auto; min-height: 0; margin: 0; }
  .as-new label {
    display: inline-flex; align-items: center;
    min-height: var(--tap-compact);
    color: var(--muted); font-size: .85rem; cursor: pointer;
  }
  .as-new-name { display: none; flex-basis: 100%; }
  .as-new-toggle:checked ~ .as-new-name { display: block; }
  .as-new-toggle:checked ~ label { color: var(--accent); font-weight: 600; }
  .badge {
    display: inline-block; margin-bottom: .35rem; padding: .15rem .45rem;
    font-size: .75rem; color: var(--muted);
    border: 1px solid var(--edge); border-radius: .25rem;
  }
  .remove { display: inline-flex; align-items: center; gap: .35rem;
    min-height: var(--tap-compact); font-size: .85rem; color: var(--muted); }
  .remove input { width: auto; min-height: 0; }
  .meta { color: var(--muted); font-size: .85rem; }
  .batch-actions { display: flex; flex-wrap: wrap; gap: .5rem; }
  .control-row { display: flex; gap: .5rem; align-items: center; }
  .control-row input { width: 5rem; text-align: center; }
  /* One tap for the four multipliers a household actually uses, and a box for
     everything else — the domain takes any positive number. */
  .multiplier-choice { display: flex; flex-wrap: wrap; gap: .4rem; align-items: center; }
  .multiplier-choice button { min-width: 3.5rem; padding: .4rem .6rem; }
  .multiplier-choice .is-current { background: var(--accent); color: var(--bg);
    border-color: var(--accent); }
  .multiplier-choice input { width: 4.5rem; text-align: center; }
  .section { font-size: .85rem; }
  .edit-step { flex-direction: column; align-items: stretch; }
  .part, .part-method, .part-finish-lines { margin: 1.5rem 0; padding-left: .7rem;
    border-left: 3px solid var(--edge); }
  .part h2, .part-method h2, .part-finish-lines h2 { margin-top: 0; font-size: 1.05rem; }
  .ingredients li { padding: .5rem 0; border-bottom: 1px solid var(--edge); }
  .position { width: 3rem !important; flex: none !important; color: var(--muted); }
  .edit-steps li { display: flex; gap: .4rem; align-items: flex-start; }
  .edit-steps li.has-phase { flex-wrap: wrap; }
  .edit-steps li.has-phase > label { flex-basis: 100%; }
  /* The to-do list of dishes (#345): one card per dish, the recipe its own
     tap, Kokattu the one loud button and Muokkaa the quiet one beside it. */
  .cook-list { display: flex; flex-direction: column; gap: .5rem;
    margin: 0 0 1rem; padding: 0; list-style: none; }
  .cook-item { display: flex; flex-wrap: wrap; align-items: center;
    gap: .4rem .75rem; padding: .5rem .7rem; background: var(--surface);
    border: 1px solid var(--edge); border-radius: var(--radius); }
  .cook-dish { display: flex; align-items: center; gap: .6rem;
    flex: 1 1 14rem; min-width: 0; min-height: var(--tap);
    color: inherit; text-decoration: none; }
  .cook-dish .recipe-image.is-thumb { flex: none;
    width: 3rem; height: 3rem; border-radius: 50%; }
  .cook-title { flex: 1 1 auto; min-width: 0; font-weight: 600;
    overflow-wrap: break-word; }
  .cook-size { flex: none; padding: .2rem .55rem;
    font-size: .75rem; font-weight: 600; white-space: nowrap;
    color: var(--accent); border: 1px solid var(--accent); border-radius: 1rem; }
  .cook-actions { display: flex; align-items: center; gap: .75rem;
    margin-left: auto; }
  .cook-edit { display: inline-flex; align-items: center;
    min-height: var(--tap-compact); font-size: .85rem; color: var(--muted); }
  .cook-more { text-align: center; font-size: .9rem; }
  .chosen { list-style: none; margin: .25rem 0 0; padding: 0; }
  .chosen li {
    display: flex; align-items: center; gap: .75rem;
    padding: .35rem 0; min-height: var(--tap-compact);
    border-bottom: 1px solid var(--edge);
  }
  .chosen img {
    width: 3rem; height: 3rem; object-fit: cover;
    border-radius: var(--radius); background: var(--surface);
  }
  .chosen .page-name { flex: 1; }
  /* The add screen's one box (#350): one line tall until something is typed
     or pasted, then as tall as what it holds, up to most of a phone screen.
     field-sizing does it where the browser knows it; the island does it
     everywhere else. */
  textarea.grow { resize: none; overflow-y: auto; max-height: 60vh;
    field-sizing: content; }
  .box-kind { min-height: 1.3rem; margin: .35rem 0 .5rem; }
  .intake-go { display: flex; flex-wrap: wrap; gap: .5rem; }
  .intake-go button[type=submit] { flex: 1; }
  .intake-or { display: flex; align-items: center; gap: .75rem;
    margin: 1.75rem 0 .75rem; color: var(--muted); font-size: .85rem; }
  .intake-or::before, .intake-or::after { content: ""; flex: 1;
    border-top: 1px solid var(--edge); }
  /* A file input is drawn as the label beside it: the browser's own control
     says "Choose File" in the browser's language, and is a poor thumb target. */
  form.stacked label.photo-tile {
    display: flex; align-items: center; gap: .9rem;
    margin: 0 0 .5rem; padding: .9rem 1rem; font-size: 1rem; font-weight: 400;
    background: var(--surface); border: 1px solid var(--edge);
    border-radius: var(--radius); cursor: pointer;
  }
  label.photo-tile svg { flex: none; width: 1.5rem; height: 1.5rem; }
  label.photo-tile strong { display: block; }
  label.photo-tile .meta { display: block; color: var(--muted); font-size: .85rem; }
  .photo-input { position: absolute; width: 1px; height: 1px; opacity: 0;
    overflow: hidden; }
  .photo-input:focus-visible + label.photo-tile { outline: 2px solid var(--accent);
    outline-offset: 2px; }
  .photo-input:disabled + label.photo-tile { opacity: .5; cursor: default; }
  .status { margin: .5rem 0 0; color: var(--fg); font-size: .9rem; font-weight: 600; }
  /* What an assisted edit proposes to change (#208), on the intake review. */
  .prompt-changes { list-style: disc; margin: .35rem 0 1rem; padding-left: 1.1rem; }
  .progress {
    margin: .35rem 0 0; padding: .6rem .8rem;
    font-size: .85rem; color: var(--muted);
    background: var(--surface); border-radius: var(--radius);
  }
  .ingredient-row {
    display: flex; align-items: baseline; gap: .75rem;
    min-height: var(--tap-compact);
  }
  .ingredient-name { flex: 1; }
  .rename > summary {
    display: flex; align-items: baseline; gap: .75rem;
    min-height: var(--tap); padding: .1rem 0; cursor: pointer;
    list-style: none;
  }
  .rename > summary::-webkit-details-marker { display: none; }
  .rename[open] > summary .ingredient-name { font-weight: 600; }
  /* Nothing else says these rows open. A chevron does, without a second line. */
  .rename > summary::after {
    content: "›"; color: var(--muted); font-size: 1.1rem; line-height: 1;
    transition: transform .1s;
  }
  .rename[open] > summary::after { transform: rotate(90deg); }
  .rename form.inline { margin: .4rem 0 .6rem; }
  .rename form.inline input { width: auto; flex: 1; text-align: left; }
  /* The same row for a member who cannot rename: no chevron, because nothing
     opens, and no pointer, because nothing happens if they press it. */
  .rename.is-readonly {
    display: flex; align-items: baseline; gap: .75rem;
    min-height: var(--tap); padding: .1rem 0;
  }
  /* The cupboard's own screen: a short list of staples, each with the one
     thing there is to do to it. */
  .pantry li {
    display: flex; align-items: baseline; gap: .75rem;
    min-height: var(--tap); padding: .5rem 0;
    border-bottom: 1px solid var(--edge);
  }
  .pantry .ingredient-name { flex: 1; }
  .pantry form { margin: 0; }
  /* The move between the two shopping sections, inside the opened row. */
  .pantry-action { margin: .2rem 0 .6rem; }
  .pantry-action button { width: 100%; }
  /* A row left off this one list (#313), ticked straight on the row (#318).
     The link is a whole tap target tall and the box is drawn inside it, so a
     thumb hits it without the box having to be finger-sized and shout. */
  .row-tick {
    flex: none; display: flex; align-items: center; justify-content: flex-end;
    width: var(--tap); min-height: var(--tap); text-decoration: none;
  }
  .row-tick::before {
    content: ""; display: flex; align-items: center; justify-content: center;
    width: 1.25rem; height: 1.25rem; font-size: .85rem; line-height: 1;
    border: 1px solid var(--edge); border-radius: .25rem;
    background: var(--surface);
  }
  .row-tick.is-on::before {
    content: "✓"; color: var(--accent-fg);
    background: var(--accent); border-color: var(--accent);
  }
  /* The cupboard's rows are offered no tick and still have to line up with
     the rows above them. */
  .row-tick.is-absent::before { content: none; }
  .shopping-item.is-excluded .shopping-name,
  .shopping-item.is-excluded .shopping-total { color: var(--muted); }
  .shopping-item.is-excluded .shopping-thumb img { opacity: .45; }
  .shopping-excluded-note { margin: .2rem 0 .6rem; }
  .shopping-left-out { margin: 0 0 1rem; padding: 0; list-style: none;
    color: var(--muted); font-size: .9rem; }
  /* By ingredient name or by dish (#318) — the same rows, read two ways. */
  .shopping-grouping { display: flex; gap: .4rem; margin: 0 0 .6rem; }
  .shopping-grouping .button {
    flex: 1; padding: .4rem .6rem; text-align: center;
    color: inherit; background: var(--surface);
    border-color: var(--edge); font-weight: 400;
  }
  .shopping-grouping .button.is-current {
    color: var(--accent-fg); background: var(--accent);
    border-color: var(--accent); font-weight: 600;
  }
  .shopping-group { margin: 1.1rem 0 .1rem; font-size: .95rem;
    color: var(--muted); text-transform: uppercase; letter-spacing: .04em; }
  .shopping-section { margin: 1.6rem 0 .2rem; font-size: 1.05rem; }
  .shopping-section + .empty { margin-top: 0; }
  button.danger {
    color: var(--accent-fg); background: var(--warn);
    border-color: var(--warn); font-weight: 600;
  }
  .plain li { padding: .35rem 0; color: var(--muted); }
  form.confirm { display: block; margin: 1.5rem 0 1rem; }
  .nothing { padding: 1.5rem 0; text-align: center; }
  .nothing .empty { margin: 0 0 1rem; }
  .recipe-delete { margin-top: 2.5rem; font-size: .9rem; }
  .recipe-delete a { color: var(--warn); }
  .review-title { margin: 0; font-size: 1.25rem; font-weight: 600; }
  .creating {
    padding: .6rem .8rem; margin: 1rem 0;
    font-size: .9rem; color: var(--muted);
    background: var(--surface); border-radius: var(--radius);
  }
  .line-note {
    display: block; margin-top: .15rem;
    color: var(--warn); font-size: .8rem;
  }
  /* The picture found on an imported page, shown before it is saved (#205).
     Contained rather than cropped: the point of showing it is to let somebody
     see that it is the dish and not the site's masthead, and a crop is exactly
     what would hide that. */
  .found-image { margin: 1.2rem 0 0; }
  .found-image img {
    display: block; width: 100%;
    max-height: 40vw; object-fit: contain;
    background: var(--surface); border-radius: var(--radius);
  }
  .found-image .tick {
    display: flex; align-items: center; gap: .5rem;
    min-height: var(--tap);
    color: var(--muted); font-size: .9rem;
  }
  .found-image .tick input { width: auto; margin: 0; }
  /* A whole section one tap down (#341): the summary stands in for its h2. */
  .fold { margin: 1.75rem 0 .5rem; }
  .fold > summary {
    min-height: var(--tap); cursor: pointer;
    font-size: 1.15rem; font-weight: 600;
  }
  .edit-draft > summary {
    display: inline-flex; align-items: center;
    min-height: var(--tap); cursor: pointer;
    color: var(--muted); font-size: .9rem;
  }
  .needs-answer ul.plain { margin-top: .35rem; font-weight: 400; }
  /* The doubts box is a "look at this", not a "well done" — so it borrows the
     warning colour rather than the accent every other panel uses. */
  .needs-answer.is-doubt { border-color: var(--warn); }
  .needs-answer.is-doubt strong { color: var(--warn); }
  .needs-answer {
    display: flex; align-items: flex-start; gap: .5rem;
    padding: .7rem .8rem; margin: 0 0 1rem;
    font-size: .9rem; font-weight: 600;
    background: var(--surface); border: 1px solid var(--accent);
    border-left-width: 4px; border-radius: var(--radius);
  }
  .line-more { margin-top: .5rem; }
  .line-more > summary {
    display: inline-flex; align-items: center;
    min-height: var(--tap-compact); cursor: pointer;
    color: var(--muted); font-size: .8rem;
  }
  .more-fields {
    display: grid; grid-template-columns: 1fr 1fr; gap: .5rem;
    margin: .5rem 0;
  }
  .more-field label {
    display: block; margin-bottom: .15rem;
    color: var(--muted); font-size: .75rem;
  }
  .more-field input { min-height: var(--tap-compact); }
  .add-lines { margin: .5rem 0 1rem; }
  .add-lines > summary {
    display: inline-flex; align-items: center;
    min-height: var(--tap); cursor: pointer;
    color: var(--accent); font-size: .9rem; font-weight: 600;
  }
  .amounts .qty { flex: 0 0 6rem; }

  /* The editor's ingredient row (issues #128, #315): one ingredient per line,
     read only, with everything editable behind Muokkaa. Three controls per row
     made a ten-ingredient recipe several screens long; a sentence and a button
     make it a list somebody can actually read. */
  .line.is-compact { padding: .15rem 0; border-bottom: 1px solid var(--edge); }
  .line-summary {
    display: flex; flex-wrap: wrap; align-items: baseline; gap: .5rem;
    min-height: var(--tap-compact);
  }
  .line-amount { color: var(--muted); font-variant-numeric: tabular-nums; }
  /* Says nothing when there is nothing to say; the island writes into it. */
  .line-flag:empty { display: none; }
  .line-name { flex: 1 1 auto; min-width: 0; font-weight: 600; }
  /* A row on its way out still reads, but says so. */
  .line.is-removed .line-name, .line.is-removed .line-amount {
    text-decoration: line-through; color: var(--muted);
  }
  .line-edit, .edit-trigger {
    display: inline-flex; align-items: center; justify-content: center;
    flex: 0 0 auto; min-height: var(--tap-compact); padding: .2rem .7rem;
    color: var(--accent); background: var(--surface);
    border: 1px solid var(--edge); border-radius: var(--radius);
    font-size: .85rem; font-weight: 600; cursor: pointer;
    /* Reads the same whether it is a label or the link a fragment-opened block
       needs it to be, and the border is already the shape it has. */
    text-decoration: none;
  }

  /* The modal. Off screen rather than display:none so the checkbox that drives
     it stays reachable by keyboard; it carries no name, so it never submits.

     Every rule here is shared with .edit-*, the same modal generalised to a
     whole block of a screen (#317) — one set of declarations, so a row's modal
     and a block's cannot drift apart. Three things open one now: the editor's
     ingredient row, a block of a screen, and — since #321 — a shopping-list
     row. They differ only in what opens them. */
  .line-open, .edit-open, .row-open {
    position: absolute; width: 1px; height: 1px; min-height: 0;
    margin: 0; opacity: 0; pointer-events: none;
  }
  .line-open:focus-visible ~ .line-summary .line-edit,
  .edit-open:focus-visible ~ .edit-summary .edit-trigger,
  .row-open:focus-visible ~ .shopping-summary {
    outline: 2px solid var(--accent); outline-offset: 2px;
  }
  /* A summary that is its own tap target has no button to paint the focus on,
     so the focus goes round the label that *is* the target — the editor's
     picture. Without this the checkbox is a tab stop nothing visible answers
     for, and a sighted keyboard user lands on an invisible control (#317
     review). */
  .edit-open:focus-visible ~ .edit-summary.is-self-tapped > label {
    outline: 2px solid var(--accent); outline-offset: 3px;
    border-radius: var(--radius);
  }
  /* A link opener draws its own focus, and says so in the same colours. */
  .edit-trigger:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .line-modal, .edit-modal { display: none; }
  /* Two ways in, one set of declarations: the checkbox a row or a block sits
     beside, and — for a block whose opener is too far away in the document to
     be a sibling of anything — the address bar's own fragment (#317 review). */
  .line-open:checked ~ .line-modal,
  .row-open:checked ~ .line-modal,
  .edit-open:checked ~ .edit-modal,
  .edit-modal:target {
    display: flex; position: fixed; inset: 0; z-index: 30;
    align-items: center; justify-content: center; padding: 1rem;
  }
  .line-modal-back, .edit-modal-back {
    position: absolute; inset: 0; background: rgba(0,0,0,.45);
  }
  .line-modal-card, .edit-modal-card {
    position: relative; width: 100%; max-width: 26rem;
    max-height: 85vh; overflow-y: auto; padding: 1rem;
    background: var(--bg); border-radius: var(--radius);
    box-shadow: 0 .5rem 2rem rgba(0,0,0,.35);
  }
  .line-modal-title, .edit-modal-title {
    margin: 0 0 .75rem; font-size: 1.05rem; font-weight: 700;
  }
  .line-modal-hint { margin: .25rem 0 .75rem; color: var(--muted); font-size: .8rem; }
  .line-modal-actions, .edit-modal-actions {
    display: flex; align-items: center; justify-content: space-between;
    gap: .75rem; margin-top: 1rem;
  }
  .line-done, .edit-done {
    display: inline-flex; align-items: center; justify-content: center;
    min-height: var(--tap); padding: .3rem 1.2rem;
    color: var(--bg); background: var(--accent);
    border-radius: var(--radius); font-weight: 600; cursor: pointer;
    text-decoration: none;
  }
  .edit-done:focus-visible { outline: 2px solid var(--bg); outline-offset: -4px; }

  /* A block's modal has only the one button, and space-between would leave it
     stranded on the left as if something were missing beside it. */
  .edit-modal-actions { justify-content: flex-end; }

  /* A block shown as one read-only line with Muokkaa beside it (#317). The
     summary is a row that wraps, so a long list of categories or a long step
     pushes the button onto its own line rather than off the screen. */
  .edit-block { margin: 0 0 1.25rem; }
  .edit-summary {
    display: flex; flex-wrap: wrap; align-items: baseline; gap: .5rem;
    min-height: var(--tap-compact);
  }
  .edit-summary > .block-label {
    flex: 1 1 100%; margin: 0;
    color: var(--muted); font-size: .75rem; font-weight: 600;
  }
  .edit-summary > .block-value { flex: 1 1 auto; min-width: 0; margin: 0; }
  .edit-summary .empty { font-size: inherit; }
  /* The modal's card holds a whole form, so its own fields stack the way a
     stacked form's do rather than inheriting the summary row's baseline. */
  .edit-modal-card form.stacked { margin: 0; }
  .edit-modal-card .save-bar-slot { margin-bottom: 0; }
  /* The method, read rather than edited (#317). Numbered, because a step's
     number is how a cook refers to it, and clamped so a ten-step recipe is
     still a block somebody can see past. */
  .step-summary {
    margin: 0; padding-left: 1.2rem;
    color: var(--muted); font-size: .85rem;
  }
  .step-summary li { margin: 0 0 .15rem; }
  /* Exactly one of the two is on the screen. An empty list left in place is
     still a flex item wide enough to shove "Ei vaiheita" into the middle of
     the row, which reads as a layout fault rather than as an empty recipe. */
  .step-summary:empty { display: none; }
  .step-summary:not(:empty) ~ .step-summary-empty { display: none; }
  .chosen-categories { font-weight: 600; }
  .add-line { margin: .75rem 0 1rem; }
  .add-line button {
    min-height: var(--tap); width: 100%;
    color: var(--accent); background: var(--surface);
    border: 1px dashed var(--accent); font-weight: 600;
  }

  /* Off screen, not display:none — a submit button the browser has thrown away
     cannot be the one that answers Enter, which is this button's whole job.

     .off-screen is the same trick for words a screen has no room to print but
     a screen reader still needs: the editor's picture is its own tap target
     (#317), so the only thing naming what tapping it does is the text inside
     it. display:none would take the name away with the pixels. */
  .default-submit, .off-screen {
    position: absolute; width: 1px; height: 1px; min-height: 0;
    padding: 0; margin: -1px; border: 0; overflow: hidden; clip: rect(0 0 0 0);
  }

  /* The one save bar (issue #184, generalised by #217). It sits at the bottom
     of the screen, clear of the fixed tab strip, so the save is one tap away
     wherever you are in a long form.

     Three screens use it — the recipe editor, the import review and the
     sharing form — and they use it the same way round: what the save will do
     on the line above, the one button under it.

     Sticky was how the bar stayed there, and on an iPhone that came apart
     (#298): scroll a long form down and back up, and Safari leaves the bar
     stranded partway up the screen, because it does not recompute a
     bottom-sticky offset while the address bar is collapsing and expanding.
     The tab strip on the very same screen is position:fixed and has never
     moved, so a bar that is the screen's one save is fixed too.

     "That is the screen's one save" is the whole of the distinction, and the
     server makes it rather than a script, because it is a fact about the
     screen and not about the scroll. The editor and the import review are one
     form from top to bottom, so their bar is fixed. The sharing form is a
     section of the recipe screen, where a fixed bar would sit over Muokkaa
     reseptiä all the way up the page — so it stays sticky, which keeps it
     inside the form it belongs to.

     The slot is what keeps a fixed bar honest: it takes the bar out of the
     flow, so the slot stands in its place and the end of the form stays
     reachable instead of sitting under the bar. */
  .save-bar-slot { margin-top: 1rem; }
  .save-bar-slot.is-pinned { min-height: var(--save-bar-height); }
  .save-bar {
    position: sticky; z-index: 1;
    bottom: calc(var(--tabs-height) + env(safe-area-inset-bottom));
    display: flex; flex-wrap: wrap; gap: .5rem;
    padding: .6rem 0;
    background: var(--bg); border-top: 1px solid var(--edge);
  }
  /* Full-bleed while pinned, so the side padding it borrows from main has to
     come back as its own. */
  .save-bar-slot.is-pinned > .save-bar {
    position: fixed; left: 0; right: 0;
    margin: 0 auto; max-width: 40rem; padding: .6rem 1rem;
  }
  .save-bar button { flex: 1; }
  /* The bar's one status line. Its height is reserved and the reserved height
     and the filled height are the same number, so a form going from untouched
     to unsaved to saving never moves the button under the member's thumb —
     the same rule the shopping list's busy line follows (#200). */
  .save-state {
    flex-basis: 100%; min-height: 1.4rem; line-height: 1.4rem;
    margin: 0; color: var(--muted); font-size: .85rem;
  }
  .save-bar.is-dirty .save-state { color: var(--warn); font-weight: 600; }

  /* The dish's parts on its editor, and the way into each one (#231). A part
     is a recipe of its own, so this is a list of destinations rather than more
     of the form: name and what it holds on the left, the way in on the right,
     and on a narrow screen the button drops under the name rather than
     squeezing it. */
  .recipe-parts { margin: 1.5rem 0; }
  .recipe-parts > .meta { margin: .2rem 0 .7rem; }
  .recipe-parts ul { list-style: none; padding: 0; margin: 0; }
  .recipe-parts li {
    display: flex; flex-wrap: wrap; gap: .5rem;
    align-items: center; justify-content: space-between;
    padding: .6rem .7rem; margin-bottom: .5rem;
    background: var(--surface); border: 1px solid var(--edge);
    border-radius: var(--radius);
  }
  .part-of-dish { display: flex; flex-direction: column; gap: .15rem; min-width: 8rem; }
  .part-of-dish .meta { margin: 0; }
  .recipe-parts li .button { flex: 0 0 auto; }

  /* Which dish a part's editor belongs to. Above everything, because on a part
     opened from a dish with three of them this is what says which one. */
  .part-parent { margin: -.5rem 0 1rem; font-size: .9rem; }
  .part-parent a { color: var(--muted); text-decoration: none; }

  .line-conflicts {
    padding: .7rem .8rem; margin: 0 0 1rem;
    background: var(--surface); border: 1px solid var(--accent);
    border-left-width: 4px; border-radius: var(--radius);
  }
  .line-conflicts h3 { margin: 0 0 .4rem; font-size: 1rem; }
  .line-conflicts p { margin: .4rem 0; font-size: .9rem; }
  /* Each entry says "Vaihe 3" itself, so a list marker would number the
     numbers. */
  .mention-steps { margin: .3rem 0 .6rem; padding-left: 0; list-style: none; }
  .mention-steps .step-number {
    display: block; color: var(--muted); font-size: .75rem;
  }
  .mention-steps .step-text { display: block; font-size: .9rem; }
  .force-remove { display: flex; flex-wrap: wrap; gap: .5rem;
    align-items: center; }
  .force-remove .empty { flex: 1 1 12rem; font-size: .75rem; }
  .badge.is-decision {
    color: var(--accent-fg); background: var(--accent); border-color: var(--accent);
    font-weight: 600;
  }
  /* A height in CSS rather than an aspect-ratio: the same band is there whether
     the recipe has a picture or not, so nothing shifts as you scroll, and old
     Safari — which has no aspect-ratio — gets the same layout as everything
     else. */
  .recipe-image {
    height: 11rem; margin: 0 0 1rem; overflow: hidden;
    border-radius: var(--radius); background: var(--surface);
  }
  .recipe-image img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .recipe-image.is-empty { border: 1px dashed var(--edge); }
  /* The main picture on a screen that is about one dish. The generator makes
     square pictures with the food deliberately inside the frame, so cropping
     one into an 11rem strip throws most of it away (issue #116). This band is
     4:3 of the phone's own width — taller than the strip, still not the whole
     screen — and the picture is contained inside it rather than cropped to
     fill it. A vw height with a max-height rather than an aspect-ratio, so
     there is one rule and no fallback branch for old Safari. The cap stops a
     portrait
     upload making the page absurdly tall. Any letterboxing shows the surface
     colour the band already has, so it reads as a frame. */
  .recipe-image.is-hero { height: 75vw; max-height: 22rem; }
  .recipe-image.is-hero img { object-fit: contain; object-position: center; }
  /* A recipe with no picture keeps the short band: an empty dashed box has
     nothing to show, so there is no reason to give it more of the screen. */
  .recipe-image.is-hero.is-empty { height: 11rem; }
  /* The same picture at row size. It never flexes, so a long title cannot
     squeeze it, and it crops rather than squashing: a recipe photograph is not
     a shape we get to choose. */
  .recipe-image.is-thumb {
    flex: none; width: 3rem; height: 3rem; margin: 0; align-self: center;
  }
  .recipe-image-editor { margin: 0 0 1.25rem; }
  /* The editor's picture is a tap target, not the screen's hero (#317): small
     enough that the recipe's name is the next thing on the screen, big enough
     to tell two dishes apart. Tapping it is what opens the picture's controls,
     so the whole thing is inside the label. */
  .recipe-image-editor .edit-summary { align-items: center; }
  .recipe-image-editor .picture-tap {
    display: inline-flex; align-items: center; gap: .6rem;
    margin: 0; font-weight: 400; cursor: pointer;
  }
  .recipe-image-editor .picture-tap .recipe-image.is-hero {
    width: 7rem; height: 7rem; margin: 0; flex: none;
  }
  .recipe-image-editor .picture-tap .recipe-image.is-hero.is-empty { height: 7rem; }
  /* ------------------------------------------------------ the shopping list */

  /* Which meals are in the list, folded away: the list itself is what somebody
     opened the screen to read. */
  .shopping-picker { margin: 0 0 1.25rem; padding: 0 .8rem;
    background: var(--surface); border: 1px solid var(--edge);
    border-radius: var(--radius); }
  .shopping-picker > summary {
    display: flex; align-items: center; gap: .5rem;
    min-height: var(--tap); cursor: pointer; font-weight: 600;
  }
  .shopping-picker > summary .meta { margin-left: auto; font-weight: 400; }
  .shopping-picker form.stacked { margin: 0; padding-bottom: .8rem; }
  .shopping-picker button { width: 100%; }
  /* form.stacked's global "label { display: block }" would stack the tick box
     above its own meal, so this has to be scoped to the row, exactly as the
     admin image list found out. */
  .shopping-meals li label {
    display: flex; align-items: center; gap: .7rem;
    min-height: var(--tap); padding: .35rem 0; margin: 0;
    font-weight: 400; cursor: pointer;
    border-top: 1px solid var(--edge);
  }
  .shopping-meals li input { flex: none; min-height: 0;
    width: 1.15rem; height: 1.15rem; accent-color: var(--accent); }
  .shopping-meal { display: flex; flex-direction: column; min-width: 0;
    overflow-wrap: break-word; }
  .shopping-meal-title { font-weight: 600; }

  .shopping-list > li { border-bottom: 1px solid var(--edge); }
  /* The tick sits beside the whole row rather than inside it (#318): it has to
     be one tap without opening the row, and the row's own summary already owns
     every tap inside itself. It is the row's last thing, at the thumb's edge
     of the screen (#358). */
  .shopping-row { display: flex; align-items: flex-start; gap: .2rem; }
  .shopping-row > .shopping-item { flex: 1 1 auto; min-width: 0; }
  /* The row line: a label for the checkbox that opens the row's modal (#321),
     drawn exactly as the summary it replaced was. */
  .shopping-summary {
    display: flex; align-items: baseline; gap: .75rem;
    min-height: var(--tap); padding: .35rem 0; cursor: pointer;
  }
  /* Nothing else says these rows open, the same problem the ingredient list
     solved with a chevron. It no longer turns, because nothing unfolds here
     any more — what it opens covers the list rather than growing inside it. */
  .shopping-summary::after {
    content: "›"; color: var(--muted); font-size: 1.1rem; line-height: 1;
  }
  /* The chosen product's picture, on the row itself (#159). It is smaller than
     the row's own minimum height, and the slot collapses when there is no
     picture, so no row grows and no row is left holding an empty box. */
  .shopping-thumb { flex: none; align-self: center; line-height: 0;
    position: relative; }
  .shopping-thumb:empty { display: none; }
  /* The shop no longer knows this row's product (#333): a small mark on the
     picture's corner, or standing in for it when there is no picture. */
  .shopping-thumb-outdated {
    display: inline-block; width: 1rem; height: 1rem; line-height: 1rem;
    text-align: center; font-size: .75rem; font-weight: 700;
    color: var(--accent-fg); background: var(--warn); border-radius: 50%;
  }
  .shopping-thumb img + .shopping-thumb-outdated {
    position: absolute; right: -.35rem; top: -.35rem;
  }
  .meta.s-product-outdated { color: var(--warn); }
  .shopping-thumb img {
    width: 1.6rem; height: 1.6rem; background: #fff;
    border: 1px solid var(--edge); border-radius: .25rem;
  }
  /* The name and the total are one wrapping line of their own, inside the row
     rather than the row itself (#213). Two things fall out of that. The pair
     can take a second line when the total is too long to share the first —
     "1 + 1 kpl + määrä reseptin mukaan" is a real total, and squeezed beside it
     the name was drawn about three characters wide and ten lines tall. And the
     picture and the chevron stay where they are while that happens, because
     they are the row's items and not this line's. */
  .shopping-line {
    display: flex; flex: 1 1 auto; flex-wrap: wrap; align-items: baseline;
    gap: .1rem .75rem; min-width: 0;
  }
  /* Sized from what it holds rather than from nothing: the name and the total
     either share the line or the total takes the next one, and neither shrinks
     the other to a column of single letters. */
  .shopping-name { flex: 1 1 auto; min-width: 0; overflow-wrap: break-word; }
  .shopping-total { flex: 0 1 auto; min-width: 0; margin-left: auto;
    font-weight: 600; font-variant-numeric: tabular-nums;
    text-align: right; }
  /* An amount the recipe never gave a number to is not a quantity, so it does
     not get a quantity's weight. */
  .shopping-total.is-unstated { font-weight: 400; color: var(--muted);
    font-size: .85rem; }
  .shopping-from { margin: 0 0 .6rem; padding-left: .7rem;
    border-left: 3px solid var(--edge); }
  .shopping-from li { display: flex; flex-wrap: wrap; align-items: baseline;
    gap: .5rem; padding: .3rem 0; font-size: .9rem; }
  .shopping-from-what { flex: 1; min-width: 0; overflow-wrap: break-word; }
  .shopping-from-amount { font-variant-numeric: tabular-nums; }
  .shopping-from .source { flex-basis: 100%; margin: 0; }

  .s-shopping-send {
    margin: 0 0 1rem; padding: .8rem;
    background: var(--surface); border: 1px solid var(--accent);
    border-radius: var(--radius);
  }
  .s-shopping-send h2 { margin: 0; }
  .s-shopping-send p { margin: .25rem 0 .7rem; color: var(--muted); }
  .s-shopping-send button { width: 100%; }
  /* Clearing this app's own rows off the S-list (#358): under the send, and
     quieter than it. */
  .s-remove-ours { margin-top: .6rem; }
  .shopping-sent {
    padding: .7rem .8rem; margin: 0 0 1rem;
    background: var(--surface); border: 1px solid var(--accent);
    border-radius: var(--radius);
  }
  .s-shopping-product {
    display: flex; flex-wrap: wrap; align-items: center; gap: .7rem;
    margin: .6rem 0; padding: .65rem;
    background: var(--surface); border-radius: var(--radius);
  }
  /* One row may buy more than one packet since #161, so the summary stacks
     what it is buying and the button column stays where it was. */
  .s-shopping-product-summary {
    display: flex; flex: 1 1 13rem; flex-direction: column; gap: .4rem;
    min-width: 0;
  }
  .s-shopping-product-one {
    display: flex; align-items: center; gap: .7rem; min-width: 0;
  }
  .s-product-scope, .s-package-total { font-size: .85rem; }
  /* Cropped to the box, not fitted inside it (#204). A product photograph is
     shot however the package stands, so a carton comes off S's CDN at
     256 × 705; contain drew that as a narrow sliver in the middle of a square
     of white, which is a lot of room to spend on saying nothing. Cover fills
     the square with the package instead, and the name beside it is still what
     carries the size.

     Cropped from the top, not the middle: a package prints its brand and its
     product name across the top, and the middle of a milk carton is the side
     of a milk carton. */
  .shopping-thumb img, .s-shopping-product-one img, .s-product-results img {
    object-fit: cover; object-position: center top;
  }
  .s-shopping-product-one img, .s-product-results img {
    flex: none; background: #fff;
    border: 1px solid var(--edge); border-radius: .35rem;
  }
  /* The sizes have to be said here, not left to the width and height
     attributes: the shell's own img rule sets height to auto, which outranks the height
     attribute, so a tall carton photograph was drawing itself several hundred
     pixels high, and object-fit had no box to fit it inside. That
     is what made a chosen product tower over the row it replaced (#200), and
     it is why .shopping-thumb img — the one that always said its size in CSS
     — was the only picture on this screen behaving. */
  .s-shopping-product-one img { width: 2.5rem; height: 2.5rem; }
  .s-product-results img { width: 5rem; height: 5rem; }
  .s-shopping-product-copy, .s-product-result-copy {
    display: flex; flex: 1 1 12rem; flex-direction: column; min-width: 0;
    overflow-wrap: break-word;
  }
  /* Held to one line each, so "Teksti" and a chosen product are the same two
     lines tall and the swap does not move the rows underneath (#200). The
     picker's own results are free to wrap — they are inside a fixed sheet. */
  .s-shopping-product-copy > * {
    overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
  }
  /* The product takes the whole width and its buttons drop below it. Squeezed
     beside them the name ellipsised away the very thing somebody is shopping
     for — "Kotimaista rasvaton ma…" is not a carton you can find (#200). */
  .s-shopping-product-body {
    display: flex; flex: 1 1 100%; min-width: 0; min-height: 2.6rem;
  }
  /* Nothing to add a second package size to yet. The button keeps its place
     rather than appearing the moment a product is chosen, so the rows below it
     never move (#200) — which only works if it also reads as unavailable. */
  .s-shopping-product button[disabled] {
    color: var(--muted); cursor: default;
    background: transparent; border-style: dashed;
  }

  /* The package sizes an ingredient knows beyond the one it is buying. Only
     drawn where there is more than one, so an ordinary row shows none of it. */
  .s-product-sizes {
    flex-basis: 100%; display: grid; gap: .3rem;
    margin: .2rem 0 0; padding-top: .5rem;
    border-top: 1px solid var(--edge);
  }
  .s-product-sizes > li {
    display: flex; align-items: center; gap: .5rem; font-size: .85rem;
  }
  .s-product-size-name { flex: 1 1 8rem; min-width: 0; overflow-wrap: break-word; }
  .s-product-sizes form { margin-left: auto; }
  .s-product-sizes button { min-height: var(--tap-compact); }

  /* How far a choice reaches — asked once above the results, not per product. */
  .s-product-scope-choice {
    display: block; margin: 0 0 .7rem; font-size: .85rem; color: var(--muted);
  }
  .s-product-scope-choice select { width: 100%; }
  .s-product-size-entry {
    display: flex; flex-wrap: wrap; align-items: flex-end; gap: .4rem;
    font-size: .8rem; color: var(--muted);
  }
  .s-product-size-entry input { width: 4.5rem; }

  /* The one loading indicator, shared by everything on this screen that waits
     on the network (#159): a saving row, the send button, and the read of the
     S-ostoslista's current contents. */
  .spinner {
    display: inline-block; flex: none; width: .85rem; height: .85rem;
    margin-right: .4rem; vertical-align: -.1rem;
    border: 2px solid var(--edge); border-top-color: var(--accent);
    border-radius: 50%; animation: spin .7s linear infinite;
  }
  @keyframes spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .spinner { animation: none; } }

  /* The row's one busy line. The server draws it on every mapped-capable row
     and the island only fills and empties it, so a save starting or finishing
     never changes a row's height (#200) — hence the reserved min-height. */
  /* The reserved height and the filled height have to be the same number, or
     the slot defeats itself: at the shell's 1.55 line-height a .85rem line is
     taller than a bare min-height, so starting a save would still grow the
     row. Both are pinned to the same value instead. */
  .s-status { flex-basis: 100%; min-height: 1.5rem; line-height: 1.5rem;
    margin: 0; color: var(--muted); font-size: .85rem; }

  /* A refusal is a fixed strip above the tab bar, not a paragraph pushed into
     the list. It is the one place on this screen that says a save failed, and
     it says it without moving what the member was reading (#200). */
  .s-toast {
    position: fixed; left: .6rem; right: .6rem; z-index: 41;
    bottom: calc(var(--tabs-height) + env(safe-area-inset-bottom) + .6rem);
    display: flex; flex-wrap: wrap; align-items: center; gap: .5rem;
    padding: .6rem .7rem;
    color: var(--warn); font-size: .85rem;
    background: var(--bg); border: 1px solid var(--warn);
    border-radius: var(--radius);
    box-shadow: 0 .4rem 1.2rem var(--shadow);
  }
  .s-toast-text { flex: 1 1 12rem; min-width: 0; overflow-wrap: break-word; }
  .s-toast button { min-height: var(--tap-compact); }

  /* The product picker: one per screen, fixed to the bottom of the viewport.
     Being outside the list's flow is the whole point — opening and closing it
     moves no row, which is what walking a long list needs (#200). */
  /* Above the row's own modal (z-index 30), because since #321 that is what it
     opens out of: a picker drawn under the row that asked for it is a picker
     nobody can see. */
  .s-sheet { position: fixed; top: 0; right: 0; bottom: 0; left: 0; z-index: 40; }
  .s-sheet-backdrop {
    position: absolute; top: 0; right: 0; bottom: 0; left: 0;
    background: rgba(0,0,0,.45);
  }
  .s-sheet-panel {
    position: absolute; left: 0; right: 0; bottom: 0;
    max-height: 85vh; overflow-y: auto; overscroll-behavior: contain;
    padding: .8rem .8rem calc(.8rem + env(safe-area-inset-bottom));
    background: var(--bg);
    border-top: 1px solid var(--edge);
    border-radius: var(--radius) var(--radius) 0 0;
    box-shadow: 0 -.4rem 1.4rem var(--shadow-strong);
  }
  /* On a wider screen it is a centred dialog rather than a full-width sheet;
     the flow is the same one, and nothing about it is phone-only. */
  @media (min-width: 48rem) {
    .s-sheet-panel {
      left: 50%; right: auto; bottom: 5vh; width: 92vw; max-width: 34rem;
      transform: translateX(-50%);
      max-height: 80vh; border: 1px solid var(--edge);
      border-radius: var(--radius);
    }
  }
  /* The heading is the only thing that says which of twenty ingredients this
     search is for, so it stays put while the results scroll under it. */
  .s-sheet-head {
    position: sticky; top: 0; z-index: 1;
    display: flex; align-items: flex-start; gap: .6rem;
    margin: -.8rem -.8rem .6rem; padding: .8rem;
    background: var(--bg); border-bottom: 1px solid var(--edge);
  }
  .s-sheet-titles { flex: 1; min-width: 0; }
  .s-sheet-name { margin: 0; font-size: 1.05rem; overflow-wrap: break-word; }
  .s-sheet-close { flex: 0 0 auto; min-height: var(--tap-compact); }
  .s-sheet-scope[hidden] { display: none; }

  .s-product-search { display: flex; align-items: flex-end; gap: .5rem;
    margin-bottom: .6rem; }
  .s-product-search label { flex: 1; min-width: 0; margin: 0;
    font-size: .85rem; color: var(--muted); }
  .s-product-search input { width: 100%; }
  .s-product-search button { flex: 0 0 auto; }
  .s-product-panel-state { margin: 0 0 .6rem; color: var(--muted);
    font-size: .9rem; }

  .s-current { margin: 1.4rem 0 .8rem; border-top: 1px solid var(--edge);
    padding-top: .6rem; }
  .s-current h3 { margin: 0 0 .3rem; font-size: .95rem; }
  .s-current-state { display: flex; align-items: center; gap: .5rem;
    margin: 0; color: var(--muted); font-size: .85rem; }
  .s-current-state button { min-height: var(--tap-compact); }
  .s-current-items li {
    display: flex; align-items: baseline; gap: .6rem;
    padding: .3rem 0; font-size: .9rem;
    border-top: 1px solid var(--edge);
  }
  .s-current-name { flex: 1; min-width: 0; overflow-wrap: break-word; }
  /* Square and no taller than the row's own text, so the delete costs the
     panel no height on a phone. */
  .s-current-remove { flex: 0 0 auto; align-self: center;
    width: var(--tap-compact); min-height: var(--tap-compact); padding: 0;
    background: transparent; color: var(--muted); font-size: 1rem;
    line-height: 1; }
  .product-search-form { margin-bottom: 1rem; }
  .s-product-results { display: grid; gap: .7rem; }
  .s-product-results > li {
    display: flex; flex-wrap: wrap; align-items: center; gap: .75rem;
    padding: .75rem; background: var(--surface);
    border: 1px solid var(--edge); border-radius: var(--radius);
  }
  .s-product-results form { flex: 0 0 auto; margin-left: auto; }
  .s-product-results > li > button { flex: 0 0 auto; margin-left: auto; }

  /* The product sheet, redesigned around what a row tap is for (#358): the
     ingredient and its amount (which opens where it comes from), a dish's own
     product when there is one, search as you type, a compact list where a tap
     on a row chooses it, and the cupboard at the foot. It opens at full height
     and holds still while results arrive. */
  .s-sheet-panel { padding-bottom: 0; }
  @media (max-width: 47.99rem) { .s-sheet-panel { height: 88vh; max-height: 88vh; } }
  .s-sheet-head { align-items: center; padding: .7rem .8rem; }
  .s-sheet-name { display: flex; align-items: baseline; gap: .6rem; font-size: 1.3rem; font-weight: 500; }
  .s-sheet-amount { font-size: .9rem; font-weight: 400; color: var(--muted); padding: .1rem .55rem;
    border: 1px solid var(--edge); border-radius: 2rem; }
  .s-sheet-amount.is-open-able { cursor: pointer; }
  .s-sheet-amount-caret { font-size: .75rem; }
  .s-sheet-close { width: var(--tap); min-height: var(--tap); padding: 0; border-radius: 50%;
    font-size: 1.1rem; }
  .s-sheet-breakdown { margin: .8rem 0 0; padding: .5rem .7rem; font-size: .9rem;
    background: var(--surface); border-radius: var(--radius); }
  .s-sheet-breakdown .shopping-from { margin: 0; }
  .s-sheet-current { margin: 0; padding-top: .8rem; }
  .s-sheet-current .meta { margin: 0 0 .5rem; }
  .s-sheet-pinned { display: flex; align-items: center; gap: .6rem; margin: 0 0 .6rem;
    padding: .5rem .7rem; font-size: .9rem; background: var(--surface);
    border: 1px solid var(--accent); border-radius: var(--radius); }
  .s-sheet-pinned > span { flex: 1; min-width: 0; }
  .s-sheet-pinned form { margin: 0; flex: none; }
  .s-sheet-pinned button { min-height: 2.2rem; font-size: .85rem; border-radius: 2rem; }

  .s-sheet .s-product-search { margin-bottom: .5rem; }
  .s-sheet .s-product-search input { border-radius: 2rem; padding-left: 1rem; }
  .s-sheet .s-product-search button { display: none; }
  .s-scope-pills { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; margin: 0 0 .6rem; }
  .s-scope-pills .meta { flex-basis: 100%; font-size: .8rem; }
  .s-scope-pills button { flex: 1 1 auto; min-height: 2.4rem; font-size: .85rem; border-radius: 2rem; }
  .s-scope-pills button.is-on { background: var(--accent); color: var(--accent-fg); border-color: var(--accent); }
  .s-sheet-scope:has(.s-scope-pills) > label { display: none; }

  .s-sheet .s-product-results { gap: 0; }
  .s-sheet .s-product-results > li { position: relative; flex-wrap: nowrap; min-height: 4.2rem;
    padding: .55rem .2rem; background: none; border: 0; border-bottom: 1px solid var(--edge);
    border-radius: 0; }
  .s-sheet .s-product-results img { width: 3rem; height: 3rem; }
  .s-sheet .s-product-result-copy { flex-direction: row; align-items: center; gap: .6rem; }
  .s-sheet .s-product-result-copy strong { flex: 1; font-weight: 400; }
  .s-product-tag { font-weight: 600; white-space: nowrap; text-align: right; }
  .s-product-tag small { display: block; font-weight: 400; color: var(--muted); font-size: .8rem; }
  /* The row's button lies over the whole row, so a tap anywhere chooses. */
  .s-sheet .s-product-results > li > .s-product-choose {
    position: absolute; top: 0; right: 0; bottom: 0; left: 0; margin: 0;
    width: 100%; min-height: 0; opacity: 0; cursor: pointer; }
  .s-sheet .s-product-results > li > .s-product-choose:focus-visible { opacity: .15; }
  .s-sheet .s-product-results > li.is-current { background: var(--surface); }
  .s-sheet .s-product-results > li.is-current .s-product-result-copy strong::after {
    content: " ✓"; color: var(--accent); }
  .s-product-panel-results.is-loading { opacity: .45; transition: opacity .15s; }
  .s-product-results > li.is-placeholder { cursor: default; }
  .s-placeholder-picture { width: 3rem; height: 3rem; border-radius: .35rem; background: var(--surface); flex: none; }
  .s-placeholder-line { flex: 1; height: 1rem; border-radius: .5rem; background: var(--surface); }

  .s-sheet-foot { margin: 1.2rem 0 0; padding: .8rem 0 calc(1rem + env(safe-area-inset-bottom));
    border-top: 1px solid var(--edge); display: grid; gap: .6rem; }
  .s-sheet-foot-line { display: flex; align-items: center; gap: .7rem; }
  .s-sheet-foot-line + .s-sheet-foot-line { margin-top: .5rem; }
  .s-sheet-foot-line .pantry-action { margin: 0; flex: none; }
  /* A dish's name is as long as it is, so its button has a line to itself. */
  .s-sheet-foot-line.is-omit { flex-wrap: wrap; gap: .2rem .7rem; }
  .s-sheet-foot-line .omit-action { margin: 0; flex: 0 0 100%; }
  .s-sheet-foot-line .omit-action button { white-space: normal; text-align: left; }
  .s-sheet-foot-line button { min-height: 2.2rem; font-size: .85rem; padding: .2rem .8rem;
    border-radius: 2rem; white-space: nowrap; }
  .s-sheet-foot-line .meta { font-size: .8rem; }

  /* A cupboard row's one action, on the row itself; and a row that opens
     nothing does not draw the chevron that says it does (#358). */
  .row-unpantry { flex: none; align-self: center; margin: 0; }
  .row-unpantry button { min-height: 2.2rem; padding: .1rem .8rem; font-size: .85rem; border-radius: 2rem; }
  .shopping-item.is-static .shopping-summary { cursor: default; }
  .shopping-item.is-static .shopping-summary::after { content: none; }

  /* The warning before a send with text rows (#358): a small card. */
  .s-warn .s-sheet-panel { height: auto; max-height: 80vh; padding: 1.1rem 1rem calc(1rem + env(safe-area-inset-bottom)); }
  .s-warn-title { margin: 0 0 .3rem; font-size: 1.15rem; font-weight: 500; }
  .s-warn-list { margin: .6rem 0 1rem; padding-left: 1.2rem; max-height: 30vh; overflow-y: auto; }
  .s-warn-list li { padding: .15rem 0; }
  .s-warn-actions { display: grid; gap: .5rem; }
  .s-warn-actions button { width: 100%; min-height: var(--tap); border-radius: 2rem; }

  .refused {
    padding: .7rem .8rem; margin: 0 0 1rem;
    color: var(--warn); font-size: .9rem;
    background: var(--surface); border: 1px solid var(--warn);
    border-radius: var(--radius);
  }

  @media (min-width: 48rem) {
    .tabs { justify-content: center; }
    .tabs a { flex: 0 1 9rem; }
  }
`;

/**
 * The multiplier control, wherever a household picks one (#165).
 *
 * Four one-tap choices and a box for anything else, because 0,5× to 2× is what
 * a kitchen reaches for and the domain still accepts any positive number. Each
 * chip is its own submit button rather than a radio, so choosing one is a
 * single tap on a phone and the screen needs no script to work — the standing
 * rule for anything on the planning path (see docs/codebase/screens.md).
 *
 * The chips post `preset` and the box posts `multiplier`, which is what keeps
 * them apart: a browser sends a submit button's value only for the button that
 * was pressed, so a handler reading `preset` first knows a chip was tapped and
 * otherwise reads whatever was typed.
 *
 * `current` marks the chip that is already in force. `typed` is what to put in
 * the box, which on a refusal is what the member wrote rather than what is
 * stored — this app never throws away somebody's input to show them an error.
 */
export function multiplierField(
  options: {
    current: number | null;
    typed: string;
    label: string;
    describedBy?: string;
    submit: string;
    /** Shown in the typed box while it is empty. */
    placeholder?: string;
  },
): Raw {
  return html`<div class="multiplier-choice" role="group" aria-label="${options.label}">
    ${MULTIPLIER_CHOICES.map(
      (choice) => html`<button
        type="submit"
        name="preset"
        value="${String(choice)}"
        class="${choice === options.current ? "is-current" : ""}"
      >${formatMultiplier(choice)}</button>`,
    )}
    <input
      name="multiplier"
      inputmode="decimal"
      value="${options.typed}"
      size="4"
      aria-label="Muu kerroin"
      ${options.placeholder === undefined
        ? ""
        : raw(`placeholder="${escape(options.placeholder)}"`)}
      ${options.describedBy === undefined
        ? ""
        : raw(`aria-describedby="${escape(options.describedBy)}"`)}
    />
    <button type="submit">${options.submit}</button>
  </div>`;
}

/**
 * A block of a screen shown as one read-only line, with everything editable
 * behind `Muokkaa` in a modal (issue #317).
 *
 * This is #315's ingredient-row modal, generalised. The recipe editor and the
 * recipe screen were both a long column of controls for things somebody changes
 * once and then reads for months — the picture's file input, the category ticks,
 * the preparation steps, the default multiplier, who the dish is shared with. A
 * summary and a button each is what makes the screen readable again.
 *
 * Same promise as the row's: no JavaScript anywhere in it. A checkbox with no
 * `name` reveals a fixed overlay, so nothing about it is submitted and nothing
 * depends on a script running — and fields inside stay in whatever form the
 * block was rendered into, so they post with that form exactly as before.
 *
 * `trigger: null` draws no button, for a summary that is its own tap target —
 * the editor's picture, which the card asks to be tapped directly. The focus
 * ring then goes round the summary, because there is no button to put it on.
 *
 * `openedBy: "fragment"` swaps the checkbox for the address bar. A checkbox can
 * only be worked by a `<label>`, and a `<label>` is not a keyboard control — so
 * a second opener somewhere else on the page (the sharing line under a recipe's
 * title) had to be a label the keyboard skipped entirely. CSS can only reach
 * the checkbox from a sibling, so moving the label was no fix either. A
 * fragment has no such reach: every opener is a real `<a>`, focusable and
 * worked with Enter like any other link, and `Valmis` is the link back out
 * (#317 review). Still no JavaScript, and still the same modal declarations.
 */
export function editBlock(
  options: {
    /** Id of the checkbox that opens it; the summary's label points here. */
    id: string;
    /** The modal's own heading. */
    title: string;
    /** Accessible name for the card. The title, unless something else reads better. */
    label?: string;
    /** The opener's words, or `null` when the summary carries its own. */
    trigger?: string | Raw | null;
    /** Open on arrival. */
    open?: boolean;
    /** An extra class on the block, for a screen that needs to reach into it. */
    className?: string;
    /** How it opens. A checkbox beside it, unless an opener elsewhere needs in. */
    openedBy?: "checkbox" | "fragment";
  },
  summary: Raw | string,
  body: Raw | string,
): Raw {
  const trigger = options.trigger === undefined ? "Muokkaa" : options.trigger;
  if (options.openedBy === "fragment") {
    return fragmentBlock(options, trigger, summary, body);
  }
  return html`<div class="edit-block ${options.className ?? ""}">
    <!-- No name, so it is never submitted: this is screen state, not data. Kept
         off screen rather than display:none so it stays reachable by keyboard. -->
    <input
      type="checkbox"
      class="edit-open"
      id="${options.id}"
      ${options.open === true ? raw("checked") : ""}
    />

    <div class="edit-summary ${trigger === null ? "is-self-tapped" : ""}">
      ${summary}
      ${trigger === null
        ? ""
        : html`<label class="edit-trigger" for="${options.id}">${trigger}</label>`}
    </div>

    <div class="edit-modal">
      <!-- Tapping the dimmed area closes it, because that is what a tapped-away
           modal does. It is the same label as the button. -->
      <label class="edit-modal-back" for="${options.id}" aria-hidden="true"></label>

      <div class="edit-modal-card" role="group" aria-label="${options.label ?? options.title}">
        <p class="edit-modal-title">${options.title}</p>
        ${body}
        <div class="edit-modal-actions">
          <label class="edit-done" for="${options.id}">Valmis</label>
        </div>
      </div>
    </div>
  </div>`;
}

/**
 * The fragment-opened shape of `editBlock`. The modal answers to `#<id>-auki`,
 * and closing is a link back to the block's own `#<id>` — so the member lands
 * on the line they just changed rather than at the top of the screen.
 */
function fragmentBlock(
  options: { id: string; title: string; label?: string; className?: string },
  trigger: string | Raw | null,
  summary: Raw | string,
  body: Raw | string,
): Raw {
  return html`<div class="edit-block ${options.className ?? ""}" id="${options.id}">
    <div class="edit-summary ${trigger === null ? "is-self-tapped" : ""}">
      ${summary}
      ${trigger === null
        ? ""
        : html`<a class="edit-trigger" href="${editBlockOpenHref(options.id)}"
            >${trigger}</a
          >`}
    </div>

    <div class="edit-modal" id="${options.id}-auki">
      <!-- Tapping the dimmed area closes it, same as Valmis: both are the link
           back to the block. It is decoration, so it is not in the tab order. -->
      <a
        class="edit-modal-back"
        href="#${options.id}"
        tabindex="-1"
        aria-hidden="true"
      ></a>

      <div class="edit-modal-card" role="group" aria-label="${options.label ?? options.title}">
        <p class="edit-modal-title">${options.title}</p>
        ${body}
        <div class="edit-modal-actions">
          <a class="edit-done" href="#${options.id}">Valmis</a>
        </div>
      </div>
    </div>
  </div>`;
}

/**
 * Where an opener for a fragment-opened block points. Exported because the
 * opener is not always inside the block — the recipe screen's sharing line sits
 * under the title, a whole screen above the block it opens.
 */
export function editBlockOpenHref(id: string): string {
  return `#${id}-auki`;
}

/**
 * What the save bar says once the member has touched the form, and while the
 * save is on its way. Here rather than in the island's own source so the two
 * screens' tests can assert the same strings the markup promises.
 */
export const SAVE_BAR_DIRTY = "Tallentamattomia muutoksia";
export const SAVE_BAR_SAVING = "Tallennetaan…";

/**
 * The save bar's script (issue #217).
 *
 * Everything about *finding* the save is CSS and markup, and stays working with
 * this script absent — what the script adds is the two things a server-rendered
 * form cannot say for itself: that there are changes not yet saved, and that a
 * save is running.
 *
 * ES5, no regular expressions, feature-detected, and every string it writes goes
 * in as a text node — the standing rules for an inline island, see
 * docs/codebase/screens.md.
 *
 * Four details worth keeping:
 *
 * - **Unsaved is a comparison, not a latch.** The bar remembers what the server
 *   sent — every *named* control's default — and asks whether the form still
 *   says that. An event-driven latch got this wrong twice: typing in the
 *   sharing form's `#recipient-search`, which has no `name` and exists only to
 *   filter the household list, announced changes that could not be saved
 *   because they were never posted; and editing a field back to what it was
 *   left the bar still claiming otherwise. The defaults rather than a reading
 *   of the live fields, because a browser restores form values on a back
 *   navigation *before* any script runs, and a snapshot taken then would agree
 *   with the restored edit and call it clean.
 * - **A save re-takes that memory**, because the values being submitted are the
 *   ones about to be stored. Coming back to a saved page therefore reads clean,
 *   while coming back to one edited and left unsaved still says so.
 * - The button is disabled from a timeout rather than inside the submit
 *   handler. A disabled button is not a successful submitter, so disabling it
 *   synchronously would drop `name=action` out of the sharing form's post — and
 *   in some browsers cancel the submission outright.
 * - Only the bar's own button puts the bar into its saving state. The editor's
 *   form has other submit buttons (`+ Lisää aines`, `Poista silti`) that
 *   re-render the screen rather than save it, and one of them saying
 *   "Tallennetaan…" would be a lie.
 */
export const SAVE_BAR_ISLAND = `
(function () {
  if (!document.querySelectorAll || !window.addEventListener) return;

  var bars = document.querySelectorAll('.save-bar');
  for (var i = 0; i < bars.length; i++) setUp(bars[i]);

  function setUp(bar) {
    // Each bar carries its own copy of this script, so a screen with two of
    // them would otherwise wire the first one up twice.
    if (bar.getAttribute('data-wired') === '1') return;
    bar.setAttribute('data-wired', '1');

    var form = formOf(bar);
    if (!form) return;
    var state = bar.querySelector('.save-state');
    var button = bar.querySelector('button');
    if (!state || !button) return;

    var resting = text(state);
    // What is stored, as far as this document knows: the values the server put
    // in the markup, until a save of its own replaces them.
    var stored = snapshot(form, true);
    var dirty = false;
    var pressed = null;

    form.addEventListener('input', refresh, false);
    form.addEventListener('change', refresh, false);

    // Which button was pressed, for browsers without event.submitter.
    form.addEventListener('click', function (event) {
      pressed = submitAncestor(event.target, form);
    }, false);

    form.addEventListener('submit', function (event) {
      var by = event.submitter || pressed;
      // No submitter at all, or the off-screen copy, means somebody pressed
      // Enter in a text field — which is a save.
      if (by && by !== button && !hasClass(by, 'default-submit')) return;
      // What is going to the server is what will be stored, so from here on
      // these values are the ones there is nothing unsaved about.
      stored = snapshot(form, false);
      saving();
      window.setTimeout(function () { button.disabled = true; }, 0);
    }, false);

    // Every time this page is shown, including when it is shown again.
    //
    // A back navigation arrives one of two ways: the browser hands the whole
    // page back from its cache exactly as it left — save button disabled on the
    // way out, bar still claiming to be saving, which is what the first line
    // undoes — or it builds the document again and puts the field values back
    // into it. Either way the honest thing is to ask the fields rather than to
    // assert an answer: an edit nobody saved still says so, and a form that
    // matches what its own markup was sent with says nothing.
    //
    // pageshow rather than load, because it is the one event that fires in both
    // cases, and it fires after the browser has finished restoring.
    window.addEventListener('pageshow', function (event) {
      if (event.persisted) button.disabled = false;
      dirty = null;
      refresh();
    }, false);

    function refresh() {
      var now = snapshot(form, false) !== stored;
      if (now === dirty) return;
      dirty = now;
      mark(bar, now);
      write(state, now ? ${JSON.stringify(SAVE_BAR_DIRTY)} : resting);
    }

    function saving() {
      mark(bar, false);
      write(state, '');
      var wheel = document.createElement('span');
      wheel.className = 'spinner';
      state.appendChild(wheel);
      state.appendChild(document.createTextNode(${JSON.stringify(SAVE_BAR_SAVING)}));
    }
  }

  function formOf(node) {
    while (node && node.nodeName !== 'FORM') node = node.parentNode;
    return node && node.nodeName === 'FORM' ? node : null;
  }

  /**
   * Everything this form would post, as one string to compare with another.
   *
   * Only named controls, because a control without a name is not part of the
   * submission — the sharing form's household search is one, and typing in it
   * changes nothing that could be saved. With 'asSent' the answer is what the
   * server put in the markup rather than what the fields hold now.
   *
   * A file input is skipped: its value cannot be read back, so it can only ever
   * compare equal to itself and would add nothing.
   */
  function snapshot(form, asSent) {
    var parts = [];
    var fields = form.elements;
    for (var i = 0; i < fields.length; i++) {
      var field = fields[i];
      if (!field.name || field.type === 'file') continue;
      parts.push(field.name + '=' + fieldValue(field, asSent));
    }
    // A separator no field's value can contain, so two different forms cannot
    // flatten to the same string.
    return parts.join(String.fromCharCode(30));
  }

  function fieldValue(field, asSent) {
    if (field.type === 'checkbox' || field.type === 'radio') {
      var on = asSent ? field.defaultChecked : field.checked;
      return on ? '1' : '0';
    }
    if (field.nodeName === 'SELECT') {
      if (!asSent) return field.value;
      // A select's stored answer is the option the server marked, or — when it
      // marked none — the first one, which is what the browser shows.
      var fallback = field.options.length === 0 ? '' : field.options[0].value;
      for (var i = 0; i < field.options.length; i++) {
        if (field.options[i].defaultSelected) return field.options[i].value;
      }
      return fallback;
    }
    if (asSent && typeof field.defaultValue === 'string') {
      return field.defaultValue;
    }
    return field.value;
  }

  function submitAncestor(node, form) {
    while (node && node !== form) {
      if (node.nodeName === 'BUTTON') return node;
      if (node.nodeName === 'INPUT' && node.type === 'submit') return node;
      node = node.parentNode;
    }
    return null;
  }

  function hasClass(node, name) {
    var parts = String(node.className || '').split(' ');
    for (var i = 0; i < parts.length; i++) if (parts[i] === name) return true;
    return false;
  }

  function mark(node, on) {
    var parts = String(node.className || '').split(' ');
    var kept = [];
    for (var i = 0; i < parts.length; i++) {
      if (parts[i] !== '' && parts[i] !== 'is-dirty') kept.push(parts[i]);
    }
    if (on) kept.push('is-dirty');
    node.className = kept.join(' ');
  }

  function text(node) {
    return node.textContent === undefined ? node.innerText : node.textContent;
  }

  function write(node, value) {
    while (node.firstChild) node.removeChild(node.firstChild);
    if (value !== '') node.appendChild(document.createTextNode(value));
  }
})();
`;

/**
 * The one save action of a screen that edits a recipe (issue #217).
 *
 * A form gets exactly one of these, at its end, and the CSS above pins it to
 * the bottom of the viewport while the form is on screen. That is the whole of
 * "the member should not have to know the button is at the bottom of the page":
 * it is at the bottom of the *screen* instead, in the same place on the editor,
 * the import review and the sharing form.
 *
 * `hint` is what the bar says before anything is touched, and it is where a
 * screen says what saving does there. The import review states that the recipe
 * is new and not saved yet; the editor of a stored recipe has nothing to say
 * until something changes, so it says nothing.
 *
 * `pinned` says this form is the screen rather than a section of one, which is
 * what earns the bar the fixed placement an iPhone needs (issue #298). See the
 * stylesheet above for why that is not simply always true.
 */
export function saveBar(
  options: {
    submit: string;
    hint?: string;
    name?: string;
    value?: string;
    pinned?: boolean;
  },
): Raw {
  return html`<div
      class="save-bar-slot ${options.pinned === true ? "is-pinned" : ""}"
    >
      <div class="save-bar">
        <p class="save-state" aria-live="polite">${options.hint ?? ""}</p>
        <button
          type="submit"
          class="primary"
          ${options.name === undefined
            ? ""
            : raw(`name="${escape(options.name)}"`)}
          ${options.value === undefined
            ? ""
            : raw(`value="${escape(options.value)}"`)}
        >${options.submit}</button>
      </div>
    </div>
    <script>${raw(SAVE_BAR_ISLAND)}</script>`;
}

/**
 * Which destination a screen belongs to. Most are bottom tabs; `ingredients`
 * lives in the account menu instead (#357), since a household visits it rarely.
 * `signed-out` is the shell for a browser with nowhere to navigate yet — no
 * tabs, no sign-out.
 */
export type Shell =
  | "cook-list"
  | "shopping"
  | "recipes"
  | "intake"
  | "ingredients"
  | "signed-out";

const TABS: { shell: Shell; href: string; label: string; icon: string }[] = [
  {
    shell: "cook-list",
    href: "/",
    label: "Kokattavat",
    // A checklist: the tab is a to-do list of dishes (#345), not a calendar.
    icon: `<path d="M4 6.5l1.5 1.5L8 5.5M4 12.5l1.5 1.5L8 11.5M4 18.5l1.5 1.5L8 17.5"/><path d="M11 7h9M11 13h9M11 19h9"/>`,
  },
  {
    // Next to the to-do list on purpose: the shopping list is a reading of it,
    // and the shop is the next thing that happens after dishes are chosen.
    shell: "shopping",
    href: "/ostoslista",
    label: "Ostokset",
    // A trolley: it says "the shop" more plainly than a basket or a bag.
    icon: `<circle cx="9.5" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/><path d="M3 4h2l2.5 10.2a1.5 1.5 0 0 0 1.5 1.1h7.6a1.5 1.5 0 0 0 1.5-1.2L20 8H6"/>`,
  },
  {
    shell: "recipes",
    href: "/recipes",
    label: "Reseptit",
    icon: `<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H19v18H5.5A1.5 1.5 0 0 1 4 19.5z"/><path d="M8 8h7M8 12h7"/>`,
  },
  {
    shell: "intake",
    href: "/intake",
    label: "Lisää",
    icon: `<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>`,
  },
];

function icon(paths: string): Raw {
  return raw(
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`,
  );
}

function tabs(current: Shell): Raw {
  return html`<nav class="tabs" aria-label="Päävalikko">
  ${TABS.map(
    (tab) =>
      html`<a href="${tab.href}"${tab.shell === current
        ? raw(' aria-current="page"')
        : ""}>${icon(tab.icon)}<span>${tab.label}</span></a>`,
  )}
</nav>`;
}

/**
 * Who is looking at the screen. The shell asks one question about them — are
 * they an admin — and that decides whether the account menu offers the admin
 * panel. Nothing else about the viewer reaches this file, and the menu entry is
 * courtesy: `/admin` refuses an ordinary member whether or not they saw a link.
 *
 * `Member` satisfies this by shape, so every screen passes the member it
 * already has. A screen with no viewer — the sign-in wall and its refusals —
 * passes null, which is also the shell that renders no account button at all.
 */
export interface Viewer {
  isAdmin: boolean;
}

/**
 * The account affordance: small, out of the way, and the way out of the app —
 * and the way in to the rarely visited screens: the ingredient list for every
 * member (#357) and, for an admin, the admin panel. It lives here rather
 * than on the home screen so that every screen offers it, which is what #106
 * asked for and what #94 deliberately deferred.
 */
function accountMenu(viewer: Viewer | null, current: Shell): Raw {
  return html`<details class="account">
  <summary role="button" aria-label="Tili">
    ${icon(`<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>`)}
  </summary>
  <div class="account-menu">
    <a href="/ingredients"${current === "ingredients"
      ? raw(' aria-current="page"')
      : ""}>Ainekset</a>
    ${viewer?.isAdmin ? html`<a href="/admin">Ylläpito</a>` : ""}
    <form method="post" action="/auth/signout">
      <button type="submit" class="quiet">Kirjaudu ulos</button>
    </form>
  </div>
</details>`;
}

export function page(
  title: string,
  body: Raw,
  shell: Shell,
  viewer: Viewer | null,
  status = 200,
): Response {
  const document = html`${pageHead(title, shell, viewer)}
${body}
${pageTail(shell)}`;

  return new Response(document.value, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

function pageHead(title: string, shell: Shell, viewer: Viewer | null): Raw {
  const signedIn = shell !== "signed-out";

  return html`<!doctype html>
<html lang="fi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<!-- The browser bar takes the page's own dark colour in dark mode (#355); the
     first theme-color whose media matches wins. -->
<meta name="theme-color" media="(prefers-color-scheme: dark)" content="${THEME_COLOR_DARK}">
<meta name="theme-color" content="${THEME_COLOR}">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="Ruokalista">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<title>${title} · Ruokalista</title>
<style>${raw(STYLES)}</style>
</head>
<body class="${signedIn ? "has-tabs" : "signed-out"}">
${signedIn
    ? html`<header class="topbar">
  <a class="wordmark" href="/">Ruokalista</a>
  ${accountMenu(viewer, shell)}
</header>`
    : ""}
<main>`;
}

function pageTail(shell: Shell): Raw {
  const signedIn = shell !== "signed-out";

  return html`</main>
${signedIn ? tabs(shell) : ""}
<script>${raw(PWA_CLIENT_SCRIPT)}</script>
</body>
</html>`;
}
