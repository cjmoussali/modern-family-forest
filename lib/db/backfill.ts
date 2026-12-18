import type Database from "better-sqlite3";

type ParentRow = { parent_id: string; child_id: string };
type PartnerRow = { person_a_id: string; person_b_id: string };

export function backfillLegacyLinks(db: Database.Database): void {
  const known = new Set(
    (db.prepare("SELECT id FROM people").all() as { id: string }[]).map((row) => row.id),
  );
  const parentLinks = db.prepare("SELECT parent_id, child_id FROM parent_links").all() as ParentRow[];
  const partnerLinks = db
    .prepare("SELECT person_a_id, person_b_id FROM partner_links")
    .all() as PartnerRow[];

  const insertParent = db.prepare(`
    INSERT INTO parentage_links (
      id, parent_person_id, child_person_id, facet, certainty, visibility, note
    )
    SELECT ?, ?, ?, 'legal', 'confirmed', 'public', NULL
    WHERE NOT EXISTS (
      SELECT 1 FROM parentage_links
      WHERE parent_person_id = ? AND child_person_id = ? AND facet = 'legal'
    )
  `);
  const findDyad = db.prepare(`
    SELECT p.id AS id
    FROM partnerships p
    WHERE (SELECT COUNT(*) FROM partnership_members m WHERE m.partnership_id = p.id) = 2
      AND EXISTS (
        SELECT 1 FROM partnership_members m
        WHERE m.partnership_id = p.id AND m.person_id = ?
      )
      AND EXISTS (
        SELECT 1 FROM partnership_members m
        WHERE m.partnership_id = p.id AND m.person_id = ?
      )
  `);
  const insertPartnership = db.prepare(`
    INSERT OR IGNORE INTO partnerships (
      id, kind, status, start_date, end_date, label, notes
    ) VALUES (?, 'partner', 'active', NULL, NULL, NULL, NULL)
  `);
  const insertMember = db.prepare(
    "INSERT OR IGNORE INTO partnership_members (partnership_id, person_id) VALUES (?, ?)",
  );

  const write = db.transaction(() => {
    for (const link of parentLinks) {
      if (!known.has(link.parent_id) || !known.has(link.child_id)) continue;
      if (link.parent_id === link.child_id) continue;
      insertParent.run(
        `legacy-parent:${link.parent_id}:${link.child_id}`,
        link.parent_id,
        link.child_id,
        link.parent_id,
        link.child_id,
      );
    }

    for (const link of partnerLinks) {
      if (!known.has(link.person_a_id) || !known.has(link.person_b_id)) continue;
      if (link.person_a_id === link.person_b_id) continue;
      const [left, right] =
        link.person_a_id < link.person_b_id
          ? [link.person_a_id, link.person_b_id]
          : [link.person_b_id, link.person_a_id];
      if (findDyad.get(left, right)) continue;
      const id = `legacy-partner:${left}:${right}`;
      insertPartnership.run(id);
      insertMember.run(id, left);
      insertMember.run(id, right);
    }
  });

  write();
}
