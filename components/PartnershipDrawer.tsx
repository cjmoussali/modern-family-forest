"use client";

import { useEffect, useId, useState } from "react";
import { deleteResource, sendJson } from "@/components/family-api";
import { partnershipKindOptions, partnershipStatusOptions } from "@/lib/kinship/roles";
import type { Partnership, PartnershipKind, PartnershipStatus, PersonNode } from "@/types/family";

type PartnershipDrawerProps = {
  partnership: Partnership | null;
  people: PersonNode[];
  onClose: () => void;
  onChanged: () => Promise<void>;
  onDeleted: () => Promise<void>;
};

export function PartnershipDrawer({ partnership, people, onClose, onChanged, onDeleted }: PartnershipDrawerProps) {
  const titleId = useId();
  const [kind, setKind] = useState<PartnershipKind>(partnership?.kind ?? "partner");
  const [status, setStatus] = useState<PartnershipStatus>(partnership?.status ?? "active");
  const [startDate, setStartDate] = useState(partnership?.startDate ?? "");
  const [endDate, setEndDate] = useState(partnership?.endDate ?? "");
  const [label, setLabel] = useState(partnership?.label ?? "");
  const [notes, setNotes] = useState(partnership?.notes ?? "");
  const [memberIds, setMemberIds] = useState<string[]>(partnership?.memberIds ?? []);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const ordered = [...people].sort((a, b) => a.name.localeCompare(b.name));

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!partnership) return;
    if (memberIds.length < 2) {
      setError("A partnership needs at least two people.");
      return;
    }
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      await sendJson(`/api/family/partnerships/${partnership.id}`, "PATCH", {
        kind,
        status,
        startDate: startDate || null,
        endDate: endDate || null,
        label: label || null,
        notes: notes || null,
        memberIds,
      });
      await onChanged();
      setNotice("Saved.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save this partnership.");
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    if (!partnership) return;
    setPending(true);
    setError(null);
    try {
      await deleteResource(`/api/family/partnerships/${partnership.id}`);
      await onDeleted();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete this partnership.");
      setPending(false);
    }
  }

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
          <h2 id={titleId} className="text-lg font-semibold text-stone-900">
            Partnership
          </h2>
          <button type="button" onClick={onClose} className="text-sm text-stone-500 hover:text-stone-900">
            Close
          </button>
        </div>
        {!partnership ? (
          <p className="px-5 py-6 text-sm text-stone-600">This partnership is no longer in the tree.</p>
        ) : (
          <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-auto px-5 py-4">
              <label className="block text-sm text-stone-700">
                Kind
                <select value={kind} onChange={(event) => setKind(event.target.value as PartnershipKind)} className={inputClass}>
                  {partnershipKindOptions().map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm text-stone-700">
                Status
                <select value={status} onChange={(event) => setStatus(event.target.value as PartnershipStatus)} className={inputClass}>
                  {partnershipStatusOptions().map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm text-stone-700">
                  Start
                  <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className={inputClass} />
                </label>
                <label className="block text-sm text-stone-700">
                  End
                  <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} className={inputClass} />
                </label>
              </div>
              <label className="block text-sm text-stone-700">
                Label
                <input value={label} onChange={(event) => setLabel(event.target.value)} className={inputClass} maxLength={80} />
              </label>
              <label className="block text-sm text-stone-700">
                Notes
                <textarea value={notes} onChange={(event) => setNotes(event.target.value)} className={inputClass} maxLength={500} rows={3} />
              </label>
              <fieldset>
                <legend className="text-sm text-stone-700">Members</legend>
                <ul className="mt-1 max-h-40 space-y-1 overflow-auto rounded-xl border border-stone-200 p-2">
                  {ordered.map((person) => (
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
              </fieldset>
              {error ? <p className="text-sm text-red-700">{error}</p> : null}
              {notice ? <p className="text-sm text-stone-600">{notice}</p> : null}
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-stone-200 px-5 py-4">
              {confirmingDelete ? (
                <div className="flex items-center gap-2">
                  <button type="button" className="text-sm text-red-700" onClick={() => void remove()} disabled={pending}>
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
              )}
              <button type="submit" className="rounded-full bg-stone-900 px-4 py-2 text-sm text-stone-50 disabled:opacity-60" disabled={pending}>
                {pending ? "Saving…" : "Save"}
              </button>
            </div>
          </form>
        )}
      </aside>
    </div>
  );
}

const inputClass =
  "mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-900";
