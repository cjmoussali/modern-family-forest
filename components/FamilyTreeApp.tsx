"use client";

import { useCallback, useState } from "react";
import { FamilyTreeChart } from "@/components/FamilyTreeChart";
import { EMPTY_DRAFTS, type KinshipDrafts } from "@/components/kinship-drafts";
import { NodeEditorDrawer } from "@/components/NodeEditorDrawer";
import { PartnershipDrawer } from "@/components/PartnershipDrawer";
import type { FamilyTreeData } from "@/types/family";

type EditorSession =
  | {
      key: string;
      mode: "create" | "edit";
      personId: string | null;
      drafts: KinshipDrafts;
    }
  | {
      key: string;
      mode: "partnership";
      partnershipId: string;
    };

type FamilyTreeAppProps = {
  initialData: FamilyTreeData;
};

export function FamilyTreeApp({ initialData }: FamilyTreeAppProps) {
  const [data, setData] = useState(initialData);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorSession | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const closeEditor = useCallback(() => setEditor(null), []);

  async function reload(): Promise<FamilyTreeData> {
    const response = await fetch("/api/family");
    if (!response.ok) throw new Error("Could not refresh the family tree.");
    const next = (await response.json()) as FamilyTreeData;
    setData({
      people: next.people ?? [],
      partnerships: next.partnerships ?? [],
      parentageLinks: next.parentageLinks ?? [],
    });
    return next;
  }

  function openCreate(drafts: KinshipDrafts = EMPTY_DRAFTS) {
    setEditor({
      key: crypto.randomUUID(),
      mode: "create",
      personId: null,
      drafts,
    });
  }

  function openEdit(id: string) {
    setSelectedId(id);
    setEditor({
      key: id,
      mode: "edit",
      personId: id,
      drafts: EMPTY_DRAFTS,
    });
  }

  function openPartnership(id: string) {
    if (!data.partnerships.some((partnership) => partnership.id === id)) return;
    setEditor({ key: id, mode: "partnership", partnershipId: id });
  }

  const editingPerson =
    editor?.mode === "edit" && editor.personId
      ? data.people.find((person) => person.id === editor.personId) ?? null
      : null;
  const editingPartnership =
    editor?.mode === "partnership"
      ? data.partnerships.find((partnership) => partnership.id === editor.partnershipId) ?? null
      : null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center justify-between gap-4 border-b border-stone-200 bg-[var(--card)] px-4 py-3 sm:px-6">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-stone-900">Family Forest</h1>
          <p className="text-sm text-stone-500">
            {data.people.length === 1 ? "1 person" : `${data.people.length} people`}
          </p>
        </div>
        <button type="button" onClick={() => openCreate()} className="rounded-full bg-stone-900 px-4 py-2 text-sm text-stone-50">
          Add person
        </button>
      </header>
      {banner ? <p className="border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">{banner}</p> : null}
      <main className="relative min-h-0 flex-1">
        <FamilyTreeChart
          people={data.people}
          partnerships={data.partnerships}
          parentageLinks={data.parentageLinks}
          selectedId={selectedId}
          selectedPartnershipId={editor?.mode === "partnership" ? editor.partnershipId : null}
          onSelect={openEdit}
          onSelectPartnership={openPartnership}
        />
      </main>
      {editor?.mode === "partnership" ? (
        <PartnershipDrawer
          key={editor.key}
          partnership={editingPartnership}
          people={data.people}
          onClose={closeEditor}
          onChanged={async () => {
            await reload();
            setBanner(null);
          }}
          onDeleted={async () => {
            await reload();
            setEditor(null);
            setBanner(null);
          }}
        />
      ) : null}
      {editor && editor.mode !== "partnership" ? (
        <NodeEditorDrawer
          key={editor.key}
          mode={editor.mode}
          person={editingPerson}
          people={data.people}
          partnerships={data.partnerships}
          parentageLinks={data.parentageLinks}
          drafts={editor.drafts}
          onDraftsChange={(drafts) => setEditor({ ...editor, drafts })}
          onClose={closeEditor}
          onSaved={async (id) => {
            const next = await reload();
            setSelectedId(id);
            setBanner(null);
            setEditor({ key: id, mode: "edit", personId: id, drafts: EMPTY_DRAFTS });
            if (!next.people.some((person) => person.id === id)) {
              setBanner("Saved, but that person is missing from the refreshed tree.");
            }
          }}
          onDeleted={async () => {
            await reload();
            setSelectedId(null);
            setEditor(null);
            setBanner(null);
          }}
          onChanged={async () => {
            await reload();
            setBanner(null);
          }}
          onCreateRelative={openCreate}
          onEditPartnership={openPartnership}
          onAlert={setBanner}
        />
      ) : null}
    </div>
  );
}
