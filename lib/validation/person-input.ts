import type { PersonInput } from "@/types/family";

const NAME_MAX = 120;
const PLACE_MAX = 160;
const URL_MAX = 500;
const PRONOUNS_MAX = 40;
const LINK_MAX = 40;

export type ParseResult = { ok: true; value: PersonInput } | { ok: false; error: string };

export function parsePersonInput(body: unknown, selfId?: string): ParseResult {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Expected a JSON object." };
  }

  const record = body as Record<string, unknown>;
  const name = readName(record.name);
  if (typeof name !== "string") return name;

  const pronouns = readPronouns(record);
  if (typeof pronouns !== "string" && pronouns !== null && pronouns !== undefined) return pronouns;
  const isRedacted = readRedacted(record);
  if (typeof isRedacted !== "boolean" && isRedacted !== undefined) return isRedacted;

  const birthDate = readDate(record.birthDate, "birthDate");
  if (!birthDate.ok) return birthDate;
  const deathDate = readDate(record.deathDate, "deathDate");
  if (!deathDate.ok) return deathDate;
  if (birthDate.value && deathDate.value && deathDate.value < birthDate.value) {
    return { ok: false, error: "deathDate cannot be earlier than birthDate." };
  }

  const birthPlace = readOptionalText(record.birthPlace, "birthPlace", PLACE_MAX);
  if (!birthPlace.ok) return birthPlace;
  const deathPlace = readOptionalText(record.deathPlace, "deathPlace", PLACE_MAX);
  if (!deathPlace.ok) return deathPlace;
  const thumbnailUrl = readOptionalText(record.thumbnailUrl, "thumbnailUrl", URL_MAX);
  if (!thumbnailUrl.ok) return thumbnailUrl;

  const parentIds = readOptionalIdList(record, "parentIds");
  if (!parentIds.ok) return parentIds;
  const partnerIds = readOptionalIdList(record, "partnerIds");
  if (!partnerIds.ok) return partnerIds;

  if (selfId && (parentIds.value?.includes(selfId) || partnerIds.value?.includes(selfId))) {
    return { ok: false, error: "A person cannot be their own parent or partner." };
  }
  if (parentIds.value && partnerIds.value && parentIds.value.some((id) => partnerIds.value?.includes(id))) {
    return { ok: false, error: "A person cannot be both a parent and a partner." };
  }

  return {
    ok: true,
    value: {
      name,
      ...(pronouns !== undefined ? { pronouns } : {}),
      ...(isRedacted !== undefined ? { isRedacted } : {}),
      birthDate: birthDate.value,
      deathDate: deathDate.value,
      birthPlace: birthPlace.value,
      deathPlace: deathPlace.value,
      thumbnailUrl: thumbnailUrl.value,
      ...(parentIds.value !== undefined ? { parentIds: parentIds.value } : {}),
      ...(partnerIds.value !== undefined ? { partnerIds: partnerIds.value } : {}),
    },
  };
}

function readName(value: unknown): string | ParseResult {
  if (typeof value !== "string") return { ok: false, error: "name is required." };
  const name = value.trim();
  if (!name) return { ok: false, error: "name is required." };
  if (name.length > NAME_MAX) {
    return { ok: false, error: `name must be ${NAME_MAX} characters or fewer.` };
  }
  return name;
}

function readPronouns(record: Record<string, unknown>): string | null | undefined | ParseResult {
  if (!("pronouns" in record)) return undefined;
  const parsed = readOptionalText(record.pronouns, "pronouns", PRONOUNS_MAX);
  if (!parsed.ok) return parsed;
  return parsed.value;
}

function readRedacted(record: Record<string, unknown>): boolean | undefined | ParseResult {
  if (!("isRedacted" in record)) return undefined;
  if (typeof record.isRedacted !== "boolean") {
    return { ok: false, error: "isRedacted must be a boolean." };
  }
  return record.isRedacted;
}

function readOptionalIdList(
  record: Record<string, unknown>,
  field: "parentIds" | "partnerIds",
): { ok: true; value: string[] | undefined } | { ok: false; error: string } {
  if (!(field in record)) return { ok: true, value: undefined };
  return readIdList(record[field], field);
}

function readDate(
  value: unknown,
  field: string,
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (value === null || value === undefined || value === "") return { ok: true, value: null };
  if (typeof value !== "string" || !isIsoDate(value)) {
    return { ok: false, error: `${field} must be an ISO date (YYYY-MM-DD) or null.` };
  }
  return { ok: true, value };
}

function readOptionalText(
  value: unknown,
  field: string,
  max: number,
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (value === null || value === undefined || value === "") return { ok: true, value: null };
  if (typeof value !== "string") return { ok: false, error: `${field} must be a string or null.` };
  const text = value.trim();
  if (!text) return { ok: true, value: null };
  if (text.length > max) return { ok: false, error: `${field} must be ${max} characters or fewer.` };
  return { ok: true, value: text };
}

function readIdList(
  value: unknown,
  field: string,
): { ok: true; value: string[] } | { ok: false; error: string } {
  if (!Array.isArray(value)) return { ok: false, error: `${field} must be an array of ids.` };
  if (value.length > LINK_MAX) {
    return { ok: false, error: `${field} can include at most ${LINK_MAX} people.` };
  }
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string" || !item.trim()) {
      return { ok: false, error: `${field} must contain only non-empty strings.` };
    }
    const id = item.trim();
    if (seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return { ok: true, value: ids };
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}
