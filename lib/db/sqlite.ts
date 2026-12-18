import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { applySchema } from "@/lib/db/schema";

type DbGlobal = typeof globalThis & {
  __familyForestDb?: Database.Database;
};

const globalForDb = globalThis as DbGlobal;

export function getDatabasePath(): string {
  const configured = process.env.FAMILY_DB_PATH?.trim();
  if (configured) return path.resolve(configured);
  return path.join(process.cwd(), "data", "family.db");
}

export function getDb(): Database.Database {
  if (globalForDb.__familyForestDb) return globalForDb.__familyForestDb;

  const dbPath = getDatabasePath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new Database(dbPath);
  db.pragma("foreign_keys = ON");
  try {
    db.pragma("journal_mode = WAL");
  } catch {
    // Some filesystems cannot use WAL. The default journal mode still persists writes.
  }
  applySchema(db);

  globalForDb.__familyForestDb = db;
  return db;
}
