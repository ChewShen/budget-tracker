import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { SCHEMA_SQL, addUser, asUser, buildDatabase, buildFreshDatabase, rolledBack, run, schemaSnapshot } from "./harness";

// scripts/schema.sql is the one-file setup for new installs. It must build exactly the database
// the original database was built into (scripts/legacy/initial_tables.sql → scripts/legacy/secure_rls.sql →
// every migration) ends with,
// and work on an empty project: new accounts get their starter data and see only their own.

let migrated: PGlite;
let fresh: PGlite;

beforeAll(async () => {
  ({ db: migrated } = await buildDatabase());
  fresh = await buildFreshDatabase();
}, 60_000);

describe("schema.sql", () => {
  it("builds the same database as running every migration", async () => {
    const [a, b] = await Promise.all([schemaSnapshot(migrated), schemaSnapshot(fresh)]);
    // One section at a time, so a failure names what drifted (e.g. "policies").
    for (const key of Object.keys(a) as (keyof typeof a)[]) {
      expect({ [key]: b[key] }, `schema.sql differs from the migrations in: ${key}`).toEqual({ [key]: a[key] });
    }
  });

  it("refuses to run on a database that's already set up", async () => {
    await expect(rolledBack(fresh, (tx) => tx.exec(SCHEMA_SQL()))).rejects.toThrow(/already set up/);
    await expect(run(migrated, "schema.sql", SCHEMA_SQL())).rejects.toThrow(/already set up/);
  });

  it("gives a new account its profile and starter categories and tags", async () => {
    const me = await addUser(fresh, "me@example.com");
    const profile = await fresh.query("SELECT 1 FROM user_profiles WHERE id = $1", [me]);
    expect(profile.rows).toHaveLength(1);
    const cats = await fresh.query<{ n: number }>("SELECT count(*)::int AS n FROM categories WHERE user_id = $1", [me]);
    expect(cats.rows[0].n).toBe(10);
    const meals = await fresh.query<{ role: string }>(
      "SELECT role FROM tags WHERE user_id = $1 AND role IS NOT NULL ORDER BY role", [me]
    );
    expect(meals.rows.map((r) => r.role)).toEqual(["breakfast", "dinner", "lunch", "snack", "supper"]);
  });

  it("keeps each account to its own data from the start", async () => {
    const alice = await addUser(fresh, "alice@example.com");
    const bob = await addUser(fresh, "bob@example.com");

    await asUser(fresh, alice, async (tx) => {
      const { rows: [tag] } = await tx.query<{ id: string; category_id: string }>(
        "SELECT id, category_id FROM tags WHERE name = 'Lunch'"
      );
      await tx.query("INSERT INTO transactions (category_id, tag_id, amount) VALUES ($1, $2, 12.5)", [tag.category_id, tag.id]);
      const mine = await tx.query("SELECT 1 FROM transactions");
      expect(mine.rows).toHaveLength(1);
      // Only Alice's own starter set is visible.
      const cats = await tx.query<{ n: number }>("SELECT count(*)::int AS n FROM categories");
      expect(cats.rows[0].n).toBe(10);
    });

    // Bob can't use Alice's tags for his expenses.
    const { rows: [aliceLunch] } = await fresh.query<{ id: string; category_id: string }>(
      "SELECT id, category_id FROM tags WHERE user_id = $1 AND name = 'Lunch'", [alice]
    );
    await expect(asUser(fresh, bob, (tx) =>
      tx.query("INSERT INTO transactions (category_id, tag_id, amount) VALUES ($1, $2, 1)", [aliceLunch.category_id, aliceLunch.id])
    )).rejects.toThrow(/row-level security/);

    // Signed out, nothing is visible.
    await asUser(fresh, null, async (tx) => {
      const cats = await tx.query("SELECT 1 FROM categories");
      expect(cats.rows).toHaveLength(0);
    });
  });

  it("schedules the nightly bill auto-add", async () => {
    const jobs = await fresh.query<{ jobname: string }>("SELECT jobname FROM cron.job");
    expect(jobs.rows.map((r) => r.jobname)).toEqual(["auto-log-monthly-bills"]);
  });
});
