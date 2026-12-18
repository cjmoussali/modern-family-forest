import type Database from "better-sqlite3";

const BASELINE_SQL = `
CREATE TABLE IF NOT EXISTS people (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  birth_date TEXT,
  death_date TEXT,
  birth_place TEXT,
  death_place TEXT,
  thumbnail_url TEXT
);

CREATE TABLE IF NOT EXISTS parent_links (
  parent_id TEXT NOT NULL,
  child_id TEXT NOT NULL,
  PRIMARY KEY (parent_id, child_id),
  FOREIGN KEY (parent_id) REFERENCES people(id) ON DELETE CASCADE,
  FOREIGN KEY (child_id) REFERENCES people(id) ON DELETE CASCADE,
  CHECK (parent_id <> child_id)
);

CREATE TABLE IF NOT EXISTS partner_links (
  person_a_id TEXT NOT NULL,
  person_b_id TEXT NOT NULL,
  PRIMARY KEY (person_a_id, person_b_id),
  FOREIGN KEY (person_a_id) REFERENCES people(id) ON DELETE CASCADE,
  FOREIGN KEY (person_b_id) REFERENCES people(id) ON DELETE CASCADE,
  CHECK (person_a_id < person_b_id)
);

CREATE INDEX IF NOT EXISTS idx_parent_links_child ON parent_links(child_id);
CREATE INDEX IF NOT EXISTS idx_partner_links_b ON partner_links(person_b_id);

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`;

const KINSHIP_SQL = `
CREATE TABLE IF NOT EXISTS partnerships (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('nesting', 'partner', 'married', 'co-parent', 'former')),
  status TEXT NOT NULL CHECK (status IN ('active', 'ended', 'unconfirmed')),
  start_date TEXT,
  end_date TEXT,
  label TEXT,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS partnership_members (
  partnership_id TEXT NOT NULL,
  person_id TEXT NOT NULL,
  PRIMARY KEY (partnership_id, person_id),
  FOREIGN KEY (partnership_id) REFERENCES partnerships(id) ON DELETE CASCADE,
  FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS parentage_links (
  id TEXT PRIMARY KEY,
  parent_person_id TEXT NOT NULL,
  child_person_id TEXT NOT NULL,
  facet TEXT NOT NULL CHECK (
    facet IN ('genetic', 'gestational', 'legal', 'caregiving', 'step', 'adoptive', 'chosen_kin')
  ),
  certainty TEXT NOT NULL CHECK (certainty IN ('confirmed', 'estimated', 'disputed', 'private')),
  visibility TEXT NOT NULL CHECK (visibility IN ('public', 'restricted')),
  note TEXT,
  FOREIGN KEY (parent_person_id) REFERENCES people(id) ON DELETE CASCADE,
  FOREIGN KEY (child_person_id) REFERENCES people(id) ON DELETE CASCADE,
  CHECK (parent_person_id <> child_person_id),
  UNIQUE (parent_person_id, child_person_id, facet)
);

CREATE INDEX IF NOT EXISTS idx_parentage_child ON parentage_links(child_person_id);
CREATE INDEX IF NOT EXISTS idx_parentage_parent ON parentage_links(parent_person_id);
CREATE INDEX IF NOT EXISTS idx_partnership_members_person ON partnership_members(person_id);
`;

type Migration = {
  version: number;
  up: (db: Database.Database) => void;
};

const MIGRATIONS: Migration[] = [
  {
    version: 1,
    up(db) {
      const columns = new Set(columnNames(db, "people"));
      if (!columns.has("pronouns")) db.exec("ALTER TABLE people ADD COLUMN pronouns TEXT");
      if (!columns.has("is_redacted")) {
        db.exec("ALTER TABLE people ADD COLUMN is_redacted INTEGER NOT NULL DEFAULT 0");
      }
    },
  },
  {
    version: 2,
    up(db) {
      db.exec(KINSHIP_SQL);
    },
  },
];

export function applySchema(db: Database.Database): void {
  db.pragma("foreign_keys = ON");
  db.exec(BASELINE_SQL);
  const current = db.prepare("SELECT COALESCE(MAX(version), 0) AS version FROM schema_migrations").get() as {
    version: number;
  };
  const migrate = db.transaction(() => {
    const insert = db.prepare("INSERT INTO schema_migrations (version) VALUES (?)");
    for (const migration of MIGRATIONS) {
      if (migration.version <= current.version) continue;
      migration.up(db);
      insert.run(migration.version);
    }
  });
  migrate();
}

function columnNames(db: Database.Database, table: string): string[] {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  return rows.map((row) => row.name);
}
