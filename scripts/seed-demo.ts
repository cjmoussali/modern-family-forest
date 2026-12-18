import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { backfillLegacyLinks } from "../lib/db/backfill.ts";
import { applyModernDemo } from "../lib/db/demo-fixture.ts";
import { applySchema } from "../lib/db/schema.ts";

const configured = process.env.FAMILY_DB_PATH?.trim();
const dbPath = configured ? path.resolve(configured) : path.join(process.cwd(), "data", "family.db");

fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new Database(dbPath);
db.pragma("foreign_keys = ON");
applySchema(db);
backfillLegacyLinks(db);
const result = applyModernDemo(db);
db.close();

console.log(
  result.inserted
    ? "Inserted the modern family demo alongside existing people."
    : "Demo people are already present. Existing rows were left unchanged.",
);
