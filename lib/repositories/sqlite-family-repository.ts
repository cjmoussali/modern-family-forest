import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import type { ParentageInput, ParentageLink, Partnership, PartnershipInput, PersonInput, PersonNode } from "@/types/family";
import type { FamilyTreeData } from "@/types/family";
import {
  type FamilyRepository,
  InvalidPersonError,
  PersonNotFoundError,
} from "@/lib/repositories/family-repository";
import { readFamilySnapshot } from "@/lib/repositories/sqlite-read";
import {
  createParentageLink,
  createPartnership,
  deleteEmptyPartnerships,
  deleteParentageLink,
  deletePartnership,
  syncLegacyPartners,
  syncLegalParents,
  updateParentageLink,
  updatePartnership,
} from "@/lib/repositories/sqlite-kinship";

export class SqliteFamilyRepository implements FamilyRepository {
  constructor(private readonly db: Database.Database) {}

  listPeople(): PersonNode[] {
    return readFamilySnapshot(this.db).people;
  }

  getSnapshot(): FamilyTreeData {
    return readFamilySnapshot(this.db);
  }

  getPerson(id: string): PersonNode | null {
    return this.listPeople().find((person) => person.id === id) ?? null;
  }

  createPerson(input: PersonInput): PersonNode {
    const id = randomUUID();
    this.writePerson(id, input, true);
    const created = this.getPerson(id);
    if (!created) throw new Error("The new person could not be read back.");
    return created;
  }

  updatePerson(id: string, input: PersonInput): PersonNode {
    this.writePerson(id, input, false);
    const updated = this.getPerson(id);
    if (!updated) throw new PersonNotFoundError(id);
    return updated;
  }

  deletePerson(id: string): void {
    const run = this.db.transaction(() => {
      const result = this.db.prepare("DELETE FROM people WHERE id = ?").run(id);
      if (result.changes === 0) throw new PersonNotFoundError(id);
      deleteEmptyPartnerships(this.db);
    });
    run();
  }

  createPartnership(input: PartnershipInput): Partnership {
    return createPartnership(this.db, input);
  }

  updatePartnership(id: string, input: PartnershipInput): Partnership {
    return updatePartnership(this.db, id, input);
  }

  deletePartnership(id: string): void {
    deletePartnership(this.db, id);
  }

  createParentageLink(input: ParentageInput): ParentageLink {
    return createParentageLink(this.db, input);
  }

  updateParentageLink(id: string, input: ParentageInput): ParentageLink {
    return updateParentageLink(this.db, id, input);
  }

  deleteParentageLink(id: string): void {
    deleteParentageLink(this.db, id);
  }

  private writePerson(personId: string, input: PersonInput, creating: boolean): void {
    const run = this.db.transaction(() => {
      const name = input.name.trim();
      if (!name) throw new InvalidPersonError("Name is required.");

      const parentIds = input.parentIds === undefined ? undefined : uniqueIds(input.parentIds);
      const partnerIds = input.partnerIds === undefined ? undefined : uniqueIds(input.partnerIds);
      if (parentIds?.includes(personId) || partnerIds?.includes(personId)) {
        throw new InvalidPersonError("A person cannot be their own parent or partner.");
      }
      if (parentIds && partnerIds && parentIds.some((id) => partnerIds.includes(id))) {
        throw new InvalidPersonError("A person cannot be both a parent and a partner.");
      }
      assertPeople(this.db, [...(parentIds ?? []), ...(partnerIds ?? [])]);

      let pronouns = cleanPronouns(input.pronouns);
      let isRedacted = input.isRedacted ?? false;
      if (!creating) {
        const existing = this.db
          .prepare("SELECT pronouns, is_redacted AS isRedacted FROM people WHERE id = ?")
          .get(personId) as { pronouns: string | null; isRedacted: number } | undefined;
        if (!existing) throw new PersonNotFoundError(personId);
        if (input.pronouns === undefined) pronouns = existing.pronouns;
        if (input.isRedacted === undefined) isRedacted = Number(existing.isRedacted) === 1;
      }

      const record = {
        id: personId,
        name,
        pronouns,
        isRedacted: isRedacted ? 1 : 0,
        birthDate: input.birthDate,
        deathDate: input.deathDate,
        birthPlace: input.birthPlace,
        deathPlace: input.deathPlace,
        thumbnailUrl: input.thumbnailUrl,
      };

      if (creating) {
        this.db
          .prepare(
            `INSERT INTO people (
              id, name, pronouns, is_redacted, birth_date, death_date, birth_place, death_place, thumbnail_url
            ) VALUES (
              @id, @name, @pronouns, @isRedacted, @birthDate, @deathDate, @birthPlace, @deathPlace, @thumbnailUrl
            )`,
          )
          .run(record);
      } else {
        this.db
          .prepare(
            `UPDATE people
             SET name = @name,
                 pronouns = @pronouns,
                 is_redacted = @isRedacted,
                 birth_date = @birthDate,
                 death_date = @deathDate,
                 birth_place = @birthPlace,
                 death_place = @deathPlace,
                 thumbnail_url = @thumbnailUrl
             WHERE id = @id`,
          )
          .run(record);
      }

      if (parentIds) syncLegalParents(this.db, personId, parentIds);
      if (partnerIds) syncLegacyPartners(this.db, personId, partnerIds);
    });
    run();
  }
}

function uniqueIds(ids: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of ids) {
    const trimmed = id.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

function cleanPronouns(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed || null;
}

function assertPeople(db: Database.Database, ids: string[]): void {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return;
  const placeholders = unique.map(() => "?").join(", ");
  const rows = db.prepare(`SELECT id FROM people WHERE id IN (${placeholders})`).all(...unique) as {
    id: string;
  }[];
  const found = new Set(rows.map((row) => row.id));
  const missing = unique.find((id) => !found.has(id));
  if (missing) throw new InvalidPersonError(`Unknown person id: ${missing}`);
}
