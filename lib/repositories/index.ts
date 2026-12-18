import { backfillLegacyLinks } from "@/lib/db/backfill";
import { seedIfEmpty } from "@/lib/db/seed";
import { getDb } from "@/lib/db/sqlite";
import type { FamilyRepository } from "@/lib/repositories/family-repository";
import { SqliteFamilyRepository } from "@/lib/repositories/sqlite-family-repository";

let repository: FamilyRepository | undefined;

export function getFamilyRepository(): FamilyRepository {
  if (!repository) {
    const db = getDb();
    seedIfEmpty(db);
    backfillLegacyLinks(db);
    repository = new SqliteFamilyRepository(db);
  }
  return repository;
}
