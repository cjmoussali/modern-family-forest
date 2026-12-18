import type Database from "better-sqlite3";
import type {
  Certainty,
  FamilyTreeData,
  ParentageFacet,
  ParentageLink,
  Partnership,
  PartnershipKind,
  PartnershipStatus,
  PersonNode,
  Visibility,
} from "@/types/family";

type PersonRow = {
  id: string;
  name: string;
  pronouns: string | null;
  is_redacted: number;
  birth_date: string | null;
  death_date: string | null;
  birth_place: string | null;
  death_place: string | null;
  thumbnail_url: string | null;
};

type ParentLinkRow = { parent_id: string; child_id: string };
type PartnerLinkRow = { person_a_id: string; person_b_id: string };
type ParentageRow = {
  id: string;
  parent_person_id: string;
  child_person_id: string;
  facet: ParentageFacet;
  certainty: Certainty;
  visibility: Visibility;
  note: string | null;
};
type PartnershipRow = {
  id: string;
  kind: PartnershipKind;
  status: PartnershipStatus;
  start_date: string | null;
  end_date: string | null;
  label: string | null;
  notes: string | null;
};
type MemberRow = { partnership_id: string; person_id: string };

export function readFamilySnapshot(db: Database.Database): FamilyTreeData {
  const people = db
    .prepare(
      `SELECT id, name, pronouns, is_redacted, birth_date, death_date, birth_place, death_place, thumbnail_url
       FROM people
       ORDER BY name COLLATE NOCASE, id`,
    )
    .all() as PersonRow[];
  const known = new Set(people.map((person) => person.id));
  const names = new Map(people.map((person) => [person.id, person.name]));
  const parents = new Map<string, string[]>();
  const partners = new Map<string, string[]>();

  const parentLinks = db.prepare("SELECT parent_id, child_id FROM parent_links").all() as ParentLinkRow[];
  for (const link of parentLinks) {
    if (!known.has(link.parent_id) || !known.has(link.child_id)) continue;
    pushId(parents, link.child_id, link.parent_id);
  }

  const parentageRows = db
    .prepare(
      `SELECT id, parent_person_id, child_person_id, facet, certainty, visibility, note
       FROM parentage_links
       ORDER BY id`,
    )
    .all() as ParentageRow[];
  const parentageLinks: ParentageLink[] = [];
  for (const row of parentageRows) {
    if (!known.has(row.parent_person_id) || !known.has(row.child_person_id)) continue;
    if (row.parent_person_id === row.child_person_id) continue;
    parentageLinks.push({
      id: row.id,
      parentPersonId: row.parent_person_id,
      childPersonId: row.child_person_id,
      facet: row.facet,
      certainty: row.certainty,
      visibility: row.visibility,
      note: row.note,
    });
    pushId(parents, row.child_person_id, row.parent_person_id);
  }

  const partnerLinks = db
    .prepare("SELECT person_a_id, person_b_id FROM partner_links")
    .all() as PartnerLinkRow[];
  for (const link of partnerLinks) {
    if (!known.has(link.person_a_id) || !known.has(link.person_b_id)) continue;
    pushId(partners, link.person_a_id, link.person_b_id);
    pushId(partners, link.person_b_id, link.person_a_id);
  }

  const partnershipRows = db
    .prepare(
      `SELECT id, kind, status, start_date, end_date, label, notes
       FROM partnerships
       ORDER BY id`,
    )
    .all() as PartnershipRow[];
  const memberRows = db
    .prepare("SELECT partnership_id, person_id FROM partnership_members")
    .all() as MemberRow[];
  const members = new Map<string, string[]>();
  for (const row of memberRows) {
    if (!known.has(row.person_id)) continue;
    pushId(members, row.partnership_id, row.person_id);
  }

  const partnerships: Partnership[] = [];
  for (const row of partnershipRows) {
    const memberIds = (members.get(row.id) ?? []).sort((a, b) =>
      (names.get(a) ?? a).localeCompare(names.get(b) ?? b),
    );
    if (memberIds.length < 2) continue;
    partnerships.push({
      id: row.id,
      kind: row.kind,
      status: row.status,
      startDate: row.start_date,
      endDate: row.end_date,
      label: row.label,
      notes: row.notes,
      memberIds,
    });
    for (const memberId of memberIds) {
      for (const otherId of memberIds) pushId(partners, memberId, otherId);
    }
  }

  for (const list of parents.values()) list.sort();
  for (const list of partners.values()) list.sort();

  const personNodes: PersonNode[] = people.map((row) => ({
    id: row.id,
    name: row.name,
    pronouns: row.pronouns,
    isRedacted: Number(row.is_redacted) === 1,
    birthDate: row.birth_date,
    deathDate: row.death_date,
    birthPlace: row.birth_place,
    deathPlace: row.death_place,
    thumbnailUrl: row.thumbnail_url,
    parentIds: parents.get(row.id) ?? [],
    partnerIds: partners.get(row.id) ?? [],
  }));

  return { people: personNodes, partnerships, parentageLinks };
}

function pushId(map: Map<string, string[]>, key: string, value: string): void {
  if (!key || !value || key === value) return;
  const list = map.get(key);
  if (!list) {
    map.set(key, [value]);
    return;
  }
  if (!list.includes(value)) list.push(value);
}
