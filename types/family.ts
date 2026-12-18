export type PartnershipKind = "nesting" | "partner" | "married" | "co-parent" | "former";
export type PartnershipStatus = "active" | "ended" | "unconfirmed";
export type ParentageFacet =
  | "genetic"
  | "gestational"
  | "legal"
  | "caregiving"
  | "step"
  | "adoptive"
  | "chosen_kin";
export type Certainty = "confirmed" | "estimated" | "disputed" | "private";
export type Visibility = "public" | "restricted";

export type PersonNode = {
  id: string;
  name: string;
  pronouns: string | null;
  isRedacted: boolean;
  birthDate: string | null;
  deathDate: string | null;
  birthPlace: string | null;
  deathPlace: string | null;
  thumbnailUrl: string | null;
  parentIds: string[];
  partnerIds: string[];
};

export type Partnership = {
  id: string;
  kind: PartnershipKind;
  status: PartnershipStatus;
  startDate: string | null;
  endDate: string | null;
  label: string | null;
  notes: string | null;
  memberIds: string[];
};

export type ParentageLink = {
  id: string;
  parentPersonId: string;
  childPersonId: string;
  facet: ParentageFacet;
  certainty: Certainty;
  visibility: Visibility;
  note: string | null;
};

export type FamilyTreeData = {
  people: PersonNode[];
  partnerships: Partnership[];
  parentageLinks: ParentageLink[];
};

export type PersonInput = {
  name: string;
  pronouns?: string | null;
  isRedacted?: boolean;
  birthDate: string | null;
  deathDate: string | null;
  birthPlace: string | null;
  deathPlace: string | null;
  thumbnailUrl: string | null;
  /** When omitted, existing parent links are left unchanged. */
  parentIds?: string[];
  /** When omitted, existing partner links are left unchanged. */
  partnerIds?: string[];
};

export type PartnershipInput = {
  kind: PartnershipKind;
  status: PartnershipStatus;
  startDate: string | null;
  endDate: string | null;
  label: string | null;
  notes: string | null;
  memberIds: string[];
};

export type ParentageInput = {
  parentPersonId: string;
  childPersonId: string;
  facet: ParentageFacet;
  certainty: Certainty;
  visibility: Visibility;
  note: string | null;
};
