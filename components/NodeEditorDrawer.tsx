"use client";

import { useEffect, useId, useState } from "react";
import { deleteResource, flushKinshipDrafts, sendJson } from "@/components/family-api";
import { KinshipFields } from "@/components/KinshipFields";
import { SELF_ID, type KinshipDrafts } from "@/components/kinship-drafts";
import { formatLifeSpan } from "@/lib/person-format";
import type { ParentageInput, ParentageLink, Partnership, PartnershipInput, PersonNode } from "@/types/family";

type NodeEditorDrawerProps = {
  mode: "create" | "edit";
  person: PersonNode | null;
  people: PersonNode[];
  partnerships: Partnership[];
  parentageLinks: ParentageLink[];
  drafts: KinshipDrafts;
  onDraftsChange: (drafts: KinshipDrafts) => void;
  onClose: () => void;
  onSaved: (id: string) => Promise<void>;
  onDeleted: () => Promise<void>;
  onChanged: () => Promise<void>;
  onCreateRelative: (drafts: KinshipDrafts) => void;
  onEditPartnership: (id: string) => void;
  onAlert: (message: string) => void;
};

export function NodeEditorDrawer({
  mode,
  person,
  people,
  partnerships,
  parentageLinks,
  drafts,
  onDraftsChange,
  onClose,
  onSaved,
  onDeleted,
  onChanged,
  onCreateRelative,
  onEditPartnership,
  onAlert,
}: NodeEditorDrawerProps) {
  const titleId = useId();
  const [name, setName] = useState(person?.name ?? "");
  const [pronouns, setPronouns] = useState(person?.pronouns ?? "");
  const [isRedacted, setIsRedacted] = useState(person?.isRedacted ?? false);
  const [birthDate, setBirthDate] = useState(person?.birthDate ?? "");
  const [deathDate, setDeathDate] = useState(person?.deathDate ?? "");
  const [birthPlace, setBirthPlace] = useState(person?.birthPlace ?? "");
  const [deathPlace, setDeathPlace] = useState(person?.deathPlace ?? "");
  const [thumbnailUrl, setThumbnailUrl] = useState(person?.thumbnailUrl ?? "");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<"save" | "delete" | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "edit" && !person) return;
    setPending("save");
    setError(null);
    setNotice(null);
    try {
      const body = await sendJson<{ person: PersonNode }>(
        mode === "create" ? "/api/family" : `/api/family/${person?.id}`,
        mode === "create" ? "POST" : "PATCH",
        {
          name,
          pronouns: pronouns || null,
          isRedacted,
          birthDate: birthDate || null,
          deathDate: deathDate || null,
          birthPlace: birthPlace || null,
          deathPlace: deathPlace || null,
          thumbnailUrl: thumbnailUrl || null,
        },
      );
      if (mode === "create") {
        try {
          await flushKinshipDrafts(body.person.id, drafts);
        } catch (caught) {
          const message = caught instanceof Error ? caught.message : "A relationship could not be saved.";
          onAlert(`${message} The person was saved.`);
          await onSaved(body.person.id);
          return;
        }
      }
      await onSaved(body.person.id);
      setNotice("Saved.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save this person.");
    } finally {
      setPending(null);
    }
  }

  async function removePerson() {
    if (!person) return;
    setPending("delete");
    setError(null);
    try {
      await deleteResource(`/api/family/${person.id}`);
      await onDeleted();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete this person.");
    } finally {
      setPending(null);
    }
  }

  const lifeSpan = person ? formatLifeSpan(person.birthDate, person.deathDate) : null;

  return (
    <div className="fixed inset-0 z-20 flex justify-end">
      <button type="button" className="absolute inset-0 bg-stone-900/20" aria-label="Close editor" onClick={onClose} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex h-full w-full max-w-md flex-col border-l border-stone-200 bg-[var(--card)] shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-stone-200 px-5 py-4">
          <div>
            <h2 id={titleId} className="text-lg font-semibold text-stone-900">
              {mode === "create" ? "Add person" : person?.name ?? "Missing person"}
            </h2>
            {mode === "edit" && lifeSpan ? <p className="text-sm text-stone-500">{lifeSpan}</p> : null}
          </div>
          <button type="button" onClick={onClose} className="text-sm text-stone-500 hover:text-stone-900">
            Close
          </button>
        </div>

        {mode === "edit" && !person ? (
          <p className="px-5 py-6 text-sm text-stone-600">This person is no longer in the tree.</p>
        ) : (
          <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-auto px-5 py-4">
              <Field label="Name" required>
                <input required value={name} onChange={(event) => setName(event.target.value)} className={inputClass} maxLength={120} autoFocus />
              </Field>
              <Field label="Pronouns">
                <input value={pronouns} onChange={(event) => setPronouns(event.target.value)} className={inputClass} maxLength={40} placeholder="they/them" />
              </Field>
              <label className="flex items-center gap-2 text-sm text-stone-700">
                <input type="checkbox" checked={isRedacted} onChange={(event) => setIsRedacted(event.target.checked)} />
                Private placeholder
              </label>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Birth date">
                  <input type="date" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} className={inputClass} />
                </Field>
                <Field label="Death date">
                  <input type="date" value={deathDate} onChange={(event) => setDeathDate(event.target.value)} className={inputClass} />
                </Field>
              </div>
              <Field label="Birth place">
                <input value={birthPlace} onChange={(event) => setBirthPlace(event.target.value)} className={inputClass} maxLength={160} />
              </Field>
              <Field label="Death place">
                <input value={deathPlace} onChange={(event) => setDeathPlace(event.target.value)} className={inputClass} maxLength={160} />
              </Field>
              <Field label="Thumbnail URL">
                <input value={thumbnailUrl} onChange={(event) => setThumbnailUrl(event.target.value)} className={inputClass} maxLength={500} placeholder="https://" />
              </Field>
              <KinshipFields
                personId={person?.id ?? null}
                people={people}
                partnerships={partnerships}
                parentageLinks={parentageLinks}
                drafts={drafts}
                onDraftsChange={onDraftsChange}
                onChanged={onChanged}
                onEditPartnership={onEditPartnership}
              />
              {mode === "edit" && person ? (
                <div className="flex gap-2">
                  <button type="button" className={secondaryButton} onClick={() => onCreateRelative(childDraft(person.id))}>
                    Add child
                  </button>
                  <button type="button" className={secondaryButton} onClick={() => onCreateRelative(partnerDraft(person.id))}>
                    Add partner
                  </button>
                </div>
              ) : null}
              {error ? <p className="text-sm text-red-700">{error}</p> : null}
              {notice ? <p className="text-sm text-stone-600">{notice}</p> : null}
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-stone-200 px-5 py-4">
              {mode === "edit" ? (
                confirmingDelete ? (
                  <div className="flex items-center gap-2">
                    <button type="button" className="text-sm text-red-700" onClick={() => void removePerson()} disabled={pending !== null}>
                      Confirm delete
                    </button>
                    <button type="button" className="text-sm text-stone-500" onClick={() => setConfirmingDelete(false)}>
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button type="button" className="text-sm text-red-700" onClick={() => setConfirmingDelete(true)}>
                    Delete
                  </button>
                )
              ) : (
                <span />
              )}
              <button type="submit" className="rounded-full bg-stone-900 px-4 py-2 text-sm text-stone-50 disabled:opacity-60" disabled={pending !== null}>
                {pending === "save" ? "Saving…" : "Save"}
              </button>
            </div>
          </form>
        )}
      </aside>
    </div>
  );
}

function childDraft(parentId: string): KinshipDrafts {
  const parentage: ParentageInput[] = [
    {
      parentPersonId: parentId,
      childPersonId: SELF_ID,
      facet: "legal",
      certainty: "confirmed",
      visibility: "public",
      note: null,
    },
  ];
  return { parentage, partnerships: [] };
}

function partnerDraft(partnerId: string): KinshipDrafts {
  const partnerships: PartnershipInput[] = [
    {
      kind: "partner",
      status: "active",
      startDate: null,
      endDate: null,
      label: null,
      notes: null,
      memberIds: [partnerId, SELF_ID],
    },
  ];
  return { parentage: [], partnerships };
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block text-sm text-stone-700">
      <span>
        {label}
        {required ? <span className="text-stone-400"> *</span> : null}
      </span>
      <span className="mt-1 block">{children}</span>
    </label>
  );
}

const inputClass =
  "w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-900";
const secondaryButton = "rounded-full border border-stone-300 px-3 py-1.5 text-sm text-stone-800";
