import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import type { ParentageInput, ParentageLink, Partnership, PartnershipInput } from "@/types/family";
import { InvalidKinshipError, KinshipNotFoundError } from "@/lib/repositories/family-repository";
import { readFamilySnapshot } from "@/lib/repositories/sqlite-read";

export function createPartnership(db: Database.Database, input: PartnershipInput): Partnership {
  const id = randomUUID();
  const run = db.transaction(() => {
    assertMembers(db, input.memberIds);
    insertPartnership(db, id, input);
  });
  run();
  return requirePartnership(db, id);
}

export function updatePartnership(db: Database.Database, id: string, input: PartnershipInput): Partnership {
  const run = db.transaction(() => {
    const existing = db.prepare("SELECT 1 AS ok FROM partnerships WHERE id = ?").get(id);
    if (!existing) throw new KinshipNotFoundError("partnership", id);
    assertMembers(db, input.memberIds);
    db.prepare(
      `UPDATE partnerships
       SET kind = ?, status = ?, start_date = ?, end_date = ?, label = ?, notes = ?
       WHERE id = ?`,
    ).run(input.kind, input.status, input.startDate, input.endDate, input.label, input.notes, id);
    replaceMembers(db, id, input.memberIds);
  });
  run();
  return requirePartnership(db, id);
}

export function deletePartnership(db: Database.Database, id: string): void {
  const result = db.prepare("DELETE FROM partnerships WHERE id = ?").run(id);
  if (result.changes === 0) throw new KinshipNotFoundError("partnership", id);
}

export function createParentageLink(db: Database.Database, input: ParentageInput): ParentageLink {
  const id = randomUUID();
  const run = db.transaction(() => {
    assertParentage(db, input, null);
    insertParentage(db, id, input);
  });
  run();
  return requireParentage(db, id);
}

export function updateParentageLink(
  db: Database.Database,
  id: string,
  input: ParentageInput,
): ParentageLink {
  const run = db.transaction(() => {
    const existing = db.prepare("SELECT 1 AS ok FROM parentage_links WHERE id = ?").get(id);
    if (!existing) throw new KinshipNotFoundError("parentage", id);
    assertParentage(db, input, id);
    db.prepare(
      `UPDATE parentage_links
       SET parent_person_id = ?, child_person_id = ?, facet = ?, certainty = ?, visibility = ?, note = ?
       WHERE id = ?`,
    ).run(
      input.parentPersonId,
      input.childPersonId,
      input.facet,
      input.certainty,
      input.visibility,
      input.note,
      id,
    );
  });
  run();
  return requireParentage(db, id);
}

export function deleteParentageLink(db: Database.Database, id: string): void {
  const result = db.prepare("DELETE FROM parentage_links WHERE id = ?").run(id);
  if (result.changes === 0) throw new KinshipNotFoundError("parentage", id);
}

export function deleteEmptyPartnerships(db: Database.Database): void {
  db.prepare(
    `DELETE FROM partnerships
     WHERE id IN (
       SELECT p.id
       FROM partnerships p
       LEFT JOIN partnership_members m ON m.partnership_id = p.id
       GROUP BY p.id
       HAVING COUNT(m.person_id) < 2
     )`,
  ).run();
}

export function syncLegalParents(db: Database.Database, childId: string, parentIds: string[]): void {
  db.prepare("DELETE FROM parent_links WHERE child_id = ?").run(childId);
  db.prepare("DELETE FROM parentage_links WHERE child_person_id = ? AND facet = 'legal'").run(childId);
  const insertLegacy = db.prepare("INSERT INTO parent_links (parent_id, child_id) VALUES (?, ?)");
  const insertFacet = db.prepare(
    `INSERT INTO parentage_links (
      id, parent_person_id, child_person_id, facet, certainty, visibility, note
    ) VALUES (?, ?, ?, 'legal', 'confirmed', 'public', NULL)`,
  );
  for (const parentId of parentIds) {
    insertLegacy.run(parentId, childId);
    insertFacet.run(`legacy-parent:${parentId}:${childId}`, parentId, childId);
  }
}

