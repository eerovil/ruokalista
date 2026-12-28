import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import {
  BACKUP_TABLES,
  canonicalJson,
  type BackupSchemaEntry,
  type BackupSnapshotUnsigned,
  type BackupTableName,
} from "../src/backup.ts";
import { finalizeSnapshot } from "../src/restore.ts";

type BackupRow = Record<string, string | number | boolean | null>;

const root = join(process.cwd(), ".wrangler", "restore-roundtrip");
const sourceState = join(root, "source");
const targetState = join(root, "target");
const snapshotPath = join(root, "snapshot.json");
const database = "ruokalista";

try {
  rmSync(root, { recursive: true, force: true });
  mkdirSync(root, { recursive: true });

  runWrangler(["d1", "migrations", "apply", database, "--local", "--persist-to", sourceState]);
  runWrangler(["d1", "execute", database, "--local", "--persist-to", sourceState, "--file", "dev/seed.sql"]);
  runWrangler([
    "d1",
    "execute",
    database,
    "--local",
    "--persist-to",
    sourceState,
    "--command",
    "INSERT INTO intake_job (id, household_id, created_by, status, source_route, source_text, error_message, created_at, updated_at) VALUES ('job-1', 1, 1, 'failed', 'pasted', 'Uunikaali', 'Jäsennys epäonnistui.', '2026-08-25 12:00:00', '2026-08-25 12:01:00'); INSERT INTO recipe_share (recipe_id, household_id, shared_at, shared_by) VALUES (1, 2, '2026-08-25 12:00:00', 1); INSERT INTO category (slug, label, position) VALUES ('wokki', 'Wokki', 10); INSERT INTO recipe_category (recipe_id, category) VALUES (3, 'uuniruoka'), (3, 'pasta'), (3, 'wokki'); INSERT INTO planned_batch (id, household_id, recipe_id, multiplier, legacy_portions, created_at, created_by, instance_key) VALUES (1, 1, 3, 1.5, NULL, '2026-08-25 12:00:00', 1, 'batch-instance-1'); INSERT INTO batch_occurrence (batch_id, date, slot) VALUES (1, '2026-08-25', 'dinner'), (1, '2026-08-26', 'lunch'); INSERT INTO pantry_entry (id, household_id, ingredient_id, state, added_at, added_by) VALUES (1, 1, 1, 'unlimited', '2026-08-25 12:00:00', 1); INSERT INTO recipe_preference (id, household_id, recipe_id, default_multiplier, updated_at, updated_by) VALUES (1, 2, 1, 2, '2026-08-25 12:00:00', 2); INSERT INTO ingredient_product (id, ingredient_id, ean, name, image_url, package_quantity, package_unit, position) VALUES (1, 1, '6415712506032', 'Kotimaista rypsiöljy 500 ml', 'https://cdn.s-cloud.fi/v1/w256_q75/product/ean/6415712506032_kuva1.jpg', 500, 'ml', 1), (2, 1, '6415712506049', 'Kotimaista rypsiöljy 1 l', NULL, 1, 'l', 2); INSERT INTO recipe_ingredient_product (id, household_id, recipe_id, ingredient_id, ean, name, image_url, package_quantity, package_unit) VALUES (1, 1, 1, 1, '6415712506049', 'Kotimaista rypsiöljy 1 l', NULL, 1, 'l'); INSERT INTO s_ostoslista_sent_note (id, household_id, row_key, note, sent_at) VALUES (1, 1, '1', 'öljy — 5 dl', '2026-08-25 12:00:00'); INSERT INTO s_ostoslista_sent_item (id, household_id, item_id, sent_at) VALUES (1, 1, 'item-1', '2026-08-25 12:00:00')",
  ]);

  runWrangler([
    "d1",
    "execute",
    database,
    "--local",
    "--persist-to",
    sourceState,
    "--command",
    "UPDATE intake_job SET import_guidance = 'Pidä kaalikerrokset erillään.' WHERE id = 'job-1'",
  ]);

  runWrangler([
    "d1", "execute", database, "--local", "--persist-to", sourceState, "--command",
    "INSERT INTO recipe_image_cleanup (image_key, household_id, queued_at, last_attempt_at) VALUES ('recipes/1/999/deleted.png', 1, '2026-08-25 12:00:00.000', '2026-08-25 12:01:00.000')",
  ]);

  runWrangler([
    "d1", "execute", database, "--local", "--persist-to", sourceState, "--command",
    "INSERT INTO recipe_ingredient_omission (id, household_id, recipe_id, ingredient_id, created_at) VALUES (1, 2, 1, 4, '2026-08-25 12:00:00')",
  ]);

  const snapshot = await captureSnapshot(sourceState);
  writeFileSync(snapshotPath, `${canonicalJson(snapshot)}\n`, { encoding: "utf8", mode: 0o600 });

  runNode([
    "scripts/restore-backup.ts",
    "--snapshot",
    snapshotPath,
    "--database",
    database,
    "--local",
    "--persist-to",
    targetState,
  ]);

  const target = readTables(targetState);
  for (const { name } of BACKUP_TABLES) {
    if (canonicalJson(target[name]) !== canonicalJson(snapshot.tables[name])) {
      throw new Error(`round-trip table mismatch: ${name}`);
    }
  }

  const cleanup = target.recipe_image_cleanup[0];
  if (cleanup?.image_key !== "recipes/1/999/deleted.png" ||
      cleanup.household_id !== 1 ||
      cleanup.last_attempt_at !== "2026-08-25 12:01:00.000") {
    throw new Error("round-trip did not preserve pending image cleanup");
  }

  const sourceRecipe = target.recipe.find((row) => row.id === 3);
  if (sourceRecipe?.source_text !== "Lasagne\nJauhelihakastike\n400 g jauhelihaa\nJuustokastike\n5 dl maitoa\n2 dl juustoa") {
    throw new Error("round-trip did not preserve exact multipart recipe source text");
  }
  const parts = target.recipe
    .filter((row) => row.parent_id === 3)
    .map((row) => [row.title, row.part_position]);
  if (canonicalJson(parts) !== canonicalJson([["Jauhelihakastike", 1], ["Juustokastike", 2]])) {
    throw new Error("round-trip did not preserve multipart recipe relationships");
  }
  if (target.member[0]?.household_id !== 1 || target.ingredient.find((row) => row.name === "jauheliha") === undefined) {
    throw new Error("round-trip did not preserve household/member/ingredient relationships");
  }
  // Two categories on one dish: a restore that dropped the table, or kept only
  // one row per recipe, would leave the lasagne unfindable rather than fail
  // loudly (#196).
  const categories = target.recipe_category
    .filter((row) => row.recipe_id === 3)
    .map((row) => row.category)
    .sort();
  if (canonicalJson(categories) !== canonicalJson(["pasta", "uuniruoka", "wokki"])) {
    throw new Error("round-trip did not preserve the recipe's categories");
  }
  // The vocabulary itself, including a category an admin added after the
  // migration seeded the list (#199). A restore that skipped this table would
  // put the recipe back in a category nothing can name or filter by.
  const wokki = target.category.find((row) => row.slug === "wokki");
  if (wokki?.label !== "Wokki" || wokki.position !== 10) {
    throw new Error("round-trip did not preserve an admin-added category");
  }
  if (target.category.length !== 10) {
    throw new Error("round-trip did not preserve the whole category vocabulary");
  }
  if (
    target.intake_job[0]?.source_text !== "Uunikaali" ||
    target.intake_job[0]?.status !== "failed" ||
    target.intake_job[0]?.import_guidance !== "Pidä kaalikerrokset erillään."
  ) {
    throw new Error("round-trip did not preserve the retained intake job");
  }
  const invitation = target.member_invitation[0];
  if (
    invitation?.household_id !== 2 ||
    invitation.email !== "odottaa@example.com" ||
    invitation.created_by !== 3
  ) {
    throw new Error("round-trip did not preserve the pending member invitation");
  }
  const share = target.recipe_share[0];
  if (share?.recipe_id !== 1 || share.household_id !== 2 || share.shared_by !== 1) {
    throw new Error("round-trip did not preserve the selected recipe recipient");
  }
  // Two package sizes for one ingredient plus one recipe's own choice: the
  // rows #161 added, and the ones a restore would quietly flatten if either
  // table were left out of the manifest.
  const sizes = target.ingredient_product.filter((row) => row.ingredient_id === 1);
  if (
    sizes.length !== 2 ||
    sizes.find((row) => row.ean === "6415712506032")?.package_quantity !== 500 ||
    sizes.find((row) => row.ean === "6415712506049")?.package_unit !== "l"
  ) {
    throw new Error("round-trip did not preserve the ingredient's package sizes");
  }
  const override = target.recipe_ingredient_product[0];
  if (
    override?.household_id !== 1 ||
    override.recipe_id !== 1 ||
    override.ingredient_id !== 1 ||
    override.ean !== "6415712506049"
  ) {
    throw new Error("round-trip did not preserve the recipe's own product");
  }
  // Household 2's own mark on household 1's recipe (#382).
  const omission = target.recipe_ingredient_omission[0];
  if (omission?.household_id !== 2 || omission.recipe_id !== 1 || omission.ingredient_id !== 4) {
    throw new Error("round-trip did not preserve the left-out ingredient");
  }
  // #244: the only record of which S-list text rows are this app's to delete.
  // Lose it in a restore and every one of them is stranded on the phone.
  const note = target.s_ostoslista_sent_note[0];
  if (
    note?.household_id !== 1 ||
    note.row_key !== "1" ||
    note.note !== "öljy — 5 dl"
  ) {
    throw new Error("round-trip did not preserve the sent S-ostoslista note");
  }
  // #358: the only record of which S-list rows this app created.
  const item = target.s_ostoslista_sent_item[0];
  if (item?.household_id !== 1 || item.item_id !== "item-1") {
    throw new Error("round-trip did not preserve the sent S-ostoslista item");
  }
  if (
    target.planned_batch[0]?.recipe_id !== 3 ||
    target.planned_batch[0]?.multiplier !== 1.5 ||
    target.planned_batch[0]?.instance_key !== "batch-instance-1"
  ) {
    throw new Error("round-trip did not preserve the planned batch");
  }
  if (canonicalJson(target.batch_occurrence) !== canonicalJson([
    { batch_id: 1, date: "2026-08-25", slot: "dinner" },
    { batch_id: 1, date: "2026-08-26", slot: "lunch" },
  ])) {
    throw new Error("round-trip did not preserve batch occurrences");
  }
  const pantry = target.pantry_entry[0];
  if (
    pantry?.ingredient_id !== 1 ||
    pantry.state !== "unlimited" ||
    pantry.quantity !== null
  ) {
    throw new Error("round-trip did not preserve the pantry entry");
  }
  // Household 2's own default for household 1's published recipe: the row that
  // proves a preference is household-side and survives a restore that way (#143).
  const preference = target.recipe_preference[0];
  if (
    preference?.household_id !== 2 ||
    preference.recipe_id !== 1 ||
    preference.default_multiplier !== 2
  ) {
    throw new Error("round-trip did not preserve the household recipe preference");
  }

  console.log(`restore round-trip ok: sha256=${snapshot.sha256}`);
} finally {
  try {
    unlinkSync(snapshotPath);
  } catch {
    // The private fixture snapshot may not have been written yet.
  }
  rmSync(root, { recursive: true, force: true });
}

