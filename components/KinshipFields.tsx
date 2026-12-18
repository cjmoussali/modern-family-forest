"use client";

import { useState } from "react";
import { deleteResource, sendJson } from "@/components/family-api";
import { SELF_ID, type KinshipDrafts } from "@/components/kinship-drafts";
import {
  certaintyLabel,
  certaintyOptions,
  facetLabel,
  parentageFacetOptions,
  partnershipKindLabel,
  partnershipKindOptions,
  partnershipStatusLabel,
  partnershipStatusOptions,
  visibilityLabel,
  visibilityOptions,
} from "@/lib/kinship/roles";
import type {
  Certainty,
  ParentageFacet,
  ParentageInput,
  ParentageLink,
  Partnership,
  PartnershipKind,
  PartnershipStatus,
  PersonNode,
  Visibility,
} from "@/types/family";

type KinshipFieldsProps = {
  personId: string | null;
  people: PersonNode[];
  partnerships: Partnership[];
  parentageLinks: ParentageLink[];
  drafts: KinshipDrafts;
  onDraftsChange: (drafts: KinshipDrafts) => void;
  onChanged: () => Promise<void>;
  onEditPartnership: (id: string) => void;
};

export function KinshipFields({
  personId,
  people,
  partnerships,
  parentageLinks,
  drafts,
  onDraftsChange,
  onChanged,
  onEditPartnership,
}: KinshipFieldsProps) {
  const self = personId ?? SELF_ID;
  const others = people.filter((person) => person.id !== personId).sort((a, b) => a.name.localeCompare(b.name));
  const [direction, setDirection] = useState<"as-parent" | "as-child">("as-parent");
  const [otherId, setOtherId] = useState("");
  const [facet, setFacet] = useState<ParentageFacet>("legal");
  const [certainty, setCertainty] = useState<Certainty>("confirmed");
  const [visibility, setVisibility] = useState<Visibility>("public");
  const [note, setNote] = useState("");
  const [kind, setKind] = useState<PartnershipKind>("partner");
  const [status, setStatus] = useState<PartnershipStatus>("active");
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const savedLinks = personId
    ? parentageLinks.filter((link) => link.parentPersonId === personId || link.childPersonId === personId)
    : [];
  const savedPartnerships = personId
    ? partnerships.filter((partnership) => partnership.memberIds.includes(personId))
    : [];

  async function mutate(work: () => Promise<void>) {
    setPending(true);
    setError(null);
    try {
      await work();
      await onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save that relationship.");
    } finally {
      setPending(false);
    }
  }

  function addParentage() {
    if (!otherId) {
      setError("Choose a person for this parentage link.");
      return;
    }
    const link: ParentageInput = {
      parentPersonId: direction === "as-parent" ? self : otherId,
      childPersonId: direction === "as-parent" ? otherId : self,
      facet,
      certainty,
      visibility,
      note: note.trim() || null,
    };
    setError(null);
    if (!personId) {
      onDraftsChange({ ...drafts, parentage: [...drafts.parentage, link] });
      setNote("");
      return;
    }
    void mutate(() => sendJson("/api/family/parentage", "POST", link).then(() => undefined));
  }

  function addPartnership() {
    if (memberIds.length === 0) {
      setError("Choose at least one other person.");
      return;
    }
    const input = {
      kind,
      status,
      startDate: null,
      endDate: null,
      label: null,
      notes: null,
      memberIds: [self, ...memberIds],
    };
    setError(null);
    if (!personId) {
      onDraftsChange({ ...drafts, partnerships: [...drafts.partnerships, input] });
      setMemberIds([]);
      return;
    }
    void mutate(() => sendJson("/api/family/partnerships", "POST", input).then(() => undefined));
  }

  function leavePartnership(partnership: Partnership) {
    if (!personId) return;
    const remaining = partnership.memberIds.filter((id) => id !== personId);
    void mutate(async () => {
      if (remaining.length < 2) {
        await deleteResource(`/api/family/partnerships/${partnership.id}`);
        return;
      }
      await sendJson(`/api/family/partnerships/${partnership.id}`, "PATCH", {
        kind: partnership.kind,
        status: partnership.status,
        startDate: partnership.startDate,
        endDate: partnership.endDate,
        label: partnership.label,
        notes: partnership.notes,
        memberIds: remaining,
      });
    });
  }

  return (
    <div className="space-y-4 border-t border-stone-200 pt-4">
      <section className="space-y-2">
        <h3 className="text-sm font-medium text-stone-800">Parentage</h3>
        <ul className="space-y-1">
          {savedLinks.map((link) => (
            <li key={link.id} className="flex items-start justify-between gap-2 text-sm text-stone-800">
              <span className="min-w-0">
                <span className="block truncate">{describeParentage(link, self, people)}</span>
                <Meta link={link} />
              </span>
              <button
                type="button"
                className="shrink-0 text-xs text-red-700"
                disabled={pending}
                onClick={() => void mutate(() => deleteResource(`/api/family/parentage/${link.id}`))}
              >
                Remove
              </button>
            </li>
          ))}
          {drafts.parentage.map((link, index) => (
            <li key={`${link.parentPersonId}:${link.childPersonId}:${link.facet}:${index}`} className="flex items-center justify-between gap-2 text-sm text-stone-800">
              <span className="truncate">{describeParentage(link, self, people)} · unsaved</span>
              <button
                type="button"
                className="text-xs text-stone-500"
                onClick={() =>
                  onDraftsChange({
                    ...drafts,
                    parentage: drafts.parentage.filter((_, item) => item !== index),
                  })
                }
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-2 gap-2">
          <select value={direction} onChange={(event) => setDirection(event.target.value as "as-parent" | "as-child")} className={inputClass} aria-label="Parentage direction">
            <option value="as-parent">This person is the parent</option>
            <option value="as-child">This person is the child</option>
          </select>
          <select value={otherId} onChange={(event) => setOtherId(event.target.value)} className={inputClass} aria-label="Other person">
            <option value="">Choose person</option>
            {others.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
          <select value={facet} onChange={(event) => setFacet(event.target.value as ParentageFacet)} className={inputClass} aria-label="Parentage facet">
            {parentageFacetOptions().map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <button type="button" className={secondaryButton} disabled={pending} onClick={addParentage}>
            Add link
          </button>
        </div>
        <details className="text-sm text-stone-600">
          <summary>Certainty, visibility, note</summary>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <select value={certainty} onChange={(event) => setCertainty(event.target.value as Certainty)} className={inputClass} aria-label="Certainty">
              {certaintyOptions().map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <select value={visibility} onChange={(event) => setVisibility(event.target.value as Visibility)} className={inputClass} aria-label="Visibility">
              {visibilityOptions().map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <input value={note} onChange={(event) => setNote(event.target.value)} className={`${inputClass} col-span-2`} placeholder="Note" maxLength={500} />
          </div>
        </details>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-medium text-stone-800">Partnerships</h3>
        <ul className="space-y-1">
          {savedPartnerships.map((partnership) => (
            <li key={partnership.id} className="flex items-start justify-between gap-2 text-sm text-stone-800">
              <span className="min-w-0 truncate">{describePartnership(partnership, self, people)}</span>
              <span className="flex shrink-0 gap-2">
                <button type="button" className="text-xs text-stone-600" onClick={() => onEditPartnership(partnership.id)}>
                  Edit
                </button>
                <button type="button" className="text-xs text-red-700" disabled={pending} onClick={() => leavePartnership(partnership)}>
                  Leave
                </button>
              </span>
            </li>
          ))}
          {drafts.partnerships.map((partnership, index) => (
            <li key={`${partnership.kind}:${index}`} className="flex items-center justify-between gap-2 text-sm text-stone-800">
              <span className="truncate">{describePartnership(partnership, self, people)} · unsaved</span>
              <button
                type="button"
                className="text-xs text-stone-500"
                onClick={() =>
                  onDraftsChange({
                    ...drafts,
                    partnerships: drafts.partnerships.filter((_, item) => item !== index),
                  })
                }
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
        {others.length === 0 ? (
          <p className="text-sm text-stone-500">Add another person before creating a partnership.</p>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <select value={kind} onChange={(event) => setKind(event.target.value as PartnershipKind)} className={inputClass} aria-label="Partnership kind">
                {partnershipKindOptions().map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <select value={status} onChange={(event) => setStatus(event.target.value as PartnershipStatus)} className={inputClass} aria-label="Partnership status">
                {partnershipStatusOptions().map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <ul className="max-h-28 space-y-1 overflow-auto rounded-xl border border-stone-200 p-2">
              {others.map((person) => (
                <li key={person.id}>
                  <label className="flex items-center gap-2 text-sm text-stone-800">
                    <input
                      type="checkbox"
                      checked={memberIds.includes(person.id)}
                      onChange={() =>
                        setMemberIds((current) =>
                          current.includes(person.id)
                            ? current.filter((id) => id !== person.id)
                            : [...current, person.id],
                        )
                      }
                    />
                    <span className="truncate">{person.name}</span>
                  </label>
                </li>
              ))}
            </ul>
            <button type="button" className={secondaryButton} disabled={pending} onClick={addPartnership}>
              Add partnership
            </button>
          </div>
        )}
      </section>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}

function Meta({ link }: { link: Pick<ParentageLink, "certainty" | "visibility" | "note"> }) {
  const bits = [
    link.certainty !== "confirmed" ? certaintyLabel(link.certainty) : null,
    link.visibility !== "public" ? visibilityLabel(link.visibility) : null,
    link.note,
  ].filter(Boolean);
  if (bits.length === 0) return null;
  return <span className="block truncate text-xs text-stone-500">{bits.join(" · ")}</span>;
}

function describeParentage(
  link: Pick<ParentageLink, "parentPersonId" | "childPersonId" | "facet">,
  self: string,
  people: PersonNode[],
): string {
  const facet = facetLabel(link.facet);
  if (link.parentPersonId === self) return `${facet} parent of ${nameOf(people, link.childPersonId)}`;
  return `${nameOf(people, link.parentPersonId)} · ${facet} parent`;
}

function describePartnership(
  partnership: Pick<Partnership, "kind" | "status" | "label" | "memberIds">,
  self: string,
  people: PersonNode[],
): string {
  const title = partnership.label?.trim() || partnershipKindLabel(partnership.kind);
  const names = partnership.memberIds
    .filter((id) => id !== self)
    .map((id) => nameOf(people, id))
    .join(", ");
  return `${title} · ${partnershipStatusLabel(partnership.status)}${names ? ` · ${names}` : ""}`;
}

function nameOf(people: PersonNode[], id: string): string {
  if (id === SELF_ID) return "this person";
  return people.find((person) => person.id === id)?.name ?? "Unknown";
}

const inputClass =
  "w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-900";
const secondaryButton = "rounded-full border border-stone-300 px-3 py-1.5 text-sm text-stone-800 disabled:opacity-60";
