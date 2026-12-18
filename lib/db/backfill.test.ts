import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Database from "better-sqlite3";
import { backfillLegacyLinks } from "./backfill.ts";
import { applySchema } from "./schema.ts";

function openDb(): Database.Database {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  applySchema(db);
  return db;
}

describe("family schema migrations", () => {
  it("adds person fields and kinship tables idempotently", () => {
    const db = openDb();
    applySchema(db);
    const columns = db.prepare("PRAGMA table_info(people)").all() as { name: string }[];
    const names = new Set(columns.map((column) => column.name));
    assert.ok(names.has("pronouns"));
    assert.ok(names.has("is_redacted"));
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all() as { name: string }[];
    const tableNames = new Set(tables.map((table) => table.name));
    assert.ok(tableNames.has("partnerships"));
    assert.ok(tableNames.has("partnership_members"));
    assert.ok(tableNames.has("parentage_links"));
    db.close();
  });

  it("copies legacy links once and preserves existing rows", () => {
    const db = openDb();
    const insert = db.prepare("INSERT INTO people (id, name) VALUES (?, ?)");
    insert.run("helen", "Helen Hart");
    insert.run("thomas", "Thomas Hart");
    insert.run("claire", "Claire Hart");
    db.prepare("INSERT INTO parent_links (parent_id, child_id) VALUES ('helen', 'claire')").run();
    db.prepare("INSERT INTO parent_links (parent_id, child_id) VALUES ('thomas', 'claire')").run();
    db.prepare("INSERT INTO partner_links (person_a_id, person_b_id) VALUES ('helen', 'thomas')").run();

    backfillLegacyLinks(db);
    backfillLegacyLinks(db);

    const parentage = db.prepare("SELECT COUNT(*) AS count FROM parentage_links").get() as { count: number };
    const partnerships = db.prepare("SELECT COUNT(*) AS count FROM partnerships").get() as { count: number };
    const members = db.prepare("SELECT COUNT(*) AS count FROM partnership_members").get() as { count: number };
    const people = db.prepare("SELECT COUNT(*) AS count FROM people").get() as { count: number };
    assert.equal(parentage.count, 2);
    assert.equal(partnerships.count, 1);
    assert.equal(members.count, 2);
    assert.equal(people.count, 3);

    const helen = db.prepare("SELECT name, is_redacted AS isRedacted FROM people WHERE id = 'helen'").get() as {
      name: string;
      isRedacted: number;
    };
    assert.equal(helen.name, "Helen Hart");
    assert.equal(helen.isRedacted, 0);
    db.close();
  });

  it("does not add a second dyad when that pair already has a partnership", () => {
    const db = openDb();
    db.prepare("INSERT INTO people (id, name) VALUES ('a', 'A'), ('b', 'B')").run();
    db.prepare(
      `INSERT INTO partnerships (id, kind, status, start_date, end_date, label, notes)
       VALUES ('custom', 'married', 'active', NULL, NULL, NULL, NULL)`,
    ).run();
    db.prepare("INSERT INTO partnership_members (partnership_id, person_id) VALUES ('custom', 'a')").run();
    db.prepare("INSERT INTO partnership_members (partnership_id, person_id) VALUES ('custom', 'b')").run();
    db.prepare("INSERT INTO partner_links (person_a_id, person_b_id) VALUES ('a', 'b')").run();

    backfillLegacyLinks(db);
    const partnerships = db.prepare("SELECT id FROM partnerships").all() as { id: string }[];
    assert.deepEqual(
      partnerships.map((row) => row.id),
      ["custom"],
    );
    db.close();
  });
});
