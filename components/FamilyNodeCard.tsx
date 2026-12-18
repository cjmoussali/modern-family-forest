"use client";

import { useState } from "react";
import { formatLifeSpan, formatPlaces, initials } from "@/lib/person-format";
import type { PersonNode } from "@/types/family";

type FamilyNodeCardProps = {
  person: PersonNode;
  selected: boolean;
  roleBadges: string[];
  onSelect: (id: string) => void;
};

export function FamilyNodeCard({ person, selected, roleBadges, onSelect }: FamilyNodeCardProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(person.thumbnailUrl) && failedUrl !== person.thumbnailUrl && !person.isRedacted;
  const lifeSpan = formatLifeSpan(person.birthDate, person.deathDate);
  const places = formatPlaces(person.birthPlace, person.deathPlace);
  const pronouns = person.isRedacted ? null : person.pronouns;
  const meta = [pronouns, lifeSpan].filter(Boolean).join(" · ");
  const badges = person.isRedacted ? ["Private"] : roleBadges.slice(0, 2);

  return (
    <button
      type="button"
      data-node
      onClick={() => onSelect(person.id)}
      aria-pressed={selected}
      className={`flex h-full w-full items-center gap-3 rounded-2xl border bg-[var(--card)] px-3 text-left transition ${
        person.isRedacted ? "border-dashed bg-stone-100" : ""
      } ${
        selected ? "border-stone-900 shadow-md" : "border-stone-200 shadow-sm hover:border-stone-400"
      }`}
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-stone-200 text-sm font-medium text-stone-700">
        {showImage ? (
          // User-supplied thumbnails can be any URL, so the optimizer is not used.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={person.thumbnailUrl ?? ""}
            alt=""
            className="h-full w-full object-cover"
            onError={() => setFailedUrl(person.thumbnailUrl)}
          />
        ) : person.isRedacted ? (
          "–"
        ) : (
          initials(person.name)
        )}
      </span>
      <span className="min-w-0">
        <span className={`block truncate font-semibold text-stone-900 ${person.isRedacted ? "italic" : ""}`}>
          {person.name}
        </span>
        {meta ? <span className="mt-0.5 block truncate text-xs text-stone-500">{meta}</span> : null}
        {badges.length > 0 ? (
          <span className="mt-1 flex gap-1 overflow-hidden">
            {badges.map((badge) => (
              <span
                key={badge}
                className="truncate rounded-full bg-stone-200/80 px-1.5 py-0.5 text-[10px] font-medium text-stone-600"
              >
                {badge}
              </span>
            ))}
          </span>
        ) : places ? (
          <span className="mt-0.5 block truncate text-xs text-stone-500">{places}</span>
        ) : null}
      </span>
    </button>
  );
}
