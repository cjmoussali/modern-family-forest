import type {
  Certainty,
  ParentageFacet,
  ParentageLink,
  Partnership,
  PartnershipKind,
  PartnershipStatus,
  Visibility,
} from "@/types/family";

export type KinshipView = "caregiving-legal" | "genetic-gestational" | "full";
export type Stroke = "solid" | "dashed" | "dotted";

export type ProjectedParentEdge = {
  id: string;
  parentId: string;
  childId: string;
  stroke: Stroke;
  restricted: boolean;
};

type FacetStyle = {
  label: string;
  stroke: Stroke;
  views: readonly KinshipView[];
};

const FACETS = {
  genetic: { label: "Genetic", stroke: "dotted", views: ["genetic-gestational", "full"] },
  gestational: { label: "Gestational", stroke: "dashed", views: ["genetic-gestational", "full"] },
  legal: { label: "Legal", stroke: "solid", views: ["caregiving-legal", "full"] },
  caregiving: { label: "Caregiving", stroke: "solid", views: ["caregiving-legal", "full"] },
  step: { label: "Step", stroke: "dashed", views: ["caregiving-legal", "full"] },
  adoptive: { label: "Adoptive", stroke: "solid", views: ["caregiving-legal", "full"] },
  chosen_kin: { label: "Chosen kin", stroke: "dotted", views: ["caregiving-legal", "full"] },
} as const satisfies Record<ParentageFacet, FacetStyle>;

const PARTNERSHIP_KINDS = {
  nesting: "Nesting",
  partner: "Partner",
  married: "Married",
  "co-parent": "Co-parent",
  former: "Former",
} as const satisfies Record<PartnershipKind, string>;

const PARTNERSHIP_STATUSES = {
  active: "Active",
  ended: "Ended",
  unconfirmed: "Unconfirmed",
} as const satisfies Record<PartnershipStatus, string>;

const CERTAINTIES = {
  confirmed: "Confirmed",
  estimated: "Estimated",
  disputed: "Disputed",
  private: "Private",
} as const satisfies Record<Certainty, string>;

const VISIBILITIES = {
  public: "Public",
  restricted: "Restricted",
} as const satisfies Record<Visibility, string>;

const PARTNERSHIPS_IN_VIEW: Record<KinshipView, boolean> = {
  "caregiving-legal": true,
  "genetic-gestational": false,
  full: true,
};

export const KINSHIP_VIEWS: { id: KinshipView; label: string }[] = [
  { id: "caregiving-legal", label: "Caregiving & Legal" },
  { id: "genetic-gestational", label: "Genetic & Gestational" },
  { id: "full", label: "Full Graph" },
];

export const STROKE_DASH: Record<Stroke, string | undefined> = {
  solid: undefined,
  dashed: "6 4",
  dotted: "1.5 4",
};

export type LegendItem = { stroke: Stroke | "bond"; label: string };

export function facetsInView(view: KinshipView): ParentageFacet[] {
  return (Object.keys(FACETS) as ParentageFacet[]).filter((facet) =>
    (FACETS[facet].views as readonly KinshipView[]).includes(view),
  );
}

export function facetLabel(facet: ParentageFacet): string {
  return FACETS[facet].label;
}

export function facetStroke(facet: ParentageFacet): Stroke {
  return FACETS[facet].stroke;
}

export function partnershipKindLabel(kind: PartnershipKind): string {
  return PARTNERSHIP_KINDS[kind];
}

export function partnershipStatusLabel(status: PartnershipStatus): string {
  return PARTNERSHIP_STATUSES[status];
}

export function certaintyLabel(certainty: Certainty): string {
  return CERTAINTIES[certainty];
}

export function visibilityLabel(visibility: Visibility): string {
  return VISIBILITIES[visibility];
}

export function parentageFacetOptions(): { value: ParentageFacet; label: string }[] {
  return (Object.keys(FACETS) as ParentageFacet[]).map((value) => ({
    value,
    label: FACETS[value].label,
  }));
}

export function partnershipKindOptions(): { value: PartnershipKind; label: string }[] {
  return (Object.keys(PARTNERSHIP_KINDS) as PartnershipKind[]).map((value) => ({
    value,
    label: PARTNERSHIP_KINDS[value],
  }));
}

export function partnershipStatusOptions(): { value: PartnershipStatus; label: string }[] {
  return (Object.keys(PARTNERSHIP_STATUSES) as PartnershipStatus[]).map((value) => ({
    value,
    label: PARTNERSHIP_STATUSES[value],
  }));
}

