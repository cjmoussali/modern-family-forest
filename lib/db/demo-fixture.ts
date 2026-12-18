import type Database from "better-sqlite3";

type DemoPerson = {
  id: string;
  name: string;
  pronouns: string | null;
  isRedacted: boolean;
  birthDate: string | null;
};

type DemoPartnership = {
  id: string;
  kind: "nesting" | "partner" | "married" | "co-parent" | "former";
  status: "active" | "ended" | "unconfirmed";
  startDate: string | null;
  endDate: string | null;
  label: string | null;
  memberIds: string[];
};

type DemoParentage = {
  id: string;
  parentPersonId: string;
  childPersonId: string;
  facet: "genetic" | "gestational" | "legal" | "caregiving" | "step" | "adoptive" | "chosen_kin";
  certainty: "confirmed" | "estimated" | "disputed" | "private";
  visibility: "public" | "restricted";
  note: string | null;
};

const PEOPLE: DemoPerson[] = [
  { id: "demo-marcus", name: "Marcus Hale", pronouns: "he/him", isRedacted: false, birthDate: "1978-02-02" },
  { id: "demo-lea", name: "Lea Okonkwo", pronouns: "she/her", isRedacted: false, birthDate: "1980-06-14" },
  { id: "demo-sam", name: "Sam Adeyemi", pronouns: "he/him", isRedacted: false, birthDate: "1979-11-30" },
  { id: "demo-noah", name: "Noah Okonkwo", pronouns: null, isRedacted: false, birthDate: "2012-04-19" },
  { id: "demo-ari", name: "Ari Chen", pronouns: "they/them", isRedacted: false, birthDate: "1988-01-09" },
  { id: "demo-bo", name: "Bo Alvarez", pronouns: "she/her", isRedacted: false, birthDate: "1990-08-21" },
  { id: "demo-cass", name: "Cass Idris", pronouns: "he/him", isRedacted: false, birthDate: "1987-03-03" },
  { id: "demo-ren", name: "Ren Alvarez", pronouns: null, isRedacted: false, birthDate: "2021-05-12" },
  { id: "demo-jun", name: "Jun Park", pronouns: "she/her", isRedacted: false, birthDate: "1986-12-01" },
  { id: "demo-kim", name: "Kim Rossi", pronouns: "they/them", isRedacted: false, birthDate: "1985-07-17" },
  { id: "demo-donor", name: "Donor (undisclosed)", pronouns: null, isRedacted: true, birthDate: null },
  {
    id: "demo-carrier",
    name: "Gestational carrier (private)",
    pronouns: null,
    isRedacted: true,
    birthDate: null,
  },
  { id: "demo-sable", name: "Sable Park", pronouns: null, isRedacted: false, birthDate: "2024-09-02" },
];

const PARTNERSHIPS: DemoPartnership[] = [
  {
    id: "demo-union-lea-marcus",
    kind: "married",
    status: "ended",
    startDate: "2008-06-01",
    endDate: "2016-03-01",
    label: null,
    memberIds: ["demo-lea", "demo-marcus"],
  },
  {
    id: "demo-union-lea-sam",
    kind: "married",
    status: "active",
    startDate: "2018-09-15",
    endDate: null,
    label: null,
    memberIds: ["demo-lea", "demo-sam"],
  },
  {
    id: "demo-union-triad",
    kind: "nesting",
    status: "active",
    startDate: "2016-01-01",
    endDate: null,
    label: "Home",
    memberIds: ["demo-ari", "demo-bo", "demo-cass"],
  },
  {
    id: "demo-union-ari-bo",
    kind: "married",
    status: "active",
    startDate: "2019-04-20",
    endDate: null,
    label: null,
    memberIds: ["demo-ari", "demo-bo"],
  },
  {
    id: "demo-union-jun-kim",
    kind: "married",
    status: "active",
    startDate: "2014-10-10",
    endDate: null,
    label: null,
    memberIds: ["demo-jun", "demo-kim"],
  },
];

