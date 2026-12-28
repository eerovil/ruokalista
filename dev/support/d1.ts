/**
 * Enough of D1 to run a real write path against a real database, in process.
 *
 * `dev/` checks test functions rather than screens, and until now nothing here
 * touched a database: anything needing one went to the browser suite, which
 * runs the Worker against local D1. That does not reach the case #210 is about.
 * The window between "the vocabulary still has this category" and "the batch
 * that stores it" is a few statements wide and closes on its own; no browser can
 * be told to press a button inside it.
 *
 * So the database comes here instead. `node:sqlite` runs the real migrations,
 * `saveRecipe` and the bulk action run against it unchanged, and `beforeBatch`
 * is the seam that lets a check do something — remove a category, say — in
 * exactly the moment the code has finished validating and has not yet written.
 *
 * This is a test double for the shape of the API, not for what it does. Every
 * statement is really executed, a batch is really one transaction, and the
 * foreign keys are really on, because those three are the things being checked.
 */

import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { MAX_D1_BOUND_PARAMETERS } from "../../src/d1-query.ts";

const MIGRATIONS = join(import.meta.dirname, "..", "..", "migrations");

type Value = string | number | null;

export interface FakeD1 {
  /** Every migration applied, foreign keys on, nothing else in it. */
  db: D1Database;
  /** Run something the instant before the next batch commits, once. */
  beforeBatch: (hook: () => void) => void;
  /** Straight SQL, for a check's own fixtures and assertions. */
  sql: DatabaseSync;
  /** Binding counts observed through the D1-shaped API. */
  bindingCounts: number[];
  /**
   * How many subrequests this database has cost, counted as the Workers
   * runtime counts them: one per statement executed, and one for a whole
   * `batch` however many statements are in it.
   *
   * D1 comes out of the same per-invocation budget as every outgoing fetch, so
   * a check that wants to know whether a request fits has to count both
   * (#308).
   */
  subrequests: () => number;
}

export function migratedDatabase(): FakeD1 {
  const sql = new DatabaseSync(":memory:");
  sql.exec("PRAGMA foreign_keys = ON");
  for (const file of readdirSync(MIGRATIONS).sort()) {
    if (!file.endsWith(".sql")) continue;
    sql.exec(readFileSync(join(MIGRATIONS, file), "utf8"));
  }

  let hook: (() => void) | null = null;
  const bindingCounts: number[] = [];
  let subrequests = 0;

  function bound(text: string, values: Value[]): D1PreparedStatement {
    const statement = {
      bind: (...next: unknown[]) => {
        bindingCounts.push(next.length);
        if (next.length > MAX_D1_BOUND_PARAMETERS) {
          throw new Error(`too many SQL variables: ${next.length}`);
        }
        return bound(text, next as Value[]);
      },

      first: async (column?: string) => {
        subrequests += 1;
        const row = sql.prepare(text).get(...values) as
          | Record<string, Value>
          | undefined;
        if (row === undefined) return null;
        return column === undefined ? row : (row[column] ?? null);
      },

      all: async () => {
        subrequests += 1;
        const results = sql.prepare(text).all(...values);
        return { results, success: true, meta: {} };
      },

      run: async () => {
        subrequests += 1;
        // D1 answers a SELECT with its rows here too, which is how a batch of
        // reads gets them.
        if (/^\s*SELECT\b/i.test(text)) {
          const results = sql.prepare(text).all(...values);
          return { results, success: true, meta: { changes: 0, last_row_id: 0 } };
        }
        const changes = sql.prepare(text).run(...values);
        return {
          results: [],
          success: true,
          meta: {
            changes: Number(changes.changes),
            last_row_id: Number(changes.lastInsertRowid),
          },
        };
      },

      raw: async () => {
        throw new Error("raw() is not part of this double");
      },
    };
    return statement as unknown as D1PreparedStatement;
  }

  const db = {
    prepare: (text: string) => bound(text, []),

    // One transaction, exactly as D1 runs one: a statement that throws takes
    // every statement before it back out with it. That is the half of this
    // double the integrity checks actually lean on.
    batch: async (statements: D1PreparedStatement[]) => {
      // One subrequest for the batch, and the per-statement `run` calls below
      // are its internals rather than separate trips.
      subrequests += 1;
      const ran = statements as unknown as Array<{
        run: () => Promise<{ meta: { changes: number } }>;
      }>;
      const inBatch = statements.length;
      if (hook !== null) {
        const once = hook;
        hook = null;
        once();
      }
      sql.exec("BEGIN");
      const results = [];
      try {
        for (const statement of ran) results.push(await statement.run());
      } catch (error) {
        sql.exec("ROLLBACK");
        subrequests -= inBatch;
        throw error;
      }
      sql.exec("COMMIT");
      subrequests -= inBatch;
      return results;
    },

    exec: async (text: string) => {
      sql.exec(text);
      return { count: 0, duration: 0 };
    },
  };

  return {
    db: db as unknown as D1Database,
    subrequests: () => subrequests,
    beforeBatch: (next: () => void) => {
      hook = next;
    },
    sql,
    bindingCounts,
  };
}
