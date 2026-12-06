import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";

const dir = join(__dirname, "..", "prisma", "migrations");
const folders = readdirSync(dir).filter(f => existsSync(join(dir, f, "migration.sql"))).sort();

test("all migrations apply in order to an empty database", () => {
  const db = new Database(":memory:");
  for (const f of folders) db.exec(readFileSync(join(dir, f, "migration.sql"), "utf8"));
  const cols = db.prepare(`PRAGMA table_info("Town")`).all() as { name: string; dflt_value: string | null }[];
  const col = cols.find(c => c.name === "moduleSettings");
  assert.ok(col, "Town.moduleSettings exists");
  assert.equal(col!.dflt_value, "''");
});

test("migrations are additive: no DROP TABLE / DROP COLUMN in anything newer than the switches migration", () => {
  const newer = folders.filter(f => f >= "20261201000001");
  for (const f of newer) {
    const sql = readFileSync(join(dir, f, "migration.sql"), "utf8");
    assert.doesNotMatch(sql, /DROP\s+(TABLE|COLUMN)/i, `${f} must not drop data (use the expand/contract pattern in docs/DEPLOYING.md)`);
  }
});

test("adding the column keeps existing towns and defaults them to empty settings", () => {
  const db = new Database(":memory:");
  const before = folders.filter(f => f < "20261201000001");
  for (const f of before) db.exec(readFileSync(join(dir, f, "migration.sql"), "utf8"));
  db.exec(`INSERT INTO "Town" ("id","name","slug","updatedAt") VALUES ('t1','Sutton','sutton',CURRENT_TIMESTAMP)`);
  db.exec(readFileSync(join(dir, "20261201000001_add_module_settings", "migration.sql"), "utf8"));
  const row = db.prepare(`SELECT name, moduleSettings FROM "Town" WHERE id='t1'`).get() as { name: string; moduleSettings: string };
  assert.equal(row.name, "Sutton");
  assert.equal(row.moduleSettings, "");
});