export function certaintyOptions(): { value: Certainty; label: string }[] {
  return (Object.keys(CERTAINTIES) as Certainty[]).map((value) => ({
    value,
    label: CERTAINTIES[value],
  }));
}

export function visibilityOptions(): { value: Visibility; label: string }[] {
  return (Object.keys(VISIBILITIES) as Visibility[]).map((value) => ({
    value,
    label: VISIBILITIES[value],
  }));
}

export function isParentageFacet(value: string): value is ParentageFacet {
  return value in FACETS;
}

export function isPartnershipKind(value: string): value is PartnershipKind {
  return value in PARTNERSHIP_KINDS;
}

export function isPartnershipStatus(value: string): value is PartnershipStatus {
  return value in PARTNERSHIP_STATUSES;
}

export function isCertainty(value: string): value is Certainty {
  return value in CERTAINTIES;
}

export function isVisibility(value: string): value is Visibility {
  return value in VISIBILITIES;
}

export function isKinshipView(value: string): value is KinshipView {
  return KINSHIP_VIEWS.some((view) => view.id === value);
}

export function legendForView(view: KinshipView): LegendItem[] {
  const grouped = new Map<Stroke, string[]>();
  for (const facet of facetsInView(view)) {
    const style = FACETS[facet];
    const labels = grouped.get(style.stroke) ?? [];
    labels.push(style.label);
    grouped.set(style.stroke, labels);
  }
  const items: LegendItem[] = [];
  for (const stroke of ["solid", "dashed", "dotted"] as const) {
    const labels = grouped.get(stroke);
    if (!labels?.length) continue;
    items.push({ stroke, label: labels.join(", ") });
  }
  if (PARTNERSHIPS_IN_VIEW[view]) items.push({ stroke: "bond", label: "Partnership" });
  return items;
}

export function partnershipBondOpen(partnership: Pick<Partnership, "kind" | "status">): boolean {
  return partnership.status !== "ended" && partnership.kind !== "former";
}

export function activeRoleBadges(personId: string, partnerships: Partnership[]): string[] {
  const labels: string[] = [];
  for (const partnership of partnerships) {
    if (partnership.status !== "active" || !partnership.memberIds.includes(personId)) continue;
    const label = partnership.label?.trim() || partnershipKindLabel(partnership.kind);
    if (!labels.includes(label)) labels.push(label);
    if (labels.length === 2) break;
  }
  return labels;
}

export function projectKinship(
  data: {
    people: { id: string; parentIds: string[] }[];
    partnerships: Partnership[];
    parentageLinks: ParentageLink[];
  },
  view: KinshipView,
): { parentEdges: ProjectedParentEdge[]; partnerships: Partnership[] } {
  const known = new Set(data.people.map((person) => person.id));
  const allowed = new Set(facetsInView(view));
  const visibleLinks = data.parentageLinks.filter(
    (link) =>
      allowed.has(link.facet) &&
      link.parentPersonId !== link.childPersonId &&
      known.has(link.parentPersonId) &&
      known.has(link.childPersonId),
  );

  const parentEdges: ProjectedParentEdge[] =
    data.parentageLinks.length === 0 && allowed.has("legal")
      ? syntheticLegalEdges(data.people, known)
      : visibleLinks.map((link) => ({
          id: link.id,
          parentId: link.parentPersonId,
          childId: link.childPersonId,
          stroke: FACETS[link.facet].stroke,
          restricted: link.visibility === "restricted" || link.certainty === "private",
        }));

  const partnerships = PARTNERSHIPS_IN_VIEW[view]
    ? data.partnerships
        .map((partnership) => ({
          ...partnership,
          memberIds: uniqueKnown(partnership.memberIds, known),
        }))
        .filter((partnership) => partnership.memberIds.length >= 2)
    : [];

  return { parentEdges, partnerships };
}

function syntheticLegalEdges(
  people: { id: string; parentIds: string[] }[],
  known: Set<string>,
): ProjectedParentEdge[] {
  const edges: ProjectedParentEdge[] = [];
  for (const person of people) {
    for (const parentId of person.parentIds) {
      if (!parentId || parentId === person.id || !known.has(parentId)) continue;
      edges.push({
        id: `parent:${parentId}:${person.id}`,
        parentId,
        childId: person.id,
        stroke: "solid",
        restricted: false,
      });
    }
  }
  return edges;
}

function uniqueKnown(ids: string[], known: Set<string>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of ids) {
    if (!id || !known.has(id) || seen.has(id)) continue;
    seen.add(id);
    result.push(id);
  }
  return result;
}