async function captureSnapshot(persistTo: string) {
  const schema = query(persistTo, schemaQuery()).map(toSchemaEntry);
  const tables = readTables(persistTo);
  const unsigned: BackupSnapshotUnsigned = {
    format_version: 1,
    scheduled_at: "2026-08-25T02:17:00.000Z",
    captured_at: "2026-08-25T02:17:01.000Z",
    schema,
    row_counts: Object.fromEntries(
      BACKUP_TABLES.map(({ name }) => [name, tables[name].length]),
    ) as Record<BackupTableName, number>,
    tables,
  };
  return finalizeSnapshot(unsigned);
}

function readTables(persistTo: string): Record<BackupTableName, BackupRow[]> {
  const tables = {} as Record<BackupTableName, BackupRow[]>;
  for (const { name, orderBy } of BACKUP_TABLES) {
    tables[name] = query(
      persistTo,
      `SELECT * FROM ${quoteIdentifier(name)} ORDER BY ${orderBy}`,
    ) as BackupRow[];
  }
  return tables;
}

function schemaQuery(): string {
  const names = BACKUP_TABLES.map(({ name }) => `'${name}'`).join(", ");
  return `SELECT type, name, tbl_name, sql FROM sqlite_schema WHERE sql IS NOT NULL AND (name IN (${names}) OR tbl_name IN (${names})) ORDER BY type, name`;
}

