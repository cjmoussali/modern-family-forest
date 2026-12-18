import type Database from "better-sqlite3";

type SeedPerson = {
  id: string;
  name: string;
  birthDate: string | null;
  deathDate: string | null;
  birthPlace: string | null;
  deathPlace: string | null;
  parentIds: string[];
  partnerIds: string[];
};

const SEED_PEOPLE: SeedPerson[] = [
  {
    id: "helen",
    name: "Helen Hart",
    birthDate: "1934-04-12",
    deathDate: "2019-11-02",
    birthPlace: "Cork, Ireland",
    deathPlace: "Boston, MA",
    parentIds: [],
    partnerIds: ["thomas"],
  },
  {
    id: "thomas",
    name: "Thomas Hart",
    birthDate: "1931-08-03",
    deathDate: "2016-01-19",
    birthPlace: "Galway, Ireland",
    deathPlace: "Boston, MA",
    parentIds: [],
    partnerIds: ["helen"],
  },
  {
    id: "claire",
    name: "Claire Hart",
    birthDate: "1958-02-14",
    deathDate: null,
    birthPlace: "Boston, MA",
    deathPlace: null,
    parentIds: ["helen", "thomas"],
    partnerIds: ["omar"],
  },
  {
    id: "omar",
    name: "Omar Rahman",
    birthDate: "1956-09-09",
    deathDate: null,
    birthPlace: "Cairo, Egypt",
    deathPlace: null,
    parentIds: [],
    partnerIds: ["claire"],
  },
  {
    id: "daniel",
    name: "Daniel Hart",
    birthDate: "1962-06-30",
    deathDate: null,
    birthPlace: "Boston, MA",
    deathPlace: null,
    parentIds: ["helen", "thomas"],
    partnerIds: ["priya"],
  },
  {
    id: "priya",
    name: "Priya Shah",
    birthDate: "1965-05-18",
    deathDate: null,
    birthPlace: "Mumbai, India",
    deathPlace: null,
    parentIds: [],
    partnerIds: ["daniel"],
  },
  {
    id: "maya",
    name: "Maya Rahman",
    birthDate: "1984-03-22",
    deathDate: null,
    birthPlace: "Boston, MA",
    deathPlace: null,
    parentIds: ["claire", "omar"],
    partnerIds: ["eli"],
  },
  {
    id: "jonah",
    name: "Jonah Rahman",
    birthDate: "1987-12-01",
    deathDate: null,
    birthPlace: "Boston, MA",
    deathPlace: null,
    parentIds: ["claire", "omar"],
    partnerIds: [],
  },
  {
    id: "eli",
    name: "Eli Navarro",
    birthDate: "1983-01-11",
    deathDate: null,
    birthPlace: "Santa Fe, NM",
    deathPlace: null,
    parentIds: [],
    partnerIds: ["maya"],
  },
  {
    id: "anika",
    name: "Anika Hart",
    birthDate: "1994-07-07",
    deathDate: null,
    birthPlace: "Cambridge, MA",
    deathPlace: null,
    parentIds: ["daniel", "priya"],
    partnerIds: [],
  },
  {
    id: "sofia",
    name: "Sofia Navarro",
    birthDate: "2015-10-04",
    deathDate: null,
    birthPlace: "Cambridge, MA",
    deathPlace: null,
    parentIds: ["maya", "eli"],
    partnerIds: [],
  },
];

export function seedIfEmpty(db: Database.Database): void {
  const row = db.prepare("SELECT COUNT(*) AS count FROM people").get() as { count: number };
  if (row.count > 0) return;

  const insertPerson = db.prepare(`
    INSERT INTO people (
      id, name, birth_date, death_date, birth_place, death_place, thumbnail_url
    ) VALUES (
      @id, @name, @birthDate, @deathDate, @birthPlace, @deathPlace, NULL
    )
  `);
  const insertParent = db.prepare(
    "INSERT INTO parent_links (parent_id, child_id) VALUES (?, ?)",
  );
  const insertPartner = db.prepare(
    "INSERT OR IGNORE INTO partner_links (person_a_id, person_b_id) VALUES (?, ?)",
  );

  const write = db.transaction(() => {
    for (const person of SEED_PEOPLE) {
      insertPerson.run(person);
    }
    for (const person of SEED_PEOPLE) {
      for (const parentId of person.parentIds) {
        insertParent.run(parentId, person.id);
      }
      for (const partnerId of person.partnerIds) {
        if (person.id === partnerId) continue;
        const pair = person.id < partnerId ? [person.id, partnerId] : [partnerId, person.id];
        insertPartner.run(pair[0], pair[1]);
      }
    }
  });

  write();
}