export function syncLegacyPartners(db: Database.Database, personId: string, partnerIds: string[]): void {
  db.prepare("DELETE FROM partner_links WHERE person_a_id = ? OR person_b_id = ?").run(personId, personId);
  const insertLink = db.prepare("INSERT INTO partner_links (person_a_id, person_b_id) VALUES (?, ?)");
  const keep = new Set<string>();
  for (const partnerId of partnerIds) {
    const [left, right] = orderedPair(personId, partnerId);
    insertLink.run(left, right);
    keep.add(`legacy-partner:${left}:${right}`);
  }

  const legacy = db
    .prepare(
      `SELECT id FROM partnerships
       WHERE id LIKE 'legacy-partner:%'
         AND id IN (SELECT partnership_id FROM partnership_members WHERE person_id = ?)`,
    )
    .all(personId) as { id: string }[];
  const remove = db.prepare("DELETE FROM partnerships WHERE id = ?");
  for (const row of legacy) {
    if (!keep.has(row.id)) remove.run(row.id);
  }

  const findDyad = db.prepare(`
    SELECT p.id AS id
    FROM partnerships p
    WHERE (SELECT COUNT(*) FROM partnership_members m WHERE m.partnership_id = p.id) = 2
      AND EXISTS (SELECT 1 FROM partnership_members m WHERE m.partnership_id = p.id AND m.person_id = ?)
      AND EXISTS (SELECT 1 FROM partnership_members m WHERE m.partnership_id = p.id AND m.person_id = ?)
  `);
  const insertPartnership = db.prepare(
    `INSERT OR IGNORE INTO partnerships (id, kind, status, start_date, end_date, label, notes)
     VALUES (?, 'partner', 'active', NULL, NULL, NULL, NULL)`,
  );
  const insertMember = db.prepare(
    "INSERT OR IGNORE INTO partnership_members (partnership_id, person_id) VALUES (?, ?)",
  );
  for (const partnerId of partnerIds) {
    const [left, right] = orderedPair(personId, partnerId);
    if (findDyad.get(left, right)) continue;
    const id = `legacy-partner:${left}:${right}`;
    insertPartnership.run(id);
    insertMember.run(id, left);
    insertMember.run(id, right);
  }
}

function insertPartnership(db: Database.Database, id: string, input: PartnershipInput): void {
  db.prepare(
    `INSERT INTO partnerships (id, kind, status, start_date, end_date, label, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, input.kind, input.status, input.startDate, input.endDate, input.label, input.notes);
  replaceMembers(db, id, input.memberIds);
}

function replaceMembers(db: Database.Database, partnershipId: string, memberIds: string[]): void {
  db.prepare("DELETE FROM partnership_members WHERE partnership_id = ?").run(partnershipId);
  const insert = db.prepare(
    "INSERT INTO partnership_members (partnership_id, person_id) VALUES (?, ?)",
  );
  for (const personId of memberIds) insert.run(partnershipId, personId);
}

function insertParentage(db: Database.Database, id: string, input: ParentageInput): void {
  db.prepare(
    `INSERT INTO parentage_links (
      id, parent_person_id, child_person_id, facet, certainty, visibility, note
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.parentPersonId,
    input.childPersonId,
    input.facet,
    input.certainty,
    input.visibility,
    input.note,
  );
}

function assertMembers(db: Database.Database, memberIds: string[]): void {
  if (memberIds.length < 2) {
    throw new InvalidKinshipError("A partnership needs at least two people.");
  }
  assertPeople(db, memberIds);
}

function assertParentage(db: Database.Database, input: ParentageInput, ignoreId: string | null): void {
  if (input.parentPersonId === input.childPersonId) {
    throw new InvalidKinshipError("A person cannot be their own parent.");
  }
  assertPeople(db, [input.parentPersonId, input.childPersonId]);
  const existing = db
    .prepare(
      `SELECT id FROM parentage_links
       WHERE parent_person_id = ? AND child_person_id = ? AND facet = ?`,
    )
    .get(input.parentPersonId, input.childPersonId, input.facet) as { id: string } | undefined;
  if (existing && existing.id !== ignoreId) {
    throw new InvalidKinshipError("An identical parentage link already exists.");
  }
}

function assertPeople(db: Database.Database, ids: string[]): void {
  const unique = [...new Set(ids)];
  const placeholders = unique.map(() => "?").join(", ");
  const rows = db.prepare(`SELECT id FROM people WHERE id IN (${placeholders})`).all(...unique) as {
    id: string;
  }[];
  const found = new Set(rows.map((row) => row.id));
  const missing = unique.find((id) => !found.has(id));
  if (missing) throw new InvalidKinshipError(`Unknown person id: ${missing}`);
}

function requirePartnership(db: Database.Database, id: string): Partnership {
  const partnership = readFamilySnapshot(db).partnerships.find((item) => item.id === id);
  if (!partnership) throw new KinshipNotFoundError("partnership", id);
  return partnership;
}

function requireParentage(db: Database.Database, id: string): ParentageLink {
  const link = readFamilySnapshot(db).parentageLinks.find((item) => item.id === id);
  if (!link) throw new KinshipNotFoundError("parentage", id);
  return link;
}

function orderedPair(left: string, right: string): [string, string] {
  return left < right ? [left, right] : [right, left];
}