function query(persistTo: string, sql: string): Record<string, unknown>[] {
  const output = runWrangler([
    "d1",
    "execute",
    database,
    "--local",
    "--persist-to",
    persistTo,
    "--command",
    sql,
    "--json",
  ]);
  let parsed: unknown;
  try {
    parsed = JSON.parse(output);
  } catch {
    throw new Error("Wrangler did not return valid JSON during restore round-trip");
  }
  const result = Array.isArray(parsed) ? parsed[0] : parsed;
  if (!isRecord(result) || result.success !== true || !Array.isArray(result.results)) {
    throw new Error("Wrangler returned an unexpected D1 result during restore round-trip");
  }
  return result.results.map((row, index) => {
    if (!isRecord(row)) throw new Error(`invalid D1 row ${index}`);
    return row;
  });
}

function runNode(args: string[]): string {
  const result = spawnSync("node", ["--experimental-strip-types", ...args], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error((result.stderr || result.stdout || "restore CLI failed").trim());
  }
  return result.stdout;
}

function runWrangler(args: string[]): string {
  const result = spawnSync("npx", ["wrangler", ...args], {
    encoding: "utf8",
    env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error((result.stderr || result.stdout || "wrangler failed").trim());
  }
  return result.stdout;
}

function toSchemaEntry(row: Record<string, unknown>): BackupSchemaEntry {
  if (
    typeof row.type !== "string" ||
    typeof row.name !== "string" ||
    typeof row.tbl_name !== "string" ||
    typeof row.sql !== "string"
  ) {
    throw new Error("source schema row has an unexpected shape");
  }
  return { type: row.type, name: row.name, tbl_name: row.tbl_name, sql: row.sql };
}

function quoteIdentifier(value: string): string {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(value)) throw new Error(`unsafe identifier: ${value}`);
  return `"${value}"`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