const PARENTAGE: DemoParentage[] = [
  link("demo-marcus", "demo-noah", "legal"),
  link("demo-marcus", "demo-noah", "genetic"),
  link("demo-lea", "demo-noah", "legal"),
  link("demo-lea", "demo-noah", "genetic"),
  link("demo-lea", "demo-noah", "caregiving"),
  link("demo-sam", "demo-noah", "step"),
  link("demo-sam", "demo-noah", "caregiving"),
  link("demo-ari", "demo-ren", "genetic"),
  link("demo-ari", "demo-ren", "caregiving"),
  link("demo-bo", "demo-ren", "genetic"),
  link("demo-bo", "demo-ren", "caregiving"),
  link("demo-cass", "demo-ren", "legal"),
  link("demo-cass", "demo-ren", "caregiving"),
  link("demo-jun", "demo-sable", "legal"),
  link("demo-jun", "demo-sable", "caregiving"),
  link("demo-jun", "demo-sable", "genetic"),
  link("demo-kim", "demo-sable", "legal"),
  link("demo-kim", "demo-sable", "caregiving"),
  {
    id: "demo-parent:demo-donor:demo-sable:genetic",
    parentPersonId: "demo-donor",
    childPersonId: "demo-sable",
    facet: "genetic",
    certainty: "private",
    visibility: "restricted",
    note: null,
  },
  {
    id: "demo-parent:demo-carrier:demo-sable:gestational",
    parentPersonId: "demo-carrier",
    childPersonId: "demo-sable",
    facet: "gestational",
    certainty: "confirmed",
    visibility: "restricted",
    note: "Gestational carrier",
  },
];

function link(
  parentPersonId: string,
  childPersonId: string,
  facet: DemoParentage["facet"],
): DemoParentage {
  return {
    id: `demo-parent:${parentPersonId}:${childPersonId}:${facet}`,
    parentPersonId,
    childPersonId,
    facet,
    certainty: "confirmed",
    visibility: "public",
    note: null,
  };
}

export function applyModernDemo(db: Database.Database): { inserted: boolean } {
  const marker = db.prepare("SELECT 1 AS ok FROM people WHERE id = ?").get("demo-lea");
  if (marker) return { inserted: false };

  const insertPerson = db.prepare(`
    INSERT INTO people (
      id, name, pronouns, is_redacted, birth_date, death_date, birth_place, death_place, thumbnail_url
    ) VALUES (
      @id, @name, @pronouns, @isRedacted, @birthDate, NULL, NULL, NULL, NULL
    )
  `);
  const insertPartnership = db.prepare(`
    INSERT INTO partnerships (id, kind, status, start_date, end_date, label, notes)
    VALUES (@id, @kind, @status, @startDate, @endDate, @label, NULL)
  `);
  const insertMember = db.prepare(
    "INSERT INTO partnership_members (partnership_id, person_id) VALUES (?, ?)",
  );
  const insertParentage = db.prepare(`
    INSERT INTO parentage_links (
      id, parent_person_id, child_person_id, facet, certainty, visibility, note
    ) VALUES (
      @id, @parentPersonId, @childPersonId, @facet, @certainty, @visibility, @note
    )
  `);

  const write = db.transaction(() => {
    for (const person of PEOPLE) {
      insertPerson.run({
        id: person.id,
        name: person.name,
        pronouns: person.pronouns,
        isRedacted: person.isRedacted ? 1 : 0,
        birthDate: person.birthDate,
      });
    }
    for (const partnership of PARTNERSHIPS) {
      insertPartnership.run(partnership);
      for (const memberId of partnership.memberIds) insertMember.run(partnership.id, memberId);
    }
    for (const parentage of PARENTAGE) insertParentage.run(parentage);
  });
  write();
  return { inserted: true };
}
