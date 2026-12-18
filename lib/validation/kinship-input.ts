import type { ParentageInput, PartnershipInput } from "@/types/family";
import {
  isCertainty,
  isParentageFacet,
  isPartnershipKind,
  isPartnershipStatus,
  isVisibility,
  parentageFacetOptions,
  partnershipKindOptions,
  partnershipStatusOptions,
} from "@/lib/kinship/roles";

const LABEL_MAX = 80;
const NOTE_MAX = 500;
const MEMBER_MAX = 12;

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function parsePartnershipInput(body: unknown): ParseResult<PartnershipInput> {
  if (!body || typeof body !== "object") return { ok: false, error: "Expected a JSON object." };
  const record = body as Record<string, unknown>;

  const kind = readEnum(record.kind, "kind", isPartnershipKind, partnershipKindOptions().map((item) => item.value));
  if (!kind.ok) return kind;
  const status = readEnum(
    record.status,
    "status",
    isPartnershipStatus,
    partnershipStatusOptions().map((item) => item.value),
  );
  if (!status.ok) return status;

  const startDate = readDate(record.startDate, "startDate");
  if (!startDate.ok) return startDate;
  const endDate = readDate(record.endDate, "endDate");
  if (!endDate.ok) return endDate;
  if (startDate.value && endDate.value && endDate.value < startDate.value) {
    return { ok: false, error: "endDate cannot be earlier than startDate." };
  }

  const label = readOptionalText(record.label, "label", LABEL_MAX);
  if (!label.ok) return label;
  const notes = readOptionalText(record.notes, "notes", NOTE_MAX);
  if (!notes.ok) return notes;
  const memberIds = readIdList(record.memberIds, "memberIds", MEMBER_MAX);
  if (!memberIds.ok) return memberIds;
  if (memberIds.value.length < 2) {
    return { ok: false, error: "A partnership needs at least two people." };
  }

  return {
    ok: true,
    value: {
      kind: kind.value,
      status: status.value,
      startDate: startDate.value,
      endDate: endDate.value,
      label: label.value,
      notes: notes.value,
      memberIds: memberIds.value,
    },
  };
}

export function parseParentageInput(body: unknown): ParseResult<ParentageInput> {
  if (!body || typeof body !== "object") return { ok: false, error: "Expected a JSON object." };
  const record = body as Record<string, unknown>;

  const parentPersonId = readId(record.parentPersonId, "parentPersonId");
  if (!parentPersonId.ok) return parentPersonId;
  const childPersonId = readId(record.childPersonId, "childPersonId");
  if (!childPersonId.ok) return childPersonId;
  if (parentPersonId.value === childPersonId.value) {
    return { ok: false, error: "A person cannot be their own parent." };
  }

  const facet = readEnum(
    record.facet,
    "facet",
    isParentageFacet,
    parentageFacetOptions().map((item) => item.value),
  );
  if (!facet.ok) return facet;
  const certainty = readEnum(record.certainty, "certainty", isCertainty, [
    "confirmed",
    "estimated",
    "disputed",
    "private",
  ]);
  if (!certainty.ok) return certainty;
  const visibility = readEnum(record.visibility, "visibility", isVisibility, ["public", "restricted"]);
  if (!visibility.ok) return visibility;
  const note = readOptionalText(record.note, "note", NOTE_MAX);
  if (!note.ok) return note;

  return {
    ok: true,
    value: {
      parentPersonId: parentPersonId.value,
      childPersonId: childPersonId.value,
      facet: facet.value,
      certainty: certainty.value,
      visibility: visibility.value,
      note: note.value,
    },
  };
}

function readEnum<T extends string>(
  value: unknown,
  field: string,
  guard: (value: string) => value is T,
  allowed: readonly string[],
): { ok: true; value: T } | { ok: false; error: string } {
  if (typeof value !== "string" || !guard(value)) {
    return { ok: false, error: `${field} must be one of: ${allowed.join(", ")}.` };
  }
  return { ok: true, value };
}

function readId(
  value: unknown,
  field: string,
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof value !== "string" || !value.trim()) {
    return { ok: false, error: `${field} is required.` };
  }
  return { ok: true, value: value.trim() };
}

function readIdList(
  value: unknown,
  field: string,
  max: number,
): { ok: true; value: string[] } | { ok: false; error: string } {
  if (!Array.isArray(value)) return { ok: false, error: `${field} must be an array of ids.` };
  if (value.length > max) return { ok: false, error: `${field} can include at most ${max} people.` };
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

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
